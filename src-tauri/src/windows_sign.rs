#[derive(serde::Serialize)]
pub(crate) struct SigningCertificate {
    id: String,
    name: String,
}

#[tauri::command]
pub(crate) async fn signing_certificates() -> Result<Vec<SigningCertificate>, String> {
    #[cfg(windows)]
    return tauri::async_runtime::spawn_blocking(native::certificates)
        .await
        .map_err(|error| error.to_string())?;
    #[cfg(not(windows))]
    Err("Windows certificate signing is unavailable on this platform.".into())
}

#[tauri::command]
pub(crate) async fn sign_with_certificate(
    request: tauri::ipc::Request<'_>,
) -> Result<tauri::ipc::Response, String> {
    #[cfg(windows)]
    {
        let id = request
            .headers()
            .get("x-nib-certificate")
            .and_then(|value| value.to_str().ok())
            .ok_or("Missing Windows signing certificate.")?
            .to_owned();
        let tauri::ipc::InvokeBody::Raw(content) = request.body() else {
            return Err("Expected PDF signing data.".into());
        };
        let content = content.clone();
        let signature = tauri::async_runtime::spawn_blocking(move || native::sign(&id, &content))
            .await
            .map_err(|error| error.to_string())??;
        Ok(tauri::ipc::Response::new(signature))
    }
    #[cfg(not(windows))]
    {
        let _ = request;
        Err("Windows certificate signing is unavailable on this platform.".into())
    }
}

#[cfg(windows)]
mod native {
    use super::SigningCertificate;
    use std::io;
    use std::mem::size_of;
    use std::ptr::{null, null_mut};
    use windows_sys::Win32::Security::Cryptography::*;

    struct Store(HCERTSTORE);

    impl Store {
        fn open() -> Result<Self, String> {
            let personal = [b'M' as u16, b'Y' as u16, 0];
            let store = unsafe { CertOpenSystemStoreW(0, personal.as_ptr()) };
            if store.is_null() {
                return Err(format!(
                    "Could not open Windows certificates: {}",
                    io::Error::last_os_error()
                ));
            }
            Ok(Self(store))
        }

        fn visit(&self, mut visit: impl FnMut(*mut CERT_CONTEXT, SigningCertificate) -> bool) {
            let mut cert = null_mut();
            loop {
                // Windows releases the preceding context on each call.
                cert = unsafe { CertEnumCertificatesInStore(self.0, cert) };
                if cert.is_null() {
                    break;
                }
                if let Some(item) = unsafe { certificate_info(cert) } {
                    if visit(cert, item) {
                        unsafe { CertFreeCertificateContext(cert) };
                        break;
                    }
                }
            }
        }
    }

    impl Drop for Store {
        fn drop(&mut self) {
            unsafe { CertCloseStore(self.0, 0) };
        }
    }

    unsafe fn certificate_info(cert: *const CERT_CONTEXT) -> Option<SigningCertificate> {
        let info = (*cert).pCertInfo;
        let mut size = 0;
        let mut usage = 0;
        if CertVerifyTimeValidity(null(), info) != 0
            || CertGetCertificateContextProperty(
                cert,
                CERT_KEY_PROV_INFO_PROP_ID,
                null_mut(),
                &mut size,
            ) == 0
            || CertGetIntendedKeyUsage(X509_ASN_ENCODING, info, &mut usage, 1) == 0
            || usage & (CERT_DIGITAL_SIGNATURE_KEY_USAGE | CERT_NON_REPUDIATION_KEY_USAGE) as u8
                == 0
        {
            return None;
        }
        let mut hash = [0u8; 20];
        size = hash.len() as u32;
        if CertGetCertificateContextProperty(
            cert,
            CERT_SHA1_HASH_PROP_ID,
            hash.as_mut_ptr().cast(),
            &mut size,
        ) == 0
        {
            return None;
        }
        let name_length = CertGetNameStringW(
            cert,
            CERT_NAME_SIMPLE_DISPLAY_TYPE,
            0,
            null(),
            null_mut(),
            0,
        );
        if name_length < 2 {
            return None;
        }
        let mut name = vec![0; name_length as usize];
        CertGetNameStringW(
            cert,
            CERT_NAME_SIMPLE_DISPLAY_TYPE,
            0,
            null(),
            name.as_mut_ptr(),
            name_length,
        );
        Some(SigningCertificate {
            id: hash.iter().map(|byte| format!("{byte:02x}")).collect(),
            name: String::from_utf16_lossy(&name[..name.len() - 1]),
        })
    }

    pub(super) fn certificates() -> Result<Vec<SigningCertificate>, String> {
        let mut items = Vec::new();
        Store::open()?.visit(|_, item| {
            items.push(item);
            false
        });
        Ok(items)
    }

    pub(super) fn sign(id: &str, content: &[u8]) -> Result<Vec<u8>, String> {
        let size =
            u32::try_from(content.len()).map_err(|_| "The document is too large to sign.")?;
        let mut result = Err("The selected Windows signing certificate is unavailable.".into());
        Store::open()?.visit(|certificate, item| {
            if item.id != id {
                return false;
            }
            let mut included = certificate;
            let mut params = CRYPT_SIGN_MESSAGE_PARA {
                cbSize: size_of::<CRYPT_SIGN_MESSAGE_PARA>() as u32,
                dwMsgEncodingType: X509_ASN_ENCODING | PKCS_7_ASN_ENCODING,
                pSigningCert: certificate,
                cMsgCert: 1,
                rgpMsgCert: &mut included,
                ..Default::default()
            };
            params.HashAlgorithm.pszObjId = szOID_NIST_sha256.cast_mut();
            let mut signature = vec![0u8; 24576];
            let mut length = signature.len() as u32;
            // Windows invokes the key provider and handles any smart-card PIN dialog.
            if unsafe {
                CryptSignMessage(
                    &params,
                    1,
                    1,
                    &content.as_ptr(),
                    &size,
                    signature.as_mut_ptr(),
                    &mut length,
                )
            } == 0
            {
                result = Err(format!(
                    "Windows could not sign the document: {}",
                    io::Error::last_os_error()
                ));
            } else {
                signature.truncate(length as usize);
                result = Ok(signature);
            }
            true
        });
        result
    }
}
