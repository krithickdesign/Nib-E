// Certificate signing: signs a PDF with the person's own .p12/.pfx file.
//
// pdf-lib adds an empty signature (a signature field, its box and a value with
// space reserved for the signature), the file is written once, and then the
// reserved space is filled with a detached CMS signature (SHA-256, signed
// attributes) over every byte except that space. node-forge reads the .p12
// and makes the CMS. It is only used on the person's own certificate, never
// to check signatures from others (see signatures.ts for that).
import { PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFRef, PDFSignature, PDFStream, PDFString, StandardFonts, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib';
import { isWinAnsi } from './core';

interface SignaturePlacement {
  graphic?: Uint8Array;
  details?: { name: boolean; date: boolean; reason: boolean; location: boolean };
  /** An existing unsigned signature field, when signing a form. */
  field?: string;
  reason?: string;
  location?: string;
  contact?: string;
  /** Page index (0-based) for the visible box. */
  page: number;
  /** Visible box in page points (top-left origin, crop box), or null for an invisible signature. */
  rect: { x: number; y: number; w: number; h: number } | null;
  /** Time written into the signature (defaults to now). */
  when?: Date;
}

export type SignOptions = SignaturePlacement & (
  | { p12: Uint8Array; password: string }
  | { certificate: { name: string; sign: (bytes: Uint8Array) => Promise<Uint8Array> } }
);

export async function unsignedSignatureFields(bytes: Uint8Array): Promise<string[]> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  return doc.getForm().getFields()
    .filter((field) => field instanceof PDFSignature && !field.acroField.dict.has(PDFName.of('V')))
    .map((field) => field.getName());
}

interface SignatureBox {
  field: string;
  digital: boolean;
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

type SignatureWidget = ReturnType<PDFSignature['acroField']['getWidgets']>[number];

function hasVisualSignature(widget: SignatureWidget): boolean {
  const appearance = widget.AP()?.lookupMaybe(PDFName.of('N'), PDFDict, PDFStream);
  if (!(appearance instanceof PDFStream)) return false;
  const resources = appearance.dict.lookupMaybe(PDFName.of('Resources'), PDFDict);
  // The appearance of a Nib-E visual signature has only the Graphic image resource.
  return !!resources && !resources.has(PDFName.of('Font'))
    && !!resources.lookupMaybe(PDFName.of('XObject'), PDFDict)?.has(PDFName.of('Graphic'));
}

export async function signedSignatureBoxes(bytes: Uint8Array, signed: boolean | 'removable' = true): Promise<SignatureBox[]> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: true });
  if (doc.isEncrypted) return [];
  const fields = doc.getForm().getFields().filter((field) => field instanceof PDFSignature);
  const boxes: SignatureBox[] = [];
  const pages = doc.getPages();
  for (const field of fields) {
    const digital = field.acroField.dict.has(PDFName.of('V'));
    if (signed !== 'removable' && digital !== signed) continue;
    for (const widget of field.acroField.getWidgets()) {
      if (signed === 'removable' && !digital && !hasVisualSignature(widget)) continue;
      const page = pages.findIndex((p) => p.ref === widget.P()
        || p.node.Annots()?.asArray().some((ref) => doc.context.lookup(ref) === widget.dict));
      if (page < 0) continue;
      const rect = widget.getRectangle();
      const crop = pages[page].getCropBox();
      boxes.push({
        field: field.getName(), page, digital,
        x: rect.x - crop.x, y: crop.y + crop.height - rect.y - rect.height,
        width: rect.width, height: rect.height,
      });
    }
  }
  return boxes;
}

export async function removePdfSignature(bytes: Uint8Array, name: string): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const form = doc.getForm();
  const field = form.getFieldMaybe(name);
  if (!(field instanceof PDFSignature)) throw new Error('This signature is no longer available.');
  const value = field.acroField.dict.get(PDFName.of('V'));
  const widgets = field.acroField.getWidgets();
  if (!value && !widgets.some(hasVisualSignature)) throw new Error('This signature is no longer available.');
  if (form.getFields().some((other) => other.ref !== field.ref
    && other instanceof PDFSignature && other.acroField.dict.has(PDFName.of('V')))) {
    throw new Error('Removing this signature would invalidate another signature in the PDF.');
  }
  field.acroField.dict.delete(PDFName.of('V'));
  for (const widget of widgets) {
    const { width, height } = widget.getRectangle();
    widget.setNormalAppearance(blankSignatureAppearance(doc, width, height));
  }
  if (value instanceof PDFRef) doc.context.delete(value);
  return doc.save({ updateFieldAppearances: false });
}

export async function applyUnsignedSignatureGraphic(bytes: Uint8Array, name: string, png: Uint8Array): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const form = doc.getForm();
  const field = form.getFieldMaybe(name);
  if (!(field instanceof PDFSignature) || field.acroField.dict.has(PDFName.of('V'))) {
    throw new Error('Choose an unsigned signature field first.');
  }
  if (form.getFields().some((other) => other instanceof PDFSignature && other.acroField.dict.has(PDFName.of('V')))) {
    throw new Error('Changing this document would invalidate an existing digital signature.');
  }
  const graphic = await doc.embedPng(png);
  for (const widget of field.acroField.getWidgets()) {
    const { width, height } = widget.getRectangle();
    if (width > 0 && height > 0) {
      widget.setNormalAppearance(appearance(doc, undefined, undefined, width, height, [], graphic));
    }
  }
  return doc.save({ updateFieldAppearances: false });
}

function blankSignatureAppearance(doc: PDFDocument, width: number, height: number): PDFRef {
  const frame = width > 1 && height > 1
    ? `q 0.95 0.97 1 rg 0 0 ${width} ${height} re f 0.3 0.4 0.65 RG 0.8 w 0.4 0.4 ${width - 0.8} ${height - 0.8} re S Q`
    : '';
  return doc.context.register(doc.context.stream(frame, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, width, height] }));
}

export function addSignatureField(doc: PDFDocument, page: PDFPage, name: string, rect: { x: number; y: number; w: number; h: number }): void {
  const { x, y, w, h } = rect;
  const widget = doc.context.obj({
    Type: 'Annot', Subtype: 'Widget', FT: 'Sig', T: PDFHexString.fromText(name),
    Rect: [x, y, x + w, y + h], F: 4, P: page.ref,
    AP: { N: blankSignatureAppearance(doc, w, h) },
  });
  const ref = doc.context.register(widget);
  page.node.addAnnot(ref);
  const form = doc.catalog.getOrCreateAcroForm();
  form.addField(ref);
  form.dict.set(PDFName.of('SigFlags'), PDFNumber.of(1));
}

export interface Signer {
  name: string;
  issuer: string;
  notAfter: Date;
  selfSigned: boolean;
}

const PLACEHOLDER = '**********';
const RESERVE = 24576; // bytes reserved for the signature (certificate chains fit easily)

type Forge = typeof import('node-forge');
let forgeMod: Forge | null = null;
async function forge(): Promise<Forge> {
  if (!forgeMod) {
    const m = (await import('node-forge')) as unknown as Forge & { default?: Forge };
    forgeMod = (m.default ?? m) as Forge;
  }
  return forgeMod;
}

const toBinary = (b: Uint8Array) => {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return s;
};

interface KeyPair {
  key: import('node-forge').pki.rsa.PrivateKey;
  cert: import('node-forge').pki.Certificate;
  chain: import('node-forge').pki.Certificate[];
}

const certName = (c: import('node-forge').pki.Certificate, which: 'subject' | 'issuer') => {
  const n = c[which];
  const v = (s: string) => {
    const raw = n.getField(s)?.value as string | undefined;
    if (!raw) return raw;
    try {
      return forgeMod!.util.decodeUtf8(raw);
    } catch {
      return raw;
    }
  };
  return v('CN') || [v('GN'), v('SN')].filter(Boolean).join(' ') || v('O') || v('E') || 'Unknown';
};

async function readP12(p12: Uint8Array, password: string): Promise<KeyPair> {
  const f = await forge();
  let obj: import('node-forge').pkcs12.Pkcs12Pfx;
  try {
    const asn = f.asn1.fromDer(toBinary(p12), false);
    obj = f.pkcs12.pkcs12FromAsn1(asn, false, password);
  } catch (e) {
    const msg = String((e as Error)?.message ?? e);
    if (/mac|password|invalid/i.test(msg)) throw new Error('Wrong password for this certificate file.');
    if (/unsupported|oid/i.test(msg)) throw new Error('This certificate file uses an encryption Nib-E cannot read. Export it again as .p12/.pfx with "AES-256" or "TripleDES".');
    throw new Error(`This certificate file could not be read (${msg}).`);
  }
  const keyBags = [
    ...(obj.getBags({ bagType: f.pki.oids.pkcs8ShroudedKeyBag })[f.pki.oids.pkcs8ShroudedKeyBag] ?? []),
    ...(obj.getBags({ bagType: f.pki.oids.keyBag })[f.pki.oids.keyBag] ?? []),
  ];
  const certs = (obj.getBags({ bagType: f.pki.oids.certBag })[f.pki.oids.certBag] ?? []).map((b) => b.cert).filter((c): c is import('node-forge').pki.Certificate => !!c);
  const key = keyBags.map((b) => b.key).find(Boolean) as KeyPair['key'] | undefined;
  if (!key) {
    if (keyBags.length) throw new Error('Only RSA certificates can be used for signing for now.');
    throw new Error('This file has no private key. Use the .p12/.pfx that includes your key, not just the certificate.');
  }
  if (!certs.length) throw new Error('This file has no certificate.');
  // The certificate whose public key matches the private key.
  const cert =
    certs.find((c) => {
      const pub = c.publicKey as import('node-forge').pki.rsa.PublicKey;
      return pub?.n && pub.n.equals(key.n);
    }) ?? null;
  if (!cert) throw new Error('The certificate in this file does not match its key.');
  // Order the rest from the signer upwards where possible.
  const chain: KeyPair['cert'][] = [];
  let cur = cert;
  for (let guard = 0; guard < 8; guard++) {
    if (cur.isIssuer(cur)) break;
    const up = certs.find((c) => c !== cur && !chain.includes(c) && c.isIssuer(cur));
    if (!up) break;
    chain.push(up);
    cur = up;
  }
  for (const c of certs) if (c !== cert && !chain.includes(c)) chain.push(c);
  return { key, cert, chain };
}

/** Who a certificate file belongs to (checks the password too). */
export async function inspectP12(p12: Uint8Array, password: string): Promise<Signer> {
  const { cert } = await readP12(p12, password);
  return { name: certName(cert, 'subject'), issuer: certName(cert, 'issuer'), notAfter: cert.validity.notAfter, selfSigned: cert.isIssuer(cert) };
}

const pdfDateString = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `D:${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
};

const winAnsi = (s: string) => [...s].map((c) => (isWinAnsi(c) ? c : '?')).join('');

function fieldName(doc: PDFDocument): string {
  const used = new Set(doc.getForm().getFields().map((f) => f.getName()));
  for (let n = 1; ; n++) if (!used.has(`Signature${n}`)) return `Signature${n}`;
}

/** The visible box: a thin frame with "Digitally signed by …", the date and the reason. */
function appearance(doc: PDFDocument, font: PDFFont | undefined, bold: PDFFont | undefined, w: number, h: number, lines: { text: string; bold?: boolean }[], graphic?: PDFImage): PDFRef {
  const pad = Math.min(6, h * 0.12);
  const rows = lines.length;
  const graphicWidth = graphic ? (rows ? w * 0.4 : w) : 0;
  const textX = pad + graphicWidth;
  let size = Math.min(11, (h - pad * 2) / (Math.max(1, rows) * 1.25));
  for (const l of lines) {
    const f = (l.bold ? bold : font)!;
    const fit = (w - textX - pad) / Math.max(1, f.widthOfTextAtSize(l.text, 1));
    size = Math.min(size, fit);
  }
  size = Math.max(1, size);
  const lead = size * 1.25;
  const total = lead * rows;
  let y = h / 2 + total / 2 - size;
  let ops = `q 0.94 0.96 1 rg 0 0 ${w} ${h} re f 0.25 0.35 0.75 RG 0.8 w 0.4 0.4 ${w - 0.8} ${h - 0.8} re S Q\n`;
  if (graphic) {
    const image = graphic.scaleToFit(Math.max(1, graphicWidth - pad * 2), Math.max(1, h - pad * 2));
    ops += `q ${image.width} 0 0 ${image.height} ${(graphicWidth - image.width) / 2} ${(h - image.height) / 2} cm /Graphic Do Q\n`;
  }
  ops += 'BT 0.1 0.12 0.2 rg\n';
  for (const l of lines) {
    const enc = (l.bold ? bold : font)!.encodeText(l.text).toString();
    ops += `/${l.bold ? 'F2' : 'F1'} ${size.toFixed(2)} Tf 1 0 0 1 ${textX.toFixed(2)} ${y.toFixed(2)} Tm ${enc} Tj\n`;
    y -= lead;
  }
  ops += 'ET';
  const stream = doc.context.stream(ops, {
    Type: 'XObject',
    Subtype: 'Form',
    BBox: [0, 0, w, h],
    Resources: { ...(font && bold ? { Font: { F1: font.ref, F2: bold.ref } } : {}), ...(graphic ? { XObject: { Graphic: graphic.ref } } : {}) },
  });
  return doc.context.register(stream);
}

async function addPlaceholder(bytes: Uint8Array, opts: SignOptions, who: string, when: Date): Promise<Uint8Array> {
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (e) {
    if (/encrypt/i.test(String(e))) throw new Error('Remove the password protection first, then sign.');
    throw e;
  }
  if (doc.isEncrypted) throw new Error('Remove the password protection first, then sign.');
  const pages = doc.getPages();
  const page: PDFPage = pages[Math.min(Math.max(0, opts.page), pages.length - 1)];
  const ctx = doc.context;

  const sig = ctx.obj({
    Type: 'Sig',
    Filter: 'Adobe.PPKLite',
    SubFilter: 'adbe.pkcs7.detached',
    ByteRange: [0, PDFName.of(PLACEHOLDER), PDFName.of(PLACEHOLDER), PDFName.of(PLACEHOLDER)],
    Contents: PDFHexString.of('0'.repeat(RESERVE * 2)),
    M: PDFString.fromDate(when),
    Name: PDFHexString.fromText(who),
    Prop_Build: { App: { Name: 'Nib-E' } },
  });
  if (opts.reason) sig.set(PDFName.of('Reason'), PDFHexString.fromText(opts.reason));
  if (opts.location) sig.set(PDFName.of('Location'), PDFHexString.fromText(opts.location));
  if (opts.contact) sig.set(PDFName.of('ContactInfo'), PDFHexString.fromText(opts.contact));
  const sigRef = ctx.register(sig);
  const graphic = opts.graphic ? await doc.embedPng(opts.graphic) : undefined;
  const details = opts.details ?? { name: true, date: true, reason: true, location: true };
  const lines: { text: string; bold?: boolean }[] = [];
  if (details.name) lines.push({ text: winAnsi(`Digitally signed by ${who}`), bold: true });
  if (details.date) {
    const date = when.toISOString();
    lines.push({ text: `Date: ${date.slice(0, 10)} ${date.slice(11, 16)} UTC` });
  }
  if (details.reason && opts.reason) lines.push({ text: winAnsi(`Reason: ${opts.reason}`) });
  if (details.location && opts.location) lines.push({ text: winAnsi(`Location: ${opts.location}`) });

  const form = doc.getForm();
  const acroForm = doc.catalog.getOrCreateAcroForm();
  acroForm.dict.set(PDFName.of('SigFlags'), PDFNumber.of(3));
  acroForm.dict.delete(PDFName.of('NeedAppearances'));

  if (opts.field) {
    const field = form.getFieldMaybe(opts.field);
    if (!(field instanceof PDFSignature) || field.acroField.dict.has(PDFName.of('V'))) {
      throw new Error('The selected signature field is no longer available.');
    }
    field.acroField.dict.set(PDFName.of('V'), sigRef);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    for (const widget of field.acroField.getWidgets()) {
      const { width, height } = widget.getRectangle();
      if (width > 0 && height > 0) {
        widget.setNormalAppearance(appearance(doc, font, bold, width, height, lines, graphic));
      }
    }
    return doc.save({ useObjectStreams: false, addDefaultPage: false, updateFieldAppearances: false });
  }

  let rect = [0, 0, 0, 0];
  let ap: PDFRef;
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  if (opts.rect) {
    const box = page.getCropBox();
    const { x, y, w, h } = opts.rect;
    const x0 = box.x + x;
    const y1 = box.y + box.height - y;
    rect = [x0, y1 - h, x0 + w, y1];
    ap = appearance(doc, font, bold, w, h, lines, graphic);
  } else {
    ap = ctx.register(ctx.stream('', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 0, 0] }));
  }

  const widget = ctx.obj({
    Type: 'Annot',
    Subtype: 'Widget',
    FT: 'Sig',
    Rect: rect,
    V: sigRef,
    T: PDFHexString.fromText(fieldName(doc)),
    F: 4 | (opts.rect ? 0 : 2) | 128, // print, hidden when invisible, locked
    P: page.ref,
    AP: { N: ap },
  });
  const widgetRef = ctx.register(widget);
  page.node.addAnnot(widgetRef);
  acroForm.addField(widgetRef);

  return doc.save({ useObjectStreams: false, addDefaultPage: false, updateFieldAppearances: false });
}

const latin1 = (b: Uint8Array) => {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return s;
};

/** Signs `bytes` (a finished PDF). Returns the signed file. Existing signatures in it stop being valid. */
export async function signPdf(bytes: Uint8Array, opts: SignOptions): Promise<Uint8Array> {
  const when = opts.when ?? new Date();
  if ('certificate' in opts) {
    return signDetached(bytes, opts, opts.certificate.name, when, opts.certificate.sign);
  }
  const f = await forge();
  const { key, cert, chain } = await readP12(opts.p12, opts.password);
  const who = certName(cert, 'subject');
  if (when > cert.validity.notAfter) throw new Error(`This certificate expired on ${cert.validity.notAfter.toISOString().slice(0, 10)}.`);
  if (when < cert.validity.notBefore) throw new Error(`This certificate is only valid from ${cert.validity.notBefore.toISOString().slice(0, 10)}.`);

  return signDetached(bytes, opts, who, when, async (signed) => {
    const p7 = f.pkcs7.createSignedData();
    p7.content = f.util.createBuffer(latin1(signed));
    p7.addCertificate(cert);
    for (const c of chain) p7.addCertificate(c);
    p7.addSigner({
      key,
      certificate: cert,
      digestAlgorithm: f.pki.oids.sha256,
      authenticatedAttributes: [
        { type: f.pki.oids.contentType, value: f.pki.oids.data },
        { type: f.pki.oids.messageDigest },
        { type: f.pki.oids.signingTime, value: when as unknown as string },
      ],
    });
    p7.sign({ detached: true });
    return Uint8Array.from(f.asn1.toDer(p7.toAsn1()).getBytes(), (byte) => byte.charCodeAt(0));
  });
}

async function signDetached(
  bytes: Uint8Array,
  opts: SignOptions,
  who: string,
  when: Date,
  sign: (content: Uint8Array) => Promise<Uint8Array>,
): Promise<Uint8Array> {
  const out = await addPlaceholder(bytes, opts, who, when);
  const text = latin1(out);

  // Locate our signature value: the placeholder byte range is unique.
  const brMatch = /\/ByteRange\s*\[\s*0\s+\/\*{10}\s+\/\*{10}\s+\/\*{10}\s*\]/.exec(text);
  if (!brMatch) throw new Error('Could not prepare the signature (byte range not found).');
  const contentsTag = text.indexOf('/Contents', brMatch.index - RESERVE * 2 - 200);
  let start = -1;
  // Find the reserved hex string near the byte range (pdf-lib may write keys in any order).
  const zeros = '<' + '0'.repeat(RESERVE * 2) + '>';
  start = text.indexOf(zeros, Math.max(0, contentsTag));
  if (start < 0) start = text.indexOf(zeros);
  if (start < 0 || text.indexOf(zeros, start + 1) >= 0) throw new Error('Could not prepare the signature (reserved space not found).');
  const end = start + zeros.length;
  const range = [0, start, end, out.length - end];
  let br = `/ByteRange [${range.join(' ')}]`;
  if (br.length > brMatch[0].length) throw new Error('Could not prepare the signature (file too large).');
  br = br.padEnd(brMatch[0].length, ' ');
  for (let i = 0; i < br.length; i++) out[brMatch.index + i] = br.charCodeAt(i);

  // Detached CMS over both ranges.
  const signed = new Uint8Array(range[1] + range[3]);
  signed.set(out.subarray(0, range[1]));
  signed.set(out.subarray(range[2]), range[1]);
  const der = await sign(signed);
  if (!der.length || der.length > RESERVE) throw new Error('The certificate signature does not fit.');
  let hex = '';
  for (const byte of der) hex += byte.toString(16).padStart(2, '0');
  hex = hex.toUpperCase().padEnd(RESERVE * 2, '0');
  for (let i = 0; i < hex.length; i++) out[start + 1 + i] = hex.charCodeAt(i);
  return out;
}

export { pdfDateString };
