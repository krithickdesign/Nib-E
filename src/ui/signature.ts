// Drawn signatures: draw once in a pad, then tap a page to place it.
// The signature is saved in this browser only (never uploaded).
import { drawLive } from '../ink/stroke';
import greatVibes from '@fontsource/great-vibes/files/great-vibes-latin-400-normal.woff2?inline';
import dancingScript from '@fontsource/dancing-script/files/dancing-script-latin-400-normal.woff2?inline';
import pacifico from '@fontsource/pacifico/files/pacifico-latin-400-normal.woff2?inline';
import { toPage, uid, type InkItem, type PageEntry, type Pt } from '../model';

export interface Signature {
  strokes: { pts: Pt[]; sim: boolean }[];
  w: number;
  h: number;
}

const KEY = 'nib.signature.v1';
const PAD_PEN = 3.4; // pad pixels
const PLACE_WIDTH = 150; // points
export const SIGNATURE_FONTS = [
  { name: 'Great Vibes', url: greatVibes },
  { name: 'Dancing Script', url: dancingScript },
  { name: 'Pacifico', url: pacifico },
] as const;

export interface SignatureTextStyle {
  font: (typeof SIGNATURE_FONTS)[number]['name'];
  bold: boolean;
  italic: boolean;
  underline: boolean;
}

export const DEFAULT_SIGNATURE_STYLE: SignatureTextStyle = {
  font: 'Great Vibes', bold: false, italic: false, underline: false,
};

const signatureFonts = new Map<string, Promise<FontFace>>();

function loadSignatureFont(name: SignatureTextStyle['font']): Promise<FontFace> {
  let loaded = signatureFonts.get(name);
  if (!loaded) {
    const { url } = SIGNATURE_FONTS.find((font) => font.name === name) ?? SIGNATURE_FONTS[0];
    loaded = new FontFace(`Nib-E ${name}`, `url("${url}")`).load().then((face) => {
      document.fonts.add(face);
      return face;
    }).catch((error: unknown) => {
      signatureFonts.delete(name);
      throw error;
    });
    signatureFonts.set(name, loaded);
  }
  return loaded;
}

export function savedSignature(): Signature | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Signature) : null;
  } catch {
    return null;
  }
}

let memory: Signature | null = null;

export async function getSignature(): Promise<Signature | null> {
  return memory ?? savedSignature() ?? openSignaturePad();
}

export function hasSignature(): boolean {
  return !!(memory ?? savedSignature());
}

/** Renders a visual mark for embedding in a PDF signature appearance. */
export async function signatureGraphic(mark: Signature | string, style = DEFAULT_SIGNATURE_STYLE): Promise<Uint8Array> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const ink = '#1b1f2e';
  if (typeof mark === 'string') {
    await loadSignatureFont(style.font);
    await document.fonts.load(`52px "${style.font}"`, mark);
    const font = `52px "Nib-E ${style.font}", "${style.font}"`;
    ctx.font = font;
    const metrics = ctx.measureText(mark);
    const left = Math.max(0, metrics.actualBoundingBoxLeft);
    const right = Math.max(metrics.width, metrics.actualBoundingBoxRight);
    const baseline = 12 + metrics.actualBoundingBoxAscent;
    const slant = style.italic ? 0.2 : 0;
    canvas.width = Math.ceil(left + right + slant * (metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent)) + 24;
    canvas.height = Math.ceil(baseline + Math.max(metrics.actualBoundingBoxDescent, style.underline ? 9 : 0)) + 12;
    ctx.font = font;
    ctx.fillStyle = ink;
    ctx.strokeStyle = ink;
    const x = 12 + left + slant * metrics.actualBoundingBoxDescent;
    ctx.save();
    ctx.translate(x, baseline);
    ctx.transform(1, 0, -slant, 1, 0, 0);
    if (style.bold) {
      ctx.lineWidth = 1.6;
      ctx.lineJoin = 'round';
      ctx.strokeText(mark, 0, 0);
    }
    ctx.fillText(mark, 0, 0);
    ctx.restore();
    if (style.underline) ctx.fillRect(x, baseline + 7, metrics.width, style.bold ? 2.4 : 1.4);
  } else {
    const scale = Math.min(2, 900 / Math.max(mark.w, mark.h));
    canvas.width = Math.ceil(mark.w * scale) + 16;
    canvas.height = Math.ceil(mark.h * scale) + 16;
    ctx.setTransform(scale, 0, 0, scale, 8, 8);
    for (const stroke of mark.strokes) {
      drawLive(ctx, { kind: 'pen', color: ink, size: PAD_PEN, sim: stroke.sim, pts: stroke.pts });
    }
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Could not create the signature graphic.');
  return new Uint8Array(await blob.arrayBuffer());
}

export function placeSignature(sig: Signature, entry: PageEntry, cx: number, cy: number, color: string): InkItem[] {
  const scale = PLACE_WIDTH / Math.max(1, sig.w);
  return sig.strokes.map((s) => ({
    id: uid('s'),
    type: 'ink' as const,
    kind: 'pen' as const,
    color,
    size: Math.max(0.8, PAD_PEN * scale),
    sim: s.sim,
    pts: s.pts.map(([x, y, p]) => {
      const [ux, uy] = toPage(entry, cx + (x - sig.w / 2) * scale, cy + (y - sig.h / 2) * scale);
      return [ux, uy, p] as Pt;
    }),
  }));
}

/** Opens the signature pad. Resolves with the new signature, or null if cancelled. */
export function openSignaturePad(): Promise<Signature | null> {
  const dlg = document.getElementById('sign-dialog') as HTMLDialogElement;
  const canvas = dlg.querySelector('canvas') as HTMLCanvasElement;
  const clearBtn = dlg.querySelector('[data-act="clear"]') as HTMLButtonElement;
  const useBtn = dlg.querySelector('[data-act="use"]') as HTMLButtonElement;
  const cancelBtn = dlg.querySelector('[data-act="cancel"]') as HTMLButtonElement;
  const remember = dlg.querySelector('#sign-remember') as HTMLInputElement;
  const ctx = canvas.getContext('2d')!;
  const strokes: { pts: Pt[]; sim: boolean }[] = [];
  let current: { pts: Pt[]; sim: boolean } | null = null;
  const ratio = Math.min(window.devicePixelRatio || 1, 3);

  const sizeCanvas = () => {
    const r = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(r.width * ratio));
    canvas.height = Math.max(1, Math.round(r.height * ratio));
    redraw();
  };
  const ink = '#1b1f2e'; // the pad is always white paper
  const redraw = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    for (const s of current ? [...strokes, current] : strokes) drawLive(ctx, { kind: 'pen', color: ink, size: PAD_PEN, sim: s.sim, pts: s.pts });
    useBtn.disabled = strokes.length === 0;
  };
  const point = (e: PointerEvent): Pt => {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top, e.pointerType === 'pen' && e.pressure ? e.pressure : 0.5];
  };
  const down = (e: PointerEvent) => {
    canvas.setPointerCapture(e.pointerId);
    current = { pts: [point(e)], sim: e.pointerType !== 'pen' };
    redraw();
  };
  const move = (e: PointerEvent) => {
    if (!current) return;
    for (const ev of e.getCoalescedEvents?.() ?? [e]) current.pts.push(point(ev));
    redraw();
  };
  const up = () => {
    if (current && current.pts.length) strokes.push(current);
    current = null;
    redraw();
  };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  const onClear = () => {
    strokes.length = 0;
    redraw();
  };
  clearBtn.addEventListener('click', onClear);

  return new Promise((resolve) => {
    const finish = (sig: Signature | null) => {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      clearBtn.removeEventListener('click', onClear);
      useBtn.onclick = null;
      cancelBtn.onclick = null;
      dlg.onclose = null;
      if (dlg.open) dlg.close();
      resolve(sig);
    };
    useBtn.onclick = () => {
      const all = strokes.flatMap((s) => s.pts);
      if (!all.length) return;
      const minX = Math.min(...all.map((p) => p[0]));
      const minY = Math.min(...all.map((p) => p[1]));
      const maxX = Math.max(...all.map((p) => p[0]));
      const maxY = Math.max(...all.map((p) => p[1]));
      const sig: Signature = {
        w: Math.max(1, maxX - minX),
        h: Math.max(1, maxY - minY),
        strokes: strokes.map((s) => ({ sim: s.sim, pts: s.pts.map(([x, y, p]) => [x - minX, y - minY, p] as Pt) })),
      };
      memory = sig;
      try {
        if (remember.checked) localStorage.setItem(KEY, JSON.stringify(sig));
        else localStorage.removeItem(KEY);
      } catch {
        /* storage unavailable: keep it for this session only */
      }
      finish(sig);
    };
    cancelBtn.onclick = () => finish(null);
    dlg.onclose = () => finish(null);
    dlg.showModal();
    requestAnimationFrame(sizeCanvas);
  });
}
