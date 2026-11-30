// Signing and signature checks without a browser: npx tsx test/signatures.ts
// Signs a fixture with the test-only certificate, then checks the result, a
// tampered copy, a copy with bytes added, and a file signed twice by another tool.
import { readFileSync } from 'node:fs';
import { init } from '@embedpdf/pdfium';
import { setPdfium } from '../src/pdf/core';
import { PDFDocument, PDFName } from 'pdf-lib';
import { addSignatureField, applyUnsignedSignatureGraphic, signPdf, inspectP12, removePdfSignature, signedSignatureBoxes, unsignedSignatureFields } from '../src/pdf/sign';
import { checkSignatures } from '../src/pdf/signatures';

const fx = (n: string) => readFileSync(new URL(`./fixtures/${n}`, import.meta.url));
const m = await init({ wasmBinary: readFileSync(new URL('../node_modules/@embedpdf/pdfium/dist/pdfium.wasm', import.meta.url)) } as never);
m.PDFiumExt_Init();
setPdfium(m);

let failed = 0;
const check = (name: string, ok: boolean, info = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? `  (${info})` : ''}`);
  if (!ok) failed++;
};

const p12 = fx('test-only-cert.p12');
const who = await inspectP12(p12, 'test');
check('reads the test certificate', who.name === 'Nib-E Test Signer' && who.selfSigned);
let wrong = '';
await inspectP12(p12, 'nope').catch((e: Error) => (wrong = e.message));
check('wrong password is reported clearly', /Wrong password/.test(wrong), wrong);

const signed = await signPdf(fx('retype.pdf'), { p12, password: 'test', reason: 'Test – für März', page: 0, rect: { x: 330, y: 700, w: 220, h: 58 } });
let r = await checkSignatures(signed);
check('own signature is intact', r.length === 1 && r[0].status === 'valid' && r[0].signer === 'Nib-E Test Signer', r[0]?.summary);
check('reason survives (Unicode)', r[0]?.reason === 'Test – für März', r[0]?.reason);

const formDoc = await PDFDocument.load(signed);
const signatureField = formDoc.getForm().getField('Signature1');
signatureField.acroField.dict.delete(PDFName.of('V'));
const unsignedForm = await formDoc.save();
check('finds an existing unsigned signature field', (await unsignedSignatureFields(unsignedForm)).join() === 'Signature1');
check('blank signature fields do not produce signature warnings', (await checkSignatures(unsignedForm)).length === 0);
const signedForm = await signPdf(unsignedForm, { p12, password: 'test', field: 'Signature1', page: 0, rect: null });
check('signs the existing field without adding another', (await PDFDocument.load(signedForm)).getForm().getFields().length === 1
  && (await unsignedSignatureFields(signedForm)).length === 0
  && (await checkSignatures(signedForm))[0]?.status === 'valid');
const boxes = await signedSignatureBoxes(signedForm);
check('finds the visible signature on its page', boxes.length === 1 && boxes[0].field === 'Signature1'
  && boxes[0].page === 0 && boxes[0].width > 0 && boxes[0].height > 0);
const removed = await removePdfSignature(signedForm, 'Signature1');
check('removing the signature produces an unsigned copy', (await checkSignatures(removed)).length === 0
  && (await signedSignatureBoxes(removed)).length === 0 && (await unsignedSignatureFields(removed)).join() === 'Signature1'
  && (await signedSignatureBoxes(removed, false))[0]?.width === boxes[0]?.width
  && (await checkSignatures(signedForm))[0]?.status === 'valid');
const newForm = await PDFDocument.create();
addSignatureField(newForm, newForm.addPage(), 'Signing box', { x: 30, y: 40, w: 200, h: 55 });
const newFormBytes = await newForm.save();
check('placed signing box is a reusable PDF signature field', (await unsignedSignatureFields(newFormBytes)).join() === 'Signing box'
  && (await signedSignatureBoxes(newFormBytes, false))[0]?.width === 200);
const logo = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a4foAAAAASUVORK5CYII=', 'base64');
const visual = await applyUnsignedSignatureGraphic(newFormBytes, 'Signing box', logo);
check('visual mark leaves a reusable unsigned field', (await unsignedSignatureFields(visual)).join() === 'Signing box'
  && (await checkSignatures(visual)).length === 0);
check('visual mark is removable from its existing field', (await signedSignatureBoxes(visual, 'removable'))[0]?.field === 'Signing box');
const clearedVisual = await removePdfSignature(visual, 'Signing box');
check('clearing a visual mark keeps the field and clears its removal action', (await unsignedSignatureFields(clearedVisual)).join() === 'Signing box'
  && (await signedSignatureBoxes(clearedVisual, 'removable')).length === 0);
const graphicSigned = await signPdf(newFormBytes, { p12, password: 'test', field: 'Signing box', page: 0, rect: null, graphic: logo });
check('PNG appearance is included in the verified digital signature', (await checkSignatures(graphicSigned))[0]?.status === 'valid'
  && Buffer.from(graphicSigned).includes('/Graphic Do'));

const bad = signed.slice();
const at = Buffer.from(bad).indexOf('/MediaBox');
bad[at + 13] = bad[at + 13] === 0x31 ? 0x32 : 0x31;
r = await checkSignatures(bad);
check('a changed byte makes it not valid', r[0]?.status === 'invalid', r[0]?.summary);

r = await checkSignatures(new Uint8Array([...signed, ...Buffer.from('\n% added\n')]));
check('bytes added after signing: changed after', r[0]?.status === 'changed', r[0]?.summary);

r = await checkSignatures(fx('signed.pdf'));
check('file signed twice by another tool: first changed, second intact', r.map((x) => x.status).join(',') === 'changed,valid', r.map((x) => x.status).join(','));
check('...the first one says a later signature was added', /later signature/.test(r[0]?.notes.join(' ') ?? ''));

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
