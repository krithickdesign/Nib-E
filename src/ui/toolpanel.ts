// The right-hand panel: "Toolbox" home and one view per tool.
import {
  attachmentBytes,
  applySignatureGraphicToDocument,
  listAttachments,
  documentSignatures,
  signAndSave,
  ocrNow,
  scannedPages,
  compressAndSave,
  exportImages,
  fieldCount,
  imagesAsPdf,
  loadImage,
  markSearch,
  markWholePage,
  mergeBytes,
  mergeFile,
  openBytes,
  pendingRedactions,
  protectAndSave,
  saveNotes,
  saveSelection,
  splitAndSave,
} from '../doc';
import { DEFAULT_HF, DEFAULT_WM, shownSize, uid, type HeaderFooter, type Template, type Watermark } from '../model';
import type { Finding } from '../pdf/check';
import type { SignatureReport } from '../pdf/signatures';
import type { PrintReport } from '../pdf/printcheck';
import { store, type PanelView, type Tool } from '../store';
import { icon } from './icons';
import { DEFAULT_SIGNATURE_STYLE, openSignaturePad, SIGNATURE_FONTS, signatureGraphic, type SignatureTextStyle } from './signature';
import { toast } from './toast';
import { STAMPS, TOOL_INFO } from './tools';
import { openHelp } from './help';
import { SPELL_LANGS } from './spelling';
import { addPngStamp, deleteStamp, myStamps, openStampMaker, useStamp } from './stamps';
import { VERSION } from '../version';
import { buildLabel, EDITION, updateNote } from '../config';
import { isDesktop, invoke } from '../platform/env';
import { idbClear } from '../platform/idb';
import { setKeep } from '../library';
import { saveFile, type FileRef } from '../platform/files';
import { exportBackup } from '../saving';
import { FEEL_LABEL } from './dock';
import { currentLang, LANGUAGES, setLanguage, t, type LangPref } from '../i18n';
import { petChange, petClick, petInput, petPanel } from '../nibby/panel';
import { onPetChange } from '../nibby/state';
import { petSignal } from '../nibby/signals';

export interface PanelHost {
  busy<T>(label: string, fn: () => Promise<T>): Promise<T | undefined>;
  scrollToPage(i: number): void;
  applyRedactions(): void;
  /** Opens Find (Ctrl+F) in the tool bar. */
  openFind(): void;
  dropSignatureField(x: number, y: number): void;
}

interface ToolEntry {
  view: PanelView;
  label: string;
  icon: string;
  desc: string;
  /** More words people may search for (English). */
  keys?: string;
}

interface ToolGroup {
  title: string;
  tools: ToolEntry[];
}

// Names are deliberately Nib-E's own wording (noun forms), not other apps' menu labels.
const GROUPS: ToolGroup[] = [
  {
    title: 'Write',
    tools: [
      { view: 'edit', label: 'Content editor', icon: 'edit', desc: 'Text, images, header and footer, watermark, links', keys: 'edit change words typewriter picture logo page numbers' },
      { view: 'fill', label: 'Form filling & signature', icon: 'fillSign', desc: 'Type into form boxes, tick boxes, sign', keys: 'form fill checkbox signature initials' },
      { view: 'form', label: 'Form builder', icon: 'form', desc: 'Turn found boxes into real form fields', keys: 'fillable fields create form acroform' },
      { view: 'comment', label: 'Annotations', icon: 'comment', desc: 'Notes, text highlights, shapes, drawing', keys: 'comment sticky note highlight underline strike arrow markup annotate' },
      { view: 'stamp', label: 'Stamp library', icon: 'stamp', desc: 'Approved, Draft, Confidential, your own', keys: 'stamp seal' },
    ],
  },
  {
    title: 'Pages',
    tools: [
      { view: 'organize', label: 'Page manager', icon: 'organize', desc: 'Insert, rotate, crop, split, move, delete, extract', keys: 'pages rotate turn crop split separate divide cut delete remove extract move reorder insert blank' },
      { view: 'combine', label: 'File merger', icon: 'combine', desc: 'Add PDFs or images as pages', keys: 'merge combine join append' },
      { view: 'compress', label: 'Size reducer', icon: 'compress', desc: 'Shrink large photos', keys: 'compress reduce smaller shrink size optimize email' },
      { view: 'attachments', label: 'Attachments', icon: 'attach', desc: 'Files inside this PDF, portfolios', keys: 'embedded files portfolio' },
    ],
  },
  {
    title: 'Protect',
    tools: [
      { view: 'redact', label: 'PDF redaction', icon: 'redact', desc: 'Remove text and images for good', keys: 'redact black out censor hide blackout privacy' },
      { view: 'protect', label: 'Password lock', icon: 'protect', desc: 'Password with AES-256', keys: 'password encrypt lock protect secure' },
      { view: 'signatures', label: 'Digital signatures', icon: 'certificate', desc: 'Check signatures, sign with a certificate', keys: 'certificate verify validate p12 pfx cac piv smart card windows' },
      { view: 'check', label: 'Safety report', icon: 'shield', desc: 'What this file contains (safe mode)', keys: 'safe mode security scripts javascript malware' },
    ],
  },
  {
    title: 'Convert',
    tools: [
      { view: 'export', label: 'Image export', icon: 'exportImg', desc: 'Pages as PNG or JPEG', keys: 'export images jpg convert picture' },
      { view: 'ocr', label: 'Text recognition', icon: 'ocr', desc: 'Make scans searchable (OCR)', keys: 'ocr recognize scan searchable copy text' },
      { view: 'printcheck', label: 'Print check', icon: 'print', desc: 'Fonts, image sharpness, bleed for printing', keys: 'print preflight resolution' },
      { view: 'create', label: 'Image to PDF', icon: 'createPdf', desc: 'Photos and scans into one PDF', keys: 'images photos scans jpg png convert' },
    ],
  },
  {
    title: 'Study',
    tools: [{ view: 'study', label: 'Study mode', icon: 'study', desc: 'PDF beside a notebook', keys: 'study notebook notes students lecture' }],
  },
];

const SETTINGS_ENTRY: ToolEntry = { view: 'settings', label: 'Settings', icon: 'settings', desc: 'Appearance, pen feel, saving, saved data', keys: 'preferences language dark mode theme interface size bigger smaller spelling privacy forget backup' };
const PET_ENTRY: ToolEntry = { view: 'pet', label: 'Nibby', icon: 'pet', desc: 'Desk pet and focus timer (optional)', keys: 'pet desk pet companion focus timer pomodoro' };

const ALL_TOOLS: ToolEntry[] = [...GROUPS.flatMap((g) => g.tools), PET_ENTRY, SETTINGS_ENTRY];

/** Panel title for a tool view (used by other modules for consistent wording). */
export function toolLabel(v: PanelView): string {
  return ALL_TOOLS.find((t) => t.view === v)?.label ?? '';
}

export const UI_SIZES = [1, 1.25, 1.5, 1.75, 2];

/** Views that work with no file open (the rest are greyed out on the start screen). */
const NO_DOC_VIEWS: PanelView[] = ['home', 'settings', 'create', 'study', 'pet'];

const LATER: { label: string; icon: string }[] = [
  { label: 'Office conversion', icon: 'word' },
  { label: 'Version diff', icon: 'compare' },
  { label: 'Measuring tool', icon: 'measure' },
];

const TITLES: Partial<Record<PanelView, string>> = {
  hf: 'Header and footer',
  wm: 'Watermark',
};

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function toolBtn(tool: Tool, label?: string, sub?: string): string {
  const info = TOOL_INFO[tool];
  return `<button class="row-btn" type="button" data-tool="${tool}" aria-pressed="${store.tool === tool}">${icon(info.icon)}<span class="row-text"><span>${label ?? info.label}</span>${sub ? `<small>${sub}</small>` : ''}</span></button>`;
}

function actBtn(act: string, ic: string, label: string, sub?: string, extra = ''): string {
  return `<button class="row-btn" type="button" data-act="${act}" ${extra}>${icon(ic)}<span class="row-text"><span>${label}</span>${sub ? `<small>${sub}</small>` : ''}</span></button>`;
}

function section(title: string, body: string): string {
  return `<section class="pv-section"><h3>${title}</h3>${body}</section>`;
}

function signatureFieldTile(): string {
  return actBtn('sig-place-field', 'certificate', 'Signature field', 'Drag onto the page, or click to draw', 'data-signature-tile');
}

function pick(accept: string, multiple: boolean): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.addEventListener('change', () => resolve([...(input.files ?? [])]));
    input.click();
  });
}

const fmtBytes = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export class ToolPanel {
  private body: HTMLElement;
  private title: HTMLElement;
  private back: HTMLButtonElement;
  private lastResult = '';
  /** Signature check results, per source id. */
  private sigs: { src: string; list: SignatureReport[] | null; error?: string } | null = null;
  /** The certificate file picked for signing (kept in memory only, never stored). */
  private p12: { name: string; bytes: Uint8Array } | null = null;
  private windowsSigning: { doc: string; certificates: { id: string; name: string }[]; fields: string[] } | null = null;
  private signedCopy: { name: string; bytes: Uint8Array; ref: FileRef | null; page: number; field?: string } | null = null;
  private signingGraphic: { bytes: Uint8Array; label: string } | null = null;
  private typedSignature = { text: '', style: DEFAULT_SIGNATURE_STYLE };

  private async openSignedCopy(): Promise<void> {
    const copy = this.signedCopy;
    if (!copy) return;
    const opened = await this.host.busy('Opening signed copy…', () => openBytes(copy.name, copy.bytes, { ref: copy.ref }));
    if (!opened || store.doc !== opened) return;
    this.signedCopy = null;
    store.setPanel('signatures');
    let page = copy.page;
    if (copy.field) {
      const { signedSignatureBoxes } = await import('../pdf/sign');
      const boxes = await signedSignatureBoxes(copy.bytes).catch(() => []);
      page = boxes.find((box) => box.field === copy.field)?.page ?? page;
    }
    if (store.doc === opened) this.host.scrollToPage(page);
  }
  private printReport: { doc: string; report: PrintReport } | null = null;
  /** null: not checked yet, undefined: checking. */
  private ocrOk: boolean | null | undefined = null;
  private lastOcr: { doc: string; text: string } | null = null;
  /** Toolbox search (kept while the panel redraws). */
  private toolQuery = '';

  constructor(root: HTMLElement, private host: PanelHost) {
    this.body = root.querySelector('#panel-body')!;
    this.title = root.querySelector('#panel-title')!;
    this.back = root.querySelector('#panel-back')!;
    this.back.innerHTML = icon('back');
    this.back.addEventListener('click', () => store.setPanel(this.parentOf(store.panel)));
    (root.querySelector('#panel-close') as HTMLButtonElement).innerHTML = icon('close');
    root.querySelector('#panel-close')!.addEventListener('click', () => store.setPrefs({ rightOpen: false }));
    this.body.addEventListener('click', (e) => void this.onClick(e));
    this.body.addEventListener('pointerdown', (e) => this.startSignatureFieldDrag(e));
    this.body.addEventListener('change', (e) => this.onChange(e));
    this.body.addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement;
      if (el.id === 'pf-tool-search') {
        this.toolQuery = el.value;
        this.filterTools();
      } else {
        if (el.closest('[data-typed-signature]')) this.updateTypedSignature();
        petInput(el);
      }
    });
    this.body.addEventListener('keydown', (e) => {
      const el = e.target as HTMLInputElement;
      if (el.id !== 'pf-tool-search') return;
      if (e.key === 'Enter') {
        e.preventDefault();
        (this.body.querySelector('.tool-list li:not([hidden]) [data-view], .tool-list li:not([hidden]) [data-act]') as HTMLElement | null)?.click();
      } else if (e.key === 'Escape' && el.value) {
        e.preventDefault();
        e.stopPropagation();
        el.value = '';
        this.toolQuery = '';
        this.filterTools();
      }
    });
    onPetChange(() => {
      if (store.panel === 'pet') this.render();
    });
    this.body.addEventListener('submit', (e) => e.preventDefault());
    store.on((why) => {
      if (why === 'panel') {
        this.lastResult = '';
        this.render();
      } else if (why === 'doc') {
        this.typedSignature = { ...this.typedSignature, text: '' };
        this.render();
      } else if (why === 'fields' || why === 'tool' || why === 'mode' || why === 'notes' || why === 'decor') this.render();
      else if ((why === 'items' || why === 'pages' || why === 'prefs' || why === 'library') && ['redact', 'fill', 'form', 'study', 'stamp', 'organize', 'settings'].includes(store.panel)) this.render();
    });
    this.render();
  }

  private updateTypedSignature(): void {
    const controls = this.body.querySelector<HTMLElement>('[data-typed-signature]');
    if (!controls) return;
    const text = controls.querySelector<HTMLInputElement>('#pf-sigtext')!.value;
    const selection = controls.querySelector<HTMLSelectElement>('#pf-sigfont')!.value;
    const font = SIGNATURE_FONTS.find((item) => item.name === selection)?.name ?? DEFAULT_SIGNATURE_STYLE.font;
    const checked = (format: string) => controls.querySelector<HTMLInputElement>(`#pf-sig-${format}`)!.checked;
    const style = { font, bold: checked('bold'), italic: checked('italic'), underline: checked('underline') };
    this.typedSignature = { text, style };
    const preview = controls.querySelector<HTMLOutputElement>('output')!;
    preview.hidden = !text.trim();
    preview.textContent = text;
    Object.assign(preview.style, {
      fontFamily: `"${font}"`,
      fontWeight: style.bold ? '700' : '400',
      fontStyle: style.italic ? 'italic' : 'normal',
      textDecoration: style.underline ? 'underline' : 'none',
    });
  }

  private startSignatureFieldDrag(event: PointerEvent): void {
    const tile = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-signature-tile]');
    if (!tile || event.button !== 0 || !event.isPrimary) return;
    const { pointerId, clientX: startX, clientY: startY } = event;
    let preview: HTMLDivElement | null = null;
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    const finish = () => {
      preview?.remove();
      listeners.abort();
    };
    tile.setPointerCapture(pointerId);
    tile.addEventListener('pointermove', (move) => {
      if (move.pointerId !== pointerId) return;
      if (!preview && Math.hypot(move.clientX - startX, move.clientY - startY) < 5) return;
      if (!preview) {
        preview = document.createElement('div');
        preview.className = 'signature-field-preview';
        preview.textContent = 'Signature field';
        preview.setAttribute('aria-hidden', 'true');
        document.body.append(preview);
      }
      preview.style.left = `${move.clientX}px`;
      preview.style.top = `${move.clientY}px`;
    }, options);
    tile.addEventListener('pointerup', (up) => {
      if (up.pointerId !== pointerId) return;
      const dragged = !!preview;
      finish();
      if (!dragged) return;
      const suppressClick = (click: MouseEvent) => click.stopImmediatePropagation();
      tile.addEventListener('click', suppressClick, { once: true });
      setTimeout(() => tile.removeEventListener('click', suppressClick), 0);
      this.host.dropSignatureField(up.clientX, up.clientY);
    }, options);
    tile.addEventListener('lostpointercapture', finish, options);
    tile.addEventListener('pointercancel', finish, options);
  }

  private parentOf(v: PanelView): PanelView {
    return v === 'hf' || v === 'wm' ? 'edit' : 'home';
  }

  render(): void {
    const v = store.panel;
    const entry = ALL_TOOLS.find((t) => t.view === v);
    this.title.textContent = v === 'home' ? 'Toolbox' : TITLES[v] ?? entry?.label ?? '';
    this.back.hidden = v === 'home';
    const active = document.activeElement;
    const keepFocus = active instanceof HTMLInputElement && this.body.contains(active) ? active.id : '';
    this.body.innerHTML = this.view(v);
    if (v === 'home') this.filterTools();
    if (v === 'signatures') this.updateTypedSignature();
    if (keepFocus) (this.body.querySelector(`#${keepFocus}`) as HTMLInputElement | null)?.focus();
    if (v === 'organize') this.splitPreview();
  }

  /** Toolbox search: shows only the tools whose name, description or keywords match every word. */
  private filterTools(): void {
    const words = this.toolQuery.toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const li of this.body.querySelectorAll<HTMLElement>('.tool-list li[data-k]')) {
      const hit = words.every((w) => li.dataset.k!.includes(w));
      li.hidden = !hit;
      if (hit) shown++;
    }
    for (const g of this.body.querySelectorAll<HTMLElement>('.tool-group')) g.hidden = !!words.length && (g.classList.contains('later') || !g.querySelector('li[data-k]:not([hidden])'));
    const none = this.body.querySelector<HTMLElement>('#tool-none');
    if (none) none.hidden = !words.length || shown > 0;
  }

  private view(v: PanelView): string {
    const doc = store.doc;
    if (!doc && !NO_DOC_VIEWS.includes(v)) return `<div class="callout">${icon('open')}<p>Open a PDF to use this tool.</p></div>`;
    switch (v) {
      case 'home': {
        // Search words: the English names and their translation, so either works.
        const words = (...s: string[]) => esc(s.flatMap((x) => [x, t(x)]).join(' ').toLowerCase());
        const row = (e: ToolEntry) => {
          const off = !doc && !NO_DOC_VIEWS.includes(e.view);
          return `<li data-k="${words(e.label, e.desc, e.keys ?? '')}"><button type="button" class="tool-row${off ? ' needs-doc' : ''}" data-view="${e.view}"${off ? ' aria-disabled="true" title="Open a PDF to use this"' : ''}><span class="tool-ico">${icon(e.icon)}</span><span class="row-text"><span>${e.label}</span><small>${off ? 'Open a PDF to use this' : e.desc}</small></span></button></li>`;
        };
        const findRow = doc
          ? `<li data-k="${words('Find text in the PDF', 'In the tool bar at the bottom (Ctrl+F)', 'search find look for word')}"><button type="button" class="tool-row" data-act="find"><span class="tool-ico">${icon('search')}</span><span class="row-text"><span>Find text in the PDF</span><small>In the tool bar at the bottom (Ctrl+F)</small></span></button></li>`
          : '';
        return `<label class="tool-search">${icon('search')}<input type="search" id="pf-tool-search" placeholder="Search tools" aria-label="Search tools" value="${esc(this.toolQuery)}" autocomplete="off" spellcheck="false"/></label>
          <p class="muted small" id="tool-none" hidden>No tool matches. Try another word, for example “split”, “sign” or “password”.</p>
          ${GROUPS.map((g, i) => `<section class="tool-group"><h3 class="tool-group-title">${g.title}</h3><ul class="tool-list">${g.tools.map(row).join('')}${i === 0 ? findRow : ''}</ul></section>`).join('')}
          <section class="tool-group"><h3 class="tool-group-title">App</h3><ul class="tool-list">${row(PET_ENTRY)}${row(SETTINGS_ENTRY)}<li data-k="${words('Help and tour', 'How Nib-E works, privacy, study mode', 'help tour shortcuts keyboard')}">${actBtn('help', 'help', 'Help and tour', 'How Nib-E works, privacy, study mode')}</li></ul></section>
          <section class="tool-group later"><h3 class="tool-group-title">Planned</h3><ul class="tool-list">${LATER.map((t) => `<li><span class="tool-row" aria-disabled="true"><span class="tool-ico">${icon(t.icon)}</span><span class="row-text"><span>${t.label}</span></span><span class="tag">Later</span></span></li>`).join('')}</ul></section>`;
      }
      case 'edit':
        return (
          section(
            'Modify page',
            `<div class="icon-row">
              <button class="icon-btn" type="button" data-act="rotL" title="Rotate left">${icon('rotL')}</button>
              <button class="icon-btn" type="button" data-act="rotR" title="Rotate right">${icon('rotR')}</button>
              <button class="icon-btn" type="button" data-act="insert-blank" title="Insert a blank page">${icon('pageAdd')}</button>
              <button class="icon-btn danger" type="button" data-act="delete" title="Delete page">${icon('trash')}</button>
              <button class="icon-btn" type="button" data-act="extract" title="Save page as a new PDF">${icon('extract')}</button>
            </div>${actBtn('view:organize', 'organize', 'Page manager')}`,
          ) +
          section(
            'Change the PDF\'s text',
            toolBtn('retype', 'Edit existing text', 'Click a line, type the new text') +
              `<p class="muted small">Keeps the line's font, size, colour and alignment. Saving removes the old words for real and writes the new ones in the PDF's own font (one line at a time; long paragraphs don't re-flow). On screen the closest font is shown. If the PDF's font lacks a character you type, the closest font is saved instead.</p>`,
          ) +
          section(
            'Add content',
            toolBtn('text', 'Text', 'Click anywhere to type') +
              actBtn('image', 'image', 'Image', store.pendingImage ? 'Click on a page to place it' : 'PNG, JPEG, WebP…') +
              actBtn('view:hf', 'headerFooter', 'Header and footer', store.plan.hf ? 'On' : undefined) +
              actBtn('view:wm', 'watermark', 'Watermark', store.plan.wm ? 'On' : undefined) +
              toolBtn('link', 'Link', 'Drag a box, enter a web address'),
          ) +
          section('Other options', actBtn('view:combine', 'combine', 'File merger') + actBtn('view:redact', 'redact', 'PDF redaction') + actBtn('view:form', 'form', 'Form builder'))
        );
      case 'hf':
        return this.hfView(store.plan.hf);
      case 'wm':
        return this.wmView(store.plan.wm);
      case 'fill': {
        const n = fieldCount();
        const on = !!doc!.fieldsOn;
        const answered = store.pages.reduce((a, p) => a + p.items.filter((it) => (it.type === 'text' || it.type === 'mark') && it.field).length, 0);
        let status: string;
        if (n && on) status = `<div class="callout ok">${icon('wand')}<p><strong>${n} boxes</strong>${answered ? ` · ${answered} filled` : ''}. Click a box to type; text uses the label's font and size. <kbd>Tab</kbd> jumps to the next box.</p></div>`;
        else if (n) status = `<div class="callout">${icon('wand')}<p><strong>${n} fill-in place${n === 1 ? '' : 's'} found</strong>${doc!.detecting ? ' so far' : ''}. Turn them into boxes you can type in?</p></div><button class="btn btn-primary wide" type="button" data-act="fields-on">${icon('wand')}Make fillable</button>`;
        else if (doc!.detecting) status = `<div class="callout">${icon('search')}<p>Looking for form boxes…</p></div>`;
        else if (doc!.hasForm) status = '';
        else status = `<div class="callout">${icon('info')}<p>No form boxes found. Use Add text anywhere on the page.</p></div>`;
        return (
          (doc!.hasForm ? `<div class="callout">${icon('info')}<p>This PDF has real form fields. Use the hand tool and click a field to fill it.</p></div>` : '') +
          status +
          (n ? `<label class="switch"><input type="checkbox" id="pf-show" ${on ? 'checked' : ''}/><span>Show fill-in boxes</span></label>` : '') +
          section('Fill', toolBtn('text', 'Add text') + toolBtn('mark', 'Checkmark', 'Tick, cross or dot') + toolBtn('hand', 'Fill boxes', 'Click a box to type into it')) +
          section('Handwritten signature', toolBtn('sign', 'Add signature', 'Tap the page to place it') + actBtn('redraw', 'sign', 'Draw a new signature') + `<p class="muted small">A picture of your signature, like signing on paper. For a digital (certificate) signature, use Toolbox → Digital signatures.</p>`) +
          (answered ? `<button class="btn btn-quiet wide" type="button" data-act="clear-answers">Clear all answers</button>` : '')
        );
      }
      case 'form': {
        const n = fieldCount();
        const manual = store.pages.reduce((a, p) => a + p.items.filter((it) => it.type === 'field').length, 0);
        const rows: string[] = [];
        store.pages.forEach((p, i) => {
          const f = store.fieldsFor(p);
          if (!f.length) return;
          const counts = { text: f.filter((x) => x.kind === 'text').length, check: f.filter((x) => x.kind === 'check').length, radio: f.filter((x) => x.kind === 'radio').length };
          rows.push(`<li><button type="button" class="link-row" data-page="${i}">Page ${i + 1}</button><span>${[counts.text && `${counts.text} text`, counts.check && `${counts.check} checkbox`, counts.radio && `${counts.radio} round`].filter(Boolean).join(' · ')}</span></li>`);
        });
        return (
          `<label class="switch"><input type="checkbox" id="pf-fillable" ${store.prefs.fillable ? 'checked' : ''}/><span>Save as a fillable form</span></label>` +
          `<p class="muted small">When on, Save turns ${n + manual} box${n + manual === 1 ? '' : 'es'} into real form fields that anyone can fill in any PDF reader. Answers you typed become the field values. Round buttons on one row become one choice.</p>` +
          (rows.length ? section('Found boxes', `<ul class="mini-list">${rows.join('')}</ul>`) : '') +
          section('Add fields by hand', toolBtn('field', 'Draw a field', 'Text, checkbox or digital signature') + signatureFieldTile()) +
          (doc!.hasForm ? `<p class="muted small">This file already has form fields. They are kept as they are.</p>` : '')
        );
      }
      case 'comment':
        return (
          section('Comment', toolBtn('note', 'Sticky note') + toolBtn('markup', 'Highlight text', 'Highlight, underline, strikethrough') + toolBtn('text', 'Add text')) +
          section('Draw', toolBtn('pen') + toolBtn('highlighter', 'Highlighter pen') + toolBtn('shape', 'Shapes', 'Rectangle, ellipse, line, arrow') + toolBtn('eraser')) +
          `<p class="muted small">Notes, highlights and shapes are saved as standard PDF comments, so other readers can show, edit or delete them.</p>`
        );
      case 'stamp': {
        const cur = store.prefs.stamp;
        return (
          section(
            'Choose a stamp',
            `<div class="stamp-grid">${STAMPS.map((s) => `<button type="button" class="stamp-pick" data-stamp="${s.label}" data-color="${s.color}" style="--c:${s.color}" aria-pressed="${s.label === cur.label}">${s.label}</button>`).join('')}</div>`,
          ) +
          section(
            'Custom',
            `<div class="inline-form"><input class="text-input" id="pf-stamp-text" maxlength="24" placeholder="Your text" value="${STAMPS.some((s) => s.label === cur.label) ? '' : esc(cur.label)}"/><button class="btn" type="button" data-act="stamp-custom">Use</button></div>`,
          ) +
          `<label class="switch"><input type="checkbox" id="pf-stamp-date" ${store.prefs.stampDate ? 'checked' : ''}/><span>Add today's date</span></label>` +
          `<button class="btn btn-primary wide" type="button" data-tool="stamp">${icon('stamp')}Place stamp</button>` +
          `<p class="muted small">Click the page to place it. Use the select tool to move or resize it.</p>` +
          section('My stamps', this.myStampsHtml())
        );
      }
      case 'redact': {
        const n = pendingRedactions();
        return (
          `<div class="callout danger">${icon('redact')}<p>Redaction <strong>removes</strong> content from the file: text under a box is deleted and photo pixels are erased. It can't be undone after you apply it.</p></div>` +
          section(
            '1 · Mark',
            toolBtn('redact', 'Mark an area', 'Drag over text, images or anything else') +
              `<form class="inline-form" id="pf-find-form"><input class="text-input" id="pf-find" placeholder="Find text, e.g. a name or number" autocomplete="off"/><button class="btn" type="submit" data-act="find-mark">${icon('search')}Mark all</button></form>` +
              actBtn('mark-page', 'blank', 'Mark the current page', 'Blacks out the whole page') +
              (store.pages.length > 1
                ? `<label class="check-row"><input type="checkbox" id="pf-redact-all" ${store.redactAllPages ? 'checked' : ''}/><span><strong>Same area on all pages</strong><small>Each new mark is also placed on every other page, at the same spot (for headers, footers, logos). Off again for the next file.</small></span></label>`
                : ''),
          ) +
          section(
            '2 · Options',
            `<label class="check-row"><input type="checkbox" id="pf-sanitize" ${store.prefs.sanitize ? 'checked' : ''}/><span><strong>Remove hidden information</strong><small>Metadata, attachments, scripts, bookmarks. Form fields are flattened.</small></span></label>
             <label class="check-row"><input type="checkbox" id="pf-raster" ${store.prefs.rasterize ? 'checked' : ''}/><span><strong>Turn redacted pages into images</strong><small>Strongest: also removes vector drawings partly under a box. Text on those pages can't be selected afterwards.</small></span></label>
             ${store.prefs.rasterize ? `<p class="note-warn">${icon('info')}<span><strong>Please check:</strong> a tester got a damaged page picture with this option. Nib-E now checks every page picture and stops if one is damaged, but please open the saved file once to check it before you share it.</span></p>` : ''}`,
          ) +
          section(
            '3 · Apply',
            `<button class="btn btn-danger wide" type="button" data-act="redact-apply" ${n ? '' : 'disabled'}>Apply ${n || ''} redaction${n === 1 ? '' : 's'}</button>
             ${n ? `<button class="btn btn-quiet wide" type="button" data-act="redact-clear">Remove all marks</button>` : ''}
             <p class="muted small">Your ink, text and stamps are flattened into the pages at the same time. Afterwards Nib-E checks that no text is left under any box.</p>
             <p class="note-warn">${icon('info')}<span><strong>Beta:</strong> before you share a redacted file, open the saved copy and check that everything you marked is gone (also try selecting or searching the text).</span></p>`,
          ) +
          (this.lastResult ? `<div class="callout ok">${icon('check')}<p>${this.lastResult}</p></div>` : '')
        );
      }
      case 'organize':
        return (
          section(
            'Insert',
            `<div class="seg">${(['blank', 'lined', 'grid'] as Template[]).map((t) => `<button type="button" class="btn" data-act="insert-${t}">${icon(t === 'blank' ? 'blank' : t === 'lined' ? 'lines' : 'grid')}${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div>`,
          ) +
          section(
            store.selected.size ? `${store.selected.size} selected pages` : `Page ${store.current + 1}`,
            `<div class="icon-row">
              <button class="icon-btn" type="button" data-act="rotL" title="Rotate left">${icon('rotL')}</button>
              <button class="icon-btn" type="button" data-act="rotR" title="Rotate right">${icon('rotR')}</button>
              <button class="icon-btn" type="button" data-act="up" title="Move up">${icon('up')}</button>
              <button class="icon-btn" type="button" data-act="down" title="Move down">${icon('down')}</button>
              <button class="icon-btn" type="button" data-act="extract" title="Save as a new PDF">${icon('extract')}</button>
              <button class="icon-btn danger" type="button" data-act="delete" title="Delete">${icon('trash')}</button>
            </div>
            <button class="btn btn-quiet" type="button" data-act="select-all">Select all pages</button>`,
          ) +
          section(
            'Crop',
            toolBtn('crop', 'Crop pages', 'Drag over the part to keep') +
              `<div class="seg" role="radiogroup" aria-label="Crop which pages">${(
                [
                  ['page', 'This page'],
                  ['selected', 'Selected'],
                  ['all', 'All pages'],
                ] as const
              )
                .map(([v, l]) => `<button type="button" class="btn" data-act="crop-scope" data-val="${v}" aria-pressed="${store.cropScope === v}" ${v === 'selected' && !store.selected.size ? 'disabled' : ''}>${l}</button>`)
                .join('')}</div>` +
              (store.pages.some((p) => p.crop) ? `<button class="btn btn-quiet wide" type="button" data-act="uncrop">Show full pages again</button>` : '') +
              `<p class="muted small">Nothing is deleted: the rest of the page is hidden and not printed. Other pages get the same area at the same spot.</p>`,
          ) +
          section(
            'Split into files',
            `<div class="radio-list">
              <label class="check-row"><input type="radio" name="pf-split" value="every" checked/><span><strong>Every few pages</strong><small>Pages per file <input class="text-input num" type="number" id="pf-split-n" min="1" max="${Math.max(1, store.pages.length)}" value="${Math.max(1, Math.min(2, store.pages.length - 1))}" aria-label="Pages per file"/></small></span></label>
              <label class="check-row"><input type="radio" name="pf-split" value="at"/><span><strong>By page numbers</strong><small><input class="text-input" id="pf-split-at" placeholder="e.g. 3, 7  or  1-4, 5-9" aria-label="Split after pages, or page ranges"/></small></span></label>
            </div>
            <p class="muted small" id="pf-split-preview"></p>
            <button class="btn btn-primary wide" type="button" data-act="split">${icon('split')}Split and save</button>
            <p class="muted small">Each part becomes its own PDF, with your changes. The parts are saved together in one ZIP file. Note pages are not included.</p>`,
          ) +
          `<p class="muted small">Tip: drag thumbnails in the left panel to reorder. Ctrl-click or Shift-click selects several pages.</p>`
        );
      case 'combine':
        return (
          section('Add to the end', actBtn('merge', 'addfile', 'Add PDF files', 'Pages are appended in the order you pick them') + actBtn('add-images', 'image', 'Add images as pages', 'One A4 page per image')) +
          `<p class="muted small">${store.pages.length} pages from ${doc!.sources.size} file${doc!.sources.size === 1 ? '' : 's'}. Save writes one combined PDF.</p>`
        );
      case 'compress':
        return (
          section(
            'Quality',
            `<div class="radio-list">
              ${[
                ['high', 'High', '150 dpi photos · best for printing'],
                ['medium', 'Medium', '110 dpi · good on screen'],
                ['small', 'Smallest', '72 dpi · email and upload limits'],
              ]
                .map(([v, l, d], i) => `<label class="check-row"><input type="radio" name="pf-q" value="${v}" ${i === 1 ? 'checked' : ''}/><span><strong>${l}</strong><small>${d}</small></span></label>`)
                .join('')}
            </div>`,
          ) +
          `<button class="btn btn-primary wide" type="button" data-act="compress">${icon('compress')}Compress and save</button>` +
          `<p class="muted small">Large photos are scaled down and saved as JPEG. Text, drawings and transparent images are not changed. If the file can't get smaller, it is saved unchanged.</p>` +
          (this.lastResult ? `<div class="callout ok">${icon('check')}<p>${this.lastResult}</p></div>` : '')
        );
      case 'protect':
        return (
          `<form class="stack" id="pf-protect" autocomplete="off">
            <label class="field-label">Password to open<input class="text-input" type="password" id="pf-pw1" autocomplete="new-password"/></label>
            <label class="field-label">Repeat password<input class="text-input" type="password" id="pf-pw2" autocomplete="new-password"/></label>
            ${section(
              'Allow',
              `<label class="check-row"><input type="checkbox" id="pf-print" checked/><span>Printing</span></label>
               <label class="check-row"><input type="checkbox" id="pf-copy" checked/><span>Copying text and images</span></label>
               <label class="check-row"><input type="checkbox" id="pf-edit" checked/><span>Editing, comments and form filling</span></label>`,
            )}
            <button class="btn btn-primary wide" type="submit" data-act="protect">${icon('lock')}Save protected copy</button>
          </form>` +
          `<p class="muted small">Uses AES-256 encryption. There is no way to recover a forgotten password. Restrictions are honoured by most readers but are not a strong protection on their own.</p>`
        );
      case 'export':
        return (
          section(
            'Format',
            `<div class="seg"><label class="seg-opt"><input type="radio" name="pf-fmt" value="image/png" checked/><span>PNG</span></label><label class="seg-opt"><input type="radio" name="pf-fmt" value="image/jpeg"/><span>JPEG</span></label></div>`,
          ) +
          section(
            'Resolution',
            `<div class="seg">${[72, 150, 300].map((d) => `<label class="seg-opt"><input type="radio" name="pf-dpi" value="${d}" ${d === 150 ? 'checked' : ''}/><span>${d} dpi</span></label>`).join('')}</div>`,
          ) +
          section(
            'Pages',
            `<div class="seg"><label class="seg-opt"><input type="radio" name="pf-pages" value="all" checked/><span>All ${store.pages.length}</span></label><label class="seg-opt"><input type="radio" name="pf-pages" value="target"/><span>${store.selected.size ? `${store.selected.size} selected` : `Page ${store.current + 1}`}</span></label></div>`,
          ) +
          `<button class="btn btn-primary wide" type="button" data-act="export">${icon('exportImg')}Export</button><p class="muted small">Several pages are saved together as a ZIP file.</p>`
        );
      case 'create':
        return (
          section(
            'Page size',
            `<div class="seg"><label class="seg-opt"><input type="radio" name="pf-size" value="a4" checked/><span>A4, fitted</span></label><label class="seg-opt"><input type="radio" name="pf-size" value="fit"/><span>Same as image</span></label></div>`,
          ) +
          actBtn('create-new', 'createPdf', 'Choose images → new PDF', 'Opens as a new document') +
          (doc ? actBtn('add-images', 'addfile', 'Choose images → add to this PDF', 'Appended at the end') : '')
        );
      case 'study': {
        const doc = store.doc;
        const notes = store.notes.length;
        const keep = doc?.bookId ? doc.keep : store.prefs.studyKeep;
        const opt = (v: 'device' | 'file', title: string, text: string) =>
          `<label class="check-row"><input type="radio" name="pf-keep" value="${v}" ${keep === v ? 'checked' : ''}/><span class="keep-opt"><strong>${title}</strong><small>${text}</small></span></label>`;
        if (!doc)
          return (
            `<div class="callout">${icon('study')}<p>Open a PDF to study it beside a notebook. Books you studied before are listed on the start screen, with the page where you stopped.</p></div>` +
            section('How to keep your notes', opt('device', 'Keep notes separately (recommended)', 'Your book stays untouched. Marks and notes are saved on this device as you write.') + opt('file', 'Write notes into the book', 'Save puts your marks and note pages into the book file itself.'))
          );
        return (
          `<label class="switch"><input type="checkbox" id="pf-study" ${store.study ? 'checked' : ''}/><span>Study mode</span></label>` +
          `<p class="muted small">Shows the PDF on the left and a notebook on the right. Write with the pen on either side. Switch a note page between lined, grid and blank in the notebook bar.</p>` +
          section(
            'How to keep your notes',
            opt('device', 'Keep notes separately (recommended)', 'Your book stays untouched. Marks and notes are saved on this device as you write, and come back when you open the book again, at the page where you stopped. Use Save ▾ → PDF with my notes to share or print them.') +
              opt('file', 'Write notes into the book', 'Save puts your marks and note pages into the book file itself, so they travel with it to other devices and apps. Saving rewrites the whole file, which takes longer for very large books.') +
              (doc?.bookId ? `<p class="muted small">${doc.keep === 'device' ? 'This book: notes are kept on this device.' : 'This book: notes go into the file when you save.'}</p>` : ''),
          ) +
          section(
            'Notes',
            `<p class="muted small">${notes} note page${notes === 1 ? '' : 's'} in this book.</p>` +
              `<div class="btn-row">${notes ? `<button class="btn" type="button" data-act="save-notes">${icon('save')}Save notes only</button>` : ''}${doc?.bookId ? `<button class="btn" type="button" data-act="backup-notes">${icon('backup')}Back up (.nibe)</button>` : ''}</div>`,
          )
        );
      }
      case 'attachments': {
        const list = listAttachments();
        const rows = list
          .map(
            (a) =>
              `<li class="att-row"><span class="att-name" title="${esc(a.name)}">${icon(/\.pdf$/i.test(a.name) ? 'open' : 'attach')}<span>${esc(a.name)}</span><small>${fmtBytes(a.size)}</small></span><span class="att-acts">${/\.pdf$/i.test(a.name) ? `<button class="btn sm" type="button" data-att-open="${a.index}">Open</button>` : ''}<button class="btn sm btn-quiet" type="button" data-att-save="${a.index}">Save copy</button></span></li>`,
          )
          .join('');
        const portfolio = doc!.reports.some((r) => r.report.portfolio);
        return (
          (portfolio ? `<div class="callout">${icon('attach')}<p><strong>PDF Portfolio.</strong> The first page is only a cover. The real documents are the attached files below.</p></div>` : '') +
          (list.length
            ? `<ul class="att-list">${rows}</ul><p class="muted small">Nib-E never opens attachments by itself. Attached PDFs open in a new tab with the same safe mode. Save other files only if you trust the sender.</p>`
            : `<div class="callout">${icon('info')}<p>This PDF has no attached files.</p></div>`)
        );
      }
      case 'signatures':
        return this.signaturesView();
      case 'printcheck':
        return this.printView();
      case 'ocr':
        return this.ocrView();
      case 'pet':
        return petPanel();
      case 'settings':
        return this.settingsView();
      case 'check':
        return this.checkView();
      default:
        return '';
    }
  }

  private myStampsHtml(): string {
    const list = myStamps();
    const grid = list.length
      ? `<ul class="my-stamps">${list
          .map(
            (st) =>
              `<li><button type="button" class="my-stamp" data-use-stamp="${st.id}" title="Place “${esc(st.name)}”"><img src="${st.thumb}" alt=""/><span>${esc(st.name)}</span></button><span class="my-stamp-acts">${st.design ? `<button type="button" class="icon-btn sm" data-edit-stamp="${st.id}" title="Edit">${icon('edit')}</button>` : ''}<button type="button" class="icon-btn sm danger" data-del-stamp="${st.id}" title="Delete">${icon('trash')}</button></span></li>`,
          )
          .join('')}</ul>`
      : `<p class="muted small">Design your own stamp, or use a PNG picture such as a company seal or a scanned signature stamp.</p>`;
    return `${grid}<div class="btn-row"><button class="btn" type="button" data-act="stamp-design">${icon('edit')}Design a stamp</button><button class="btn" type="button" data-act="stamp-png">${icon('image')}Add PNG…</button></div><p class="muted small">Kept in this browser only.</p>`;
  }

  private settingsView(): string {
    const p = store.prefs;
    return (
      section(
        'Language',
        `<select class="text-input" id="pf-lang" aria-label="Language">${LANGUAGES.map((l) => `<option value="${l.id}" ${(p.lang ?? 'auto') === l.id ? 'selected' : ''}>${l.label}</option>`).join('')}</select>` +
          (currentLang() !== 'en' ? `<p class="muted small">Translations are new: some messages are still in English.</p>` : ''),
      ) +
      section(
        'Interface size',
        `<div class="seg">${UI_SIZES.map((v) => `<label class="seg-opt"><input type="radio" name="pf-ui" value="${v}" ${Math.abs(p.uiScale - v) < 0.01 ? 'checked' : ''}/><span>${Math.round(v * 100)}%</span></label>`).join('')}</div>
         <p class="muted small">Makes Nib-E's buttons and text bigger or smaller. Pages have their own zoom at the bottom.</p>`,
      ) +
      section(
        'Appearance',
        `<div class="seg">${(
          [
            ['system', 'Automatic'],
            ['light', 'Light'],
            ['dark', 'Dark'],
          ] as const
        )
          .map(([v, l]) => `<label class="seg-opt"><input type="radio" name="pf-theme" value="${v}" ${p.theme === v ? 'checked' : ''}/><span>${l}</span></label>`)
          .join('')}</div>
         <p class="muted small">Automatic follows your system's light or dark setting.</p>`,
      ) +
      section(
        'Pen feel',
        `<div class="seg">${(['precise', 'balanced', 'smooth'] as const).map((v) => `<label class="seg-opt"><input type="radio" name="pf-feel" value="${v}" ${p.penFeel === v ? 'checked' : ''}/><span>${FEEL_LABEL[v]}</span></label>`).join('')}</div>
         <p class="muted small">How much your writing is smoothed. <strong>Precise</strong> follows the pen tip (handwriting), <strong>Smooth</strong> evens out long lines and diagrams. Applies to new strokes.</p>`,
      ) +
      section(
        'Typing',
        `<label class="switch"><input type="checkbox" id="pf-wheel" ${p.wheelPick ? 'checked' : ''}/><span>Scroll over the font and size menus to change them</span></label>
         <p class="muted small">Point at the font or size menu above the page and turn the mouse wheel. No click needed.</p>`,
      ) +
      section(
        'Spelling',
        `<label class="switch"><input type="checkbox" id="pf-spell" ${p.spellcheck ? 'checked' : ''}/><span>Check spelling while typing</span></label>
         <label class="field-label sm">Language<select class="text-input" id="pf-spell-lang">${SPELL_LANGS.map(([v, l]) => `<option value="${v}" ${p.spellLang === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
         <p class="muted small">Uses your browser's own dictionary, on this device. Right-click a word underlined in red for suggestions. Some browsers only check languages enabled in their settings.</p>`,
      ) +
      section(
        'Saving',
        `<label class="switch"><input type="checkbox" id="pf-backup" ${p.keepBackup ? 'checked' : ''}/><span>Keep the earlier version when saving over a file</span></label>
         <p class="muted small">One earlier version per file, kept on this device. Get it back with Save ▾ → Restore earlier version.</p>`,
      ) +
      section(
        'Privacy',
        `<div class="net-row">${icon('network')}<span><strong>Network: none</strong><small>${isDesktop() ? 'The Nib-E app has no permission to use the internet. It cannot send or receive anything.' : 'Once loaded, this page is blocked from connecting anywhere (its security rules allow no network requests). Your files never leave this device.'}</small></span></div>
         <p class="muted small">${isDesktop() ? 'This app' : 'This browser'} keeps only your settings, a signature you chose to remember, your stamps, study notes, unsaved-work copies, earlier versions of saved files and, if you turned it on, Nibby's progress.</p>
         <button class="btn btn-quiet wide" type="button" data-act="forget">${icon('trash')}Forget everything saved ${isDesktop() ? 'in this app' : 'in this browser'}</button>`,
      ) +
      section('Help', actBtn('help', 'help', 'Open the tour')) +
      section(
        'Version',
        `<p class="muted small mono">Nib-E ${VERSION} · ${buildLabel(isDesktop())}</p>
         <p class="muted small">${updateNote(isDesktop())}</p>
         ${isDesktop() && EDITION !== 'store' ? `<button class="btn wide" type="button" data-act="latest">${icon('open')}Get the latest version</button><p class="muted small">Opens the website in your normal browser. Nib-E itself stays offline.</p>` : ''}`,
      )
    );
  }

  private hfView(hf: HeaderFooter | null): string {
    const v = hf ?? DEFAULT_HF;
    const row = (part: 'header' | 'footer') =>
      `<div class="tri">${['Left', 'Centre', 'Right'].map((l, i) => `<label class="field-label sm">${l}<input class="text-input" id="hf-${part}-${i}" value="${esc(v[part][i])}"/></label>`).join('')}</div>`;
    return (
      section('Header', row('header')) +
      section('Footer', row('footer')) +
      `<div class="tri"><label class="field-label sm">Size<input class="text-input" type="number" id="hf-size" min="5" max="24" value="${v.size}"/></label><label class="field-label sm">Margin<input class="text-input" type="number" id="hf-margin" min="6" max="72" value="${v.margin}"/></label><label class="field-label sm">Colour<input class="text-input color" type="color" id="hf-color" value="${v.color}"/></label></div>` +
      `<p class="muted small">Use <code>{page}</code>, <code>{pages}</code>, <code>{date}</code> and <code>{file}</code>. Applies to every document page (not notes).</p>` +
      `<div class="btn-row"><button class="btn btn-primary" type="button" data-act="hf-apply">${hf ? 'Update' : 'Add'}</button>${hf ? `<button class="btn btn-quiet" type="button" data-act="hf-remove">Remove</button>` : ''}</div>`
    );
  }

  private wmView(wm: Watermark | null): string {
    const v = wm ?? DEFAULT_WM;
    return (
      `<label class="field-label">Text<input class="text-input" id="wm-text" maxlength="40" value="${esc(v.text)}"/></label>` +
      `<div class="tri"><label class="field-label sm">Size<input class="text-input" type="number" id="wm-size" min="12" max="200" value="${v.size}"/></label><label class="field-label sm">Colour<input class="text-input color" type="color" id="wm-color" value="${v.color}"/></label><label class="field-label sm">Opacity<input type="range" id="wm-opacity" min="0.05" max="0.8" step="0.05" value="${v.opacity}"/></label></div>` +
      `<label class="switch"><input type="checkbox" id="wm-diag" ${v.diagonal ? 'checked' : ''}/><span>Diagonal</span></label>` +
      `<div class="btn-row"><button class="btn btn-primary" type="button" data-act="wm-apply">${wm ? 'Update' : 'Add'}</button>${wm ? `<button class="btn btn-quiet" type="button" data-act="wm-remove">Remove</button>` : ''}</div>`
    );
  }

  private signaturesView(): string {
    const doc = store.doc!;
    const src = doc.primary;
    if (this.sigs?.src !== src) {
      this.sigs = { src, list: null };
      documentSignatures(doc)
        .then((list) => {
          if (this.sigs?.src === src) this.sigs.list = list;
        })
        .catch((e: Error) => {
          if (this.sigs?.src === src) this.sigs = { src, list: [], error: e.message };
        })
        .finally(() => {
          if (store.panel === 'signatures') this.render();
        });
    }
    const badge: Record<SignatureReport['status'], [string, string, string]> = {
      valid: ['ok', 'check', 'Intact'],
      changed: ['warn', 'info', 'Changed after'],
      invalid: ['bad', 'shieldAlert', 'Not valid'],
      unknown: ['', 'info', 'Not checked'],
    };
    const when = (d: Date | null) => (d ? d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '');
    const list = this.sigs.list;
    let found: string;
    if (!list) found = `<div class="callout">${icon('search')}<p>Checking signatures…</p></div>`;
    else if (this.sigs.error) found = `<div class="callout warn">${icon('info')}<p>${esc(this.sigs.error)}</p></div>`;
    else if (!list.length) found = `<p class="muted small">This file has no digital signatures.</p>`;
    else
      found =
        `<ul class="sig-list">${list
          .map((r) => {
            const [cls, ic, label] = badge[r.status];
            const meta = [r.timestamp ? 'Timestamp' : '', when(r.time), r.reason ? `Reason: ${r.reason}` : ''].filter(Boolean).map(esc).join(' · ');
            return `<li class="sig-row sig-${r.status}"><div class="sig-head">${icon(ic)}<strong>${esc(r.timestamp && r.signer === 'Unknown signer' ? 'Timestamp' : r.signer)}</strong><span class="sig-badge ${cls}">${label}</span></div>${meta ? `<p class="small muted">${meta}</p>` : ''}<p>${esc(r.summary)}</p>${r.notes.length ? `<details><summary>Details</summary><ul>${r.notes.map((n) => `<li>${esc(n)}</li>`).join('')}${r.signerCert ? `<li>Certificate valid ${esc(r.signerCert.notBefore?.toISOString().slice(0, 10) ?? '?')} to ${esc(r.signerCert.notAfter?.toISOString().slice(0, 10) ?? '?')}${r.digest ? `, ${esc(r.digest)}` : ''}${r.subFilter ? `, ${esc(r.subFilter)}` : ''}.</li>` : ''}</ul></details>` : ''}</li>`;
          })
          .join('')}</ul>` + (doc.dirty || store.pages.some((p) => p.items.length) ? `<p class="muted small">This is the file as it was opened. Your unsaved changes are not part of it.</p>` : '');
    const has = !!list?.length;
    const pos = (v: string, l: string, on = false) => `<label class="seg-opt"><input type="radio" name="pf-sigpos" value="${v}" ${on ? 'checked' : ''}/><span>${l}</span></label>`;
    const windowsSigning = this.windowsSigning?.doc === store.doc?.id ? this.windowsSigning : null;
    const windowsControls = isDesktop() && /^Win/.test(navigator.platform)
      ? `<button class="btn wide" type="button" data-act="sig-windows-load">${icon('certificate')}Choose Windows signing certificate</button>` +
        (windowsSigning
          ? `<label class="field-label">Windows signing certificate<select class="text-input" id="pf-sigwindows">${windowsSigning.certificates.map((cert, index) => `<option value="${index}">${esc(cert.name)} (${esc(cert.id.slice(-8))})</option>`).join('')}</select></label>` +
            `<label class="field-label">Signature field<select class="text-input" id="pf-sigfield">${windowsSigning.fields.map((field, index) => `<option value="${index}"${field === store.signatureField ? ' selected' : ''}>${esc(field)}</option>`).join('')}<option value="">Create a signature field</option></select></label>` +
            `<button class="btn wide" type="button" data-act="sig-windows-sign">${icon('certificate')}Sign with Windows certificate and save copy</button>`
          : '')
      : '';
    const sign =
      `<form class="stack" id="pf-sign" autocomplete="off">` +
      signatureFieldTile() +
      `<button class="row-btn" type="button" data-act="sig-pick">${icon('certificate')}<span class="row-text"><span>${this.p12 ? esc(this.p12.name) : 'Choose certificate file'}</span><small>${this.p12 ? 'Click to choose another' : '.p12 or .pfx, with your private key'}</small></span></button>` +
      `<label class="field-label">Certificate password<input class="text-input" type="password" id="pf-sigpw" autocomplete="off"/></label>` +
      `<label class="field-label">Reason (optional)<input class="text-input" id="pf-sigreason" maxlength="120" placeholder="I approve this document"/></label>` +
      `<label class="field-label">Place (optional)<input class="text-input" id="pf-sigloc" maxlength="80"/></label>` +
      (store.signatureField ? `<p class="muted small">Signature field: ${esc(store.signatureField)}</p>` : '') +
      `<details class="stack"><summary>Signature appearance</summary>
        <div class="stack" data-typed-signature>
          <label class="field-label">Typed signature<input class="text-input" id="pf-sigtext" maxlength="80" value="${esc(this.typedSignature.text)}" /></label>
          <label class="field-label">Script style<select class="text-input" id="pf-sigfont">${SIGNATURE_FONTS.map(({ name }) =>
            `<option${name === this.typedSignature.style.font ? ' selected' : ''}>${name}</option>`).join('')}</select></label>
          <div class="signature-formatting" role="group" aria-label="Signature text formatting">
            ${(['bold', 'italic', 'underline'] as const).map((format) =>
              `<label><input type="checkbox" id="pf-sig-${format}"${this.typedSignature.style[format] ? ' checked' : ''} />${format[0].toUpperCase() + format.slice(1)}</label>`).join('')}
          </div>
          <output class="typed-signature-preview" aria-label="Typed signature preview" hidden></output>
        </div>
        <div class="btn-row"><button type="button" class="btn" data-act="sig-draw-graphic">Draw</button>
        <button type="button" class="btn" data-act="sig-import-graphic">Add PNG logo</button>
        <button type="button" class="btn" data-act="sig-clear-graphic">Clear graphic</button></div>
        <p id="pf-siggraphic" class="muted small">${esc(this.signingGraphic?.label ?? 'No graphic selected')}</p>
        ${store.signatureField ? '<button type="button" class="btn" data-act="sig-apply-graphic">Apply visual signature only</button>' : ''}
        <label><input type="checkbox" id="pf-sig-appearance-name" checked /> Certificate name</label>
        <label><input type="checkbox" id="pf-sig-appearance-date" checked /> Date</label>
        <label><input type="checkbox" id="pf-sig-appearance-reason" checked /> Reason</label>
        <label><input type="checkbox" id="pf-sig-appearance-location" checked /> Place</label>
      </details>` +
      section('Visible box', `<div class="seg wrap">${pos('br', 'Bottom right', true)}${pos('bl', 'Bottom left')}${pos('tr', 'Top right')}${pos('none', 'Invisible')}</div><p class="muted small">On page ${store.current + 1} (the page you are on).</p>`) +
      `<button class="btn btn-primary wide" type="submit" data-act="sig-sign">${icon('certificate')}Sign and save copy</button>` +
      windowsControls +
      `<p class="muted small"><strong>Beta:</strong> check the signed copy once in the app the other side uses (for example Adobe Reader) before you rely on it.</p>` +
      `</form>` +
      (has ? `<div class="callout warn">${icon('info')}<p>Signing saves a new copy. The signatures already in this file will not be valid in that copy.</p></div>` : '') +
      (this.signedCopy ? `<div class="callout ok">${icon('check')}<p>Saved “${esc(this.signedCopy.name)}”. Any change to that copy breaks the signature.</p></div><button class="btn wide" type="button" data-act="sig-open">${icon('open')}Open the signed copy</button>` : '') +
      `<p class="muted small">Your certificate file and password stay on this device and are forgotten when you close Nib-E. Certificates come from your employer, a certificate provider or some national ID cards. RSA certificates are supported.</p>`;
    return section('Signatures in this file', found) + section('Sign with a certificate', sign) + `<p class="muted small">Nib-E checks that a signature matches the file and the certificate inside it. It does not check trust lists or revocation, which need the internet. For legal checks, also use the tool your organisation requires.</p>`;
  }

  private ocrView(): string {
    if (this.ocrOk === null) {
      import('../pdf/ocr').then(({ ocrAvailable }) =>
        ocrAvailable().then((ok) => {
          this.ocrOk = ok;
          if (store.panel === 'ocr') this.render();
        }),
      );
      this.ocrOk = undefined;
    }
    if (this.ocrOk === false)
      return `<div class="callout">${icon('info')}<p>Text recognition needs its language files, which this copy of Nib-E does not include. Use the desktop app or the online version at krithickdesign.github.io/Nib-E.</p></div>`;
    const scans = scannedPages();
    const total = store.pages.length;
    const langs = (store.prefs.ocrLangs?.length ? store.prefs.ocrLangs : ['eng']) as string[];
    const lang = (id: string, label: string) => `<label class="check-row"><input type="checkbox" name="pf-ocrlang" value="${id}" ${langs.includes(id) ? 'checked' : ''}/><span>${label}</span></label>`;
    const which = (v: string, l: string, on: boolean) => `<label class="check-row"><input type="radio" name="pf-ocrpages" value="${v}" ${on ? 'checked' : ''}/><span>${l}</span></label>`;
    return (
      `<div class="callout">${icon('ocr')}<p>${scans.length ? `<strong>${scans.length} of ${total} page${total === 1 ? '' : 's'} ${scans.length === 1 ? 'looks' : 'look'} scanned</strong> (no text to search or copy).` : 'Every page already has text. You can still read pages again.'}</p></div>` +
      section('Language of the text', lang('eng', 'English') + lang('deu', 'German')) +
      section('Pages', which('scans', `Scanned pages (${scans.length})`, !!scans.length) + which('current', `This page (${store.current + 1})`, !scans.length) + which('all', `All pages (${total})`, false)) +
      `<button class="btn btn-primary wide" type="button" data-act="ocr-run">${icon('ocr')}Recognise text</button>` +
      (this.lastOcr?.doc === store.doc!.id ? `<div class="callout ok">${icon('check')}<p>${this.lastOcr.text}</p></div>` : '') +
      `<p class="muted small">Runs on this device; nothing is uploaded. The page looks the same: an invisible text layer is added so you can select, copy and search it (also for redaction). Your additions so far become part of the pages. Takes a few seconds per page.</p>`
    );
  }

  private printView(): string {
    const r = this.printReport?.doc === store.doc!.id ? this.printReport.report : null;
    const intro = `<p class="muted small">Checks the document as it will be saved, with your changes: what a print shop looks at first.</p>`;
    const run = `<button class="btn ${r ? '' : 'btn-primary '}wide" type="button" data-act="print-run">${icon('print')}${r ? 'Check again' : 'Run print check'}</button>`;
    if (!r) return intro + run;
    const lvl: Record<string, [string, string]> = { ok: ['ok', 'check'], note: ['', 'info'], warn: ['warn', 'shieldAlert'] };
    const warn = r.findings.filter((f) => f.level === 'warn').length;
    const head = warn
      ? `<div class="callout warn">${icon('info')}<p><strong>${warn} thing${warn === 1 ? '' : 's'} to fix before professional printing.</strong> Office and home printers are usually fine.</p></div>`
      : `<div class="callout ok">${icon('check')}<p><strong>Ready to print.</strong> Notes below are worth a look for a print shop.</p></div>`;
    const list = `<ul class="findings">${r.findings
      .map((f) => {
        const [cls, ic] = lvl[f.level];
        return `<li class="finding finding-${cls || 'note'}"><span class="finding-icon">${icon(ic)}</span><div><div class="finding-title">${esc(f.title)}</div><p>${esc(f.detail)}${f.pages?.length ? ` <span class="muted">Page${f.pages.length === 1 ? '' : 's'} ${f.pages.join(', ')}.</span>` : ''}</p></div></li>`;
      })
      .join('')}</ul>`;
    const partial = r.checkedPages < r.pages ? `<p class="muted small">Checked the first ${r.checkedPages} of ${r.pages} pages.</p>` : '';
    return head + list + partial + run + `<p class="muted small">A quick check, not a full PDF/X preflight. Ask your print shop for their exact requirements.</p>`;
  }

  private checkView(): string {
    const reports = store.doc?.reports ?? [];
    const blocked = reports.reduce((n, r) => n + r.report.findings.filter((f) => f.level === 'blocked').length, 0);
    const row = (f: Finding) =>
      `<li class="finding finding-${f.level}"><span class="finding-icon">${icon(f.level === 'blocked' ? 'shieldAlert' : 'info')}</span><div><div class="finding-title">${esc(f.title)}${f.count > 1 ? ` <span class="count">${f.count}</span>` : ''}</div><p>${esc(f.detail)}</p></div><span class="finding-state">${f.level === 'blocked' ? 'Blocked' : 'Info'}</span></li>`;
    const verdict = blocked
      ? `<div class="callout warn">${icon('shieldAlert')}<p><strong>${blocked} risky ${blocked === 1 ? 'item' : 'items'} blocked.</strong> The file tried to include active content. None of it ran.</p></div>`
      : `<div class="callout ok">${icon('shield')}<p><strong>No active content found.</strong> This file only contains pages, text and images${reports.some((r) => r.report.findings.some((f) => f.id === 'form')) ? ', plus a form' : ''}.</p></div>`;
    const files = reports
      .map(({ name, report }) => {
        const list = report.findings.length ? `<ul class="findings">${report.findings.map(row).join('')}</ul>` : '<p class="muted small">Nothing to report.</p>';
        const meta = [`${report.pageCount} page${report.pageCount === 1 ? '' : 's'}`, report.encrypted ? 'password protected' : '', report.pagesScanned < report.pageCount ? `links checked on the first ${report.pagesScanned} pages` : ''].filter(Boolean).join(' · ');
        return `<section class="file-report"><h3>${esc(name)}</h3><p class="file-meta">${esc(meta)}</p>${list}</section>`;
      })
      .join('');
    const promises = [
      ['shield', 'Scripts never run', 'The PDF engine in Nib-E has no JavaScript runtime.'],
      ['link', 'Links stay inert', 'Nothing opens a website, program or other file.'],
      ['lock', 'Files stay on this device', 'Opening and saving happen locally. Nothing is uploaded.'],
    ];
    return `${verdict}${files}<h3 class="panel-sub">Always on</h3><ul class="guarantees">${promises.map(([i, t, d]) => `<li>${icon(i)}<div><strong>${t}</strong><p>${d}</p></div></li>`).join('')}</ul><p class="muted small">The keyword scan can miss items hidden inside compressed parts of a file. Nib-E blocks these features either way.</p>`;
  }

  // ---------- events ----------

  private readHf(): HeaderFooter {
    const val = (id: string) => (this.body.querySelector(`#${id}`) as HTMLInputElement).value;
    const num = (id: string, d: number) => Number(val(id)) || d;
    return {
      header: [val('hf-header-0'), val('hf-header-1'), val('hf-header-2')],
      footer: [val('hf-footer-0'), val('hf-footer-1'), val('hf-footer-2')],
      size: Math.min(24, Math.max(5, num('hf-size', 9))),
      margin: Math.min(72, Math.max(6, num('hf-margin', 24))),
      color: val('hf-color'),
    };
  }

  private readWm(): Watermark {
    const val = (id: string) => (this.body.querySelector(`#${id}`) as HTMLInputElement).value;
    return {
      text: val('wm-text').trim() || 'CONFIDENTIAL',
      size: Math.min(200, Math.max(12, Number(val('wm-size')) || 64)),
      color: val('wm-color'),
      opacity: Number(val('wm-opacity')) || 0.18,
      diagonal: (this.body.querySelector('#wm-diag') as HTMLInputElement).checked,
    };
  }

  private radio(name: string): string {
    return (this.body.querySelector(`input[name="${name}"]:checked`) as HTMLInputElement | null)?.value ?? '';
  }

  private onChange(e: Event): void {
    const el = e.target as HTMLInputElement;
    if (el.id.startsWith('pet-') && petChange(el)) return;
    if (el.name === 'pf-split' || el.id === 'pf-split-n' || el.id === 'pf-split-at') {
      if (el.id === 'pf-split-at') (this.body.querySelector('input[name="pf-split"][value="at"]') as HTMLInputElement).checked = true;
      if (el.id === 'pf-split-n') (this.body.querySelector('input[name="pf-split"][value="every"]') as HTMLInputElement).checked = true;
      this.splitPreview();
      return;
    }
    switch (el.id) {
      case 'pf-show':
        store.setFieldsOn(el.checked);
        break;
      case 'pf-spell':
        store.setPrefs({ spellcheck: el.checked });
        break;
      case 'pf-wheel':
        store.setPrefs({ wheelPick: el.checked });
        break;
      case 'pf-lang':
        store.setPrefs({ lang: el.value as LangPref });
        setLanguage(el.value as LangPref);
        this.render();
        break;
      case 'pf-spell-lang':
        store.setPrefs({ spellLang: el.value });
        break;
      case 'pf-fillable':
        store.setPrefs({ fillable: el.checked });
        break;
      case 'pf-backup':
        store.setPrefs({ keepBackup: (el as HTMLInputElement).checked });
        break;
      case 'pf-sanitize':
        store.setPrefs({ sanitize: el.checked });
        break;
      case 'pf-raster':
        store.setPrefs({ rasterize: el.checked });
        break;
      case 'pf-redact-all':
        store.setRedactAll(el.checked);
        if (el.checked && store.tool !== 'redact') store.setTool('redact');
        break;
      case 'pf-stamp-date':
        store.setPrefs({ stampDate: el.checked });
        break;
      case 'pf-study':
        store.setStudy(el.checked);
        break;
    }
    if (el.name === 'pf-ui') store.setPrefs({ uiScale: Number(el.value) || 1.25 });
    if (el.name === 'pf-keep') {
      const v = el.value as 'device' | 'file';
      store.setPrefs({ studyKeep: v });
      if (store.doc) void setKeep(store.doc, v).then(() => toast(v === 'device' ? 'Notes are kept on this device. The book file stays as it was.' : 'Notes go into the book file when you save (Ctrl+S).', 'ok', 5000));
    }
    if (el.name === 'pf-theme') store.setPrefs({ theme: el.value as 'system' | 'light' | 'dark' });
    if (el.name === 'pf-feel') store.setPrefs({ penFeel: el.value as 'precise' | 'balanced' | 'smooth' });
  }

  private async onClick(e: MouseEvent): Promise<void> {
    const b = (e.target as HTMLElement).closest('button, [data-view]') as HTMLElement | null;
    if (!b || (b as HTMLButtonElement).disabled) return;
    if (b.dataset.pet) {
      await petClick(b);
      return;
    }
    if (b.dataset.view) {
      if (b.getAttribute('aria-disabled') === 'true') {
        toast('Open a PDF first, then choose this tool.');
        return;
      }
      store.setPanel(b.dataset.view as PanelView);
      return;
    }
    if (b.dataset.tool) {
      store.setTool(b.dataset.tool as Tool);
      return;
    }
    if (b.dataset.page) {
      this.host.scrollToPage(Number(b.dataset.page));
      return;
    }
    if (b.dataset.useStamp) {
      if (await useStamp(b.dataset.useStamp)) toast('Click on a page to place the stamp.');
      return;
    }
    if (b.dataset.editStamp) {
      const st = myStamps().find((x) => x.id === b.dataset.editStamp);
      if (st && (await openStampMaker(st))) this.render();
      return;
    }
    if (b.dataset.attOpen) {
      const i = Number(b.dataset.attOpen);
      const a = listAttachments().find((x) => x.index === i);
      if (!a) return;
      await this.host.busy('Opening…', () => openBytes(a.name, attachmentBytes(i)));
      return;
    }
    if (b.dataset.attSave) {
      const i = Number(b.dataset.attSave);
      const a = listAttachments().find((x) => x.index === i);
      if (!a) return;
      if (!/\.pdf$/i.test(a.name)) {
        const { ask } = await import('./dialog');
        const r = await ask({
          title: `Save “${esc(a.name)}”?`,
          body: '<p>Attached files can contain anything, including programs. Save it only if you trust where this PDF came from. Nib-E does not open it.</p>',
          actions: [
            { label: 'Cancel', value: false, kind: 'quiet' },
            { label: 'Save copy', value: true, kind: 'primary' },
          ],
        });
        if (!r?.value) return;
      }
      const r = await this.host.busy('Saving…', () => saveFile(a.name, attachmentBytes(i), /\.pdf$/i.test(a.name) ? 'application/pdf' : 'application/octet-stream'));
      if (r === 'saved') toast(`Saved “${a.name}”.`, 'ok');
      return;
    }
    if (b.dataset.delStamp) {
      deleteStamp(b.dataset.delStamp);
      this.render();
      return;
    }
    if (b.dataset.stamp) {
      store.setPrefs({ stamp: { label: b.dataset.stamp, color: b.dataset.color! } });
      store.setTool('stamp');
      return;
    }
    const act = b.dataset.act;
    if (!act) return;
    if (act.startsWith('view:')) {
      store.setPanel(act.slice(5) as PanelView);
      return;
    }
    if (b.getAttribute('type') === 'submit') e.preventDefault();
    const keys = store.targetKeys();
    switch (act) {
      case 'rotL':
        store.rotate(keys, -1);
        break;
      case 'crop-scope':
        store.setCropScope(b.dataset.val as 'page' | 'selected' | 'all');
        if (store.tool !== 'crop') store.setTool('crop');
        break;
      case 'uncrop':
        store.uncrop();
        toast('Full pages are shown again.', 'ok');
        break;
      case 'rotR':
        store.rotate(keys, 1);
        break;
      case 'up':
        store.shift(keys, -1);
        break;
      case 'down':
        store.shift(keys, 1);
        break;
      case 'delete':
        if (keys.length >= store.pages.length) toast('A PDF needs at least one page.', 'error');
        else {
          store.remove(keys);
          store.selected.clear();
          store.emit('selection');
          toast(`${keys.length === 1 ? 'Page' : `${keys.length} pages`} deleted. Undo brings ${keys.length === 1 ? 'it' : 'them'} back.`);
        }
        break;
      case 'extract':
        if (keys.length) await this.host.busy('Saving pages…', () => saveSelection(keys));
        break;
      case 'select-all':
        store.pages.forEach((p) => store.selected.add(p.key));
        store.emit('selection');
        this.render();
        break;
      case 'insert-blank':
      case 'insert-lined':
      case 'insert-grid': {
        const t = act.slice(7) as Template;
        const cur = store.pages[store.current];
        const size = cur ? shownSize(cur) : { w: 595.28, h: 841.89 };
        const key = uid('p');
        store.insertBlank(store.current, t, size.w, size.h, key);
        const i = store.pages.findIndex((p) => p.key === key);
        requestAnimationFrame(() => this.host.scrollToPage(i));
        break;
      }
      case 'image': {
        const [file] = await pick('image/*', false);
        if (!file) return;
        const img = await this.host.busy('Loading image…', () => loadImage(file));
        if (!img) return;
        store.pendingImage = img.id;
        store.pendingImageSize = 220;
        store.setTool('image');
        this.render();
        toast('Click on a page to place the image.');
        break;
      }
      case 'hf-apply':
        store.commit({ hf: this.readHf() }, 'decor');
        toast('Header and footer added to every page.', 'ok');
        break;
      case 'hf-remove':
        store.commit({ hf: null }, 'decor');
        break;
      case 'wm-apply':
        store.commit({ wm: this.readWm() }, 'decor');
        toast('Watermark added to every page.', 'ok');
        break;
      case 'wm-remove':
        store.commit({ wm: null }, 'decor');
        break;
      case 'redraw':
        if (await openSignaturePad()) store.setTool('sign');
        break;
      case 'clear-answers':
        store.updatePages((p) => ({ ...p, items: p.items.filter((it) => !((it.type === 'text' || it.type === 'mark') && it.field)) }));
        break;
      case 'stamp-custom': {
        const text = (this.body.querySelector('#pf-stamp-text') as HTMLInputElement).value.trim().toUpperCase();
        if (!text) return;
        store.setPrefs({ stamp: { label: text, color: '#2f3fd6' } });
        store.setTool('stamp');
        break;
      }
      case 'find-mark': {
        const q = (this.body.querySelector('#pf-find') as HTMLInputElement).value;
        if (!q.trim()) return;
        const n = markSearch(q);
        toast(n ? `Marked ${n} match${n === 1 ? '' : 'es'} for “${q.trim()}”.` : `No text matches “${q.trim()}”.`, n ? 'ok' : 'info');
        break;
      }
      case 'mark-page': {
        const p = store.pages[store.current];
        if (p) markWholePage(p.key);
        break;
      }
      case 'redact-apply':
        this.host.applyRedactions();
        break;
      case 'redact-clear':
        store.updatePages((p) => ({ ...p, items: p.items.filter((it) => it.type !== 'redact') }));
        break;
      case 'merge': {
        const files = await pick('application/pdf,.pdf', true);
        for (const f of files) {
          const n = await this.host.busy('Adding…', () => mergeFile(f));
          if (n) toast(`Added ${n} page${n === 1 ? '' : 's'} from ${f.name}.`, 'ok');
        }
        break;
      }
      case 'add-images':
      case 'create-new': {
        const files = await pick('image/*', true);
        if (!files.length) return;
        const size = (this.radio('pf-size') || 'a4') as 'a4' | 'fit';
        const bytes = await this.host.busy('Building pages…', () => imagesAsPdf(files, size));
        if (!bytes) return;
        if (act === 'create-new') {
          await this.host.busy('Opening…', () => openBytes(`${files.length === 1 ? files[0].name.replace(/\.[^.]+$/, '') : 'Images'}.pdf`, bytes));
          toast(`Created a PDF with ${files.length} page${files.length === 1 ? '' : 's'}.`, 'ok');
        } else {
          const n = await this.host.busy('Adding…', () => mergeBytes(`${files.length} images`, bytes));
          if (n) toast(`Added ${n} image page${n === 1 ? '' : 's'}.`, 'ok');
        }
        break;
      }
      case 'compress': {
        const q = this.radio('pf-q');
        const opts = q === 'high' ? { dpi: 150, quality: 0.82 } : q === 'small' ? { dpi: 72, quality: 0.6 } : { dpi: 110, quality: 0.7 };
        const r = await this.host.busy('Compressing…', () => compressAndSave(opts));
        if (!r) return;
        this.lastResult = r.images
          ? `${fmtBytes(r.before)} → ${fmtBytes(r.after)} (${Math.round((1 - r.after / r.before) * 100)}% smaller, ${r.images} image${r.images === 1 ? '' : 's'} scaled down).`
          : `Already compact (${fmtBytes(r.before)}). No large photos to shrink, so it was saved unchanged.`;
        this.render();
        break;
      }
      case 'ocr-run': {
        const langs = [...this.body.querySelectorAll<HTMLInputElement>('input[name="pf-ocrlang"]:checked')].map((i) => i.value);
        if (!langs.length) {
          toast('Choose at least one language.', 'error');
          return;
        }
        store.setPrefs({ ocrLangs: langs });
        const which = this.radio('pf-ocrpages');
        const pages = which === 'all' ? store.pages.map((_, i) => i) : which === 'current' ? [store.current] : scannedPages();
        if (!pages.length) {
          toast('No scanned pages found. Choose This page or All pages.', 'error');
          return;
        }
        const btn = this.body.querySelector('[data-act="ocr-run"]') as HTMLButtonElement;
        petSignal('ocr-start');
        const r = await this.host.busy('Recognising…', () =>
          ocrNow({
            langs,
            pages,
            force: which !== 'scans',
            onProgress: (done, total, status) => {
              btn.innerHTML = `${icon('ocr')}${status} ${Math.min(total, Math.floor(done) + 1)}/${total}`;
            },
          }),
        );
        petSignal('ocr-end');
        if (!r) {
          this.render();
          return;
        }
        this.lastOcr = {
          doc: store.doc!.id,
          text: r.pagesRead
          ? `Text found on ${r.pagesRead} page${r.pagesRead === 1 ? '' : 's'} (${r.words} words${r.confidence ? `, about ${Math.round(r.confidence)}% sure` : ''}). Save to keep it.${r.skippedText ? ` ${r.skippedText} page${r.skippedText === 1 ? '' : 's'} already had text.` : ''}`
          : 'No pages needed reading: they already have text.',
        };
        store.setPanel('ocr');
        this.render();
        if (r.pagesRead) toast('Text recognised. Select it with the Select tool (V) and press Ctrl+C, or highlight it.', 'ok', 6000);
        break;
      }
      case 'print-run': {
        const doc = store.doc;
        if (!doc) return;
        const { printCheck } = await import('../pdf/printcheck');
        const { exportPdf } = await import('../doc');
        const report = await this.host.busy('Checking…', async () => printCheck(await exportPdf({ includeNotes: false })));
        if (!report) return;
        this.printReport = { doc: doc.id, report };
        this.render();
        break;
      }
      case 'sig-pick': {
        const files = await pick('.p12,.pfx,application/x-pkcs12', false);
        if (!files.length) return;
        this.p12 = { name: files[0].name, bytes: new Uint8Array(await files[0].arrayBuffer()) };
        const keep = ['pf-sigreason', 'pf-sigloc'].map((id) => [id, (this.body.querySelector(`#${id}`) as HTMLInputElement | null)?.value ?? ''] as const);
        const pos = this.radio('pf-sigpos');
        this.render();
        for (const [id, v] of keep) (this.body.querySelector(`#${id}`) as HTMLInputElement | null)?.setAttribute('value', v);
        if (pos) (this.body.querySelector(`input[name="pf-sigpos"][value="${pos}"]`) as HTMLInputElement | null)?.click();
        (this.body.querySelector('#pf-sigpw') as HTMLInputElement | null)?.focus();
        break;
      }
      case 'sig-place-field':
        store.setPrefs({ fieldKind: 'signature' });
        store.setTool('field');
        break;
      case 'sig-apply-graphic': {
        const state = store.doc;
        const field = store.signatureField;
        if (!state || !field) return;
        const typed = this.typedSignature.text.trim();
        const graphic = typed ? await signatureGraphic(typed, this.typedSignature.style) : this.signingGraphic?.bytes;
        if (!graphic) {
          toast('Type, draw or choose a graphic first.', 'error');
          return;
        }
        await this.host.busy('Applying visual signature…', () => applySignatureGraphicToDocument(state, field, graphic));
        break;
      }
      case 'sig-draw-graphic':
      case 'sig-import-graphic':
      case 'sig-clear-graphic': {
        if (act === 'sig-draw-graphic') {
          const drawn = await openSignaturePad();
          if (!drawn) return;
          this.signingGraphic = { bytes: await signatureGraphic(drawn), label: 'Drawn signature' };
        } else if (act === 'sig-import-graphic') {
          const [file] = await pick('.png,image/png', false);
          if (!file) return;
          if (file.size > 5 * 1024 * 1024) {
            toast('Choose a PNG smaller than 5 MB.', 'error');
            return;
          }
          this.signingGraphic = { bytes: new Uint8Array(await file.arrayBuffer()), label: file.name };
        } else this.signingGraphic = null;
        this.body.querySelector<HTMLInputElement>('#pf-sigtext')!.value = '';
        this.updateTypedSignature();
        this.body.querySelector('#pf-siggraphic')!.textContent = this.signingGraphic?.label ?? 'No graphic selected';
        break;
      }
      case 'sig-windows-load': {
        const doc = store.doc;
        if (!doc) return;
        const { exportPdf } = await import('../doc');
        const { unsignedSignatureFields } = await import('../pdf/sign');
        const result = await this.host.busy('Finding Windows signing certificates…', async () => {
          const certificates = await invoke<{ id: string; name: string }[]>('signing_certificates');
          const fields = await unsignedSignatureFields(await exportPdf({ state: doc, fillable: true }));
          return { doc: doc.id, certificates, fields };
        });
        if (!result) return;
        if (!result.certificates.length) {
          toast('No eligible Windows signing certificates were found. Insert the smart card and try again.', 'error');
          return;
        }
        this.windowsSigning = result;
        this.render();
        break;
      }
      case 'sig-windows-sign':
      case 'sig-sign': {
        const certIndex = this.body.querySelector<HTMLSelectElement>('#pf-sigwindows')?.value;
        const fieldIndex = this.body.querySelector<HTMLSelectElement>('#pf-sigfield')?.value;
        const windows = this.windowsSigning;
        const certificate = act === 'sig-windows-sign' && windows && windows.doc === store.doc?.id && certIndex
          ? windows.certificates[Number(certIndex)]
          : undefined;
        const field = certificate && fieldIndex !== undefined
          ? (fieldIndex ? windows?.fields[Number(fieldIndex)] : undefined)
          : store.signatureField ?? undefined;
        if (act === 'sig-windows-sign' && !certificate) {
          toast('Choose a Windows signing certificate first.', 'error');
          return;
        }
        if (!certificate && !this.p12) {
          toast('Choose your certificate file first.', 'error');
          return;
        }
        const pwEl = this.body.querySelector('#pf-sigpw') as HTMLInputElement;
        const reason = (this.body.querySelector('#pf-sigreason') as HTMLInputElement).value.trim();
        const location = (this.body.querySelector('#pf-sigloc') as HTMLInputElement).value.trim();
        const cursive = this.typedSignature.text.trim();
        const textStyle: SignatureTextStyle = this.typedSignature.style;
        const showDetail = (key: string) => this.body.querySelector<HTMLInputElement>(`#pf-sig-appearance-${key}`)?.checked ?? true;
        const details = { name: showDetail('name'), date: showDetail('date'), reason: showDetail('reason'), location: showDetail('location') };
        const where = this.radio('pf-sigpos') || 'br';
        const page = store.pages[store.current];
        if (!page) return;
        const w = Math.min(220, page.w - 48);
        const h = 58;
        const rect = where === 'none' ? null : { x: where === 'bl' ? 36 : page.w - w - 36, y: where === 'tr' ? 36 : page.h - h - 36, w, h };
        const { inspectP12 } = await import('../pdf/sign');
        let who;
        try {
          who = certificate ? undefined : await this.host.busy('Reading certificate…', () => inspectP12(this.p12!.bytes, pwEl.value));
        } catch (err) {
          toast((err as Error).message, 'error');
          return;
        }
        if (!who && !certificate) return;
        const { ask } = await import('./dialog');
        const ok = await ask({
          title: 'Sign this document?',
          body: `<p>Signing as <strong>${esc(certificate?.name ?? who!.name)}</strong>${who ? `${who.selfSigned ? ' (self-signed certificate)' : `, issued by ${esc(who.issuer)}`}. Valid until ${esc(who.notAfter.toISOString().slice(0, 10))}.` : '. Windows may prompt for your card PIN.'}</p><p>Nib-E saves a signed copy. Your changes so far are included; notes pages are not.</p>`,
          actions: [
            { label: 'Cancel', value: false, kind: 'quiet' },
            { label: 'Sign and save', value: true, kind: 'primary' },
          ],
        });
        if (!ok?.value) return;
        try {
          const signer = certificate
            ? { certificate: { name: certificate.name, sign: async (content: Uint8Array) => new Uint8Array(
                await invoke<ArrayBuffer>('sign_with_certificate', content, { headers: { 'x-nib-certificate': certificate.id } }),
              ) } }
            : { p12: this.p12!.bytes, password: pwEl.value };
          const page = store.current;
          const graphic = cursive ? await signatureGraphic(cursive, textStyle) : this.signingGraphic?.bytes;
          const r = await this.host.busy('Signing…', () => signAndSave({ ...signer, field, reason, location, page, rect, graphic, details }));
          if (!r) return;
          if (r.status === 'saved') {
            petSignal('signed');
            this.signedCopy = { name: r.name, bytes: r.bytes, ref: r.ref, page, field };
            pwEl.value = '';
            toast(`Signed and saved “${r.name}”.`, 'ok');
            this.render();
            await this.openSignedCopy();
          }
        } catch (err) {
          toast((err as Error).message, 'error');
        }
        break;
      }
      case 'sig-open': {
        await this.openSignedCopy();
        break;
      }
      case 'protect': {
        const pw1 = (this.body.querySelector('#pf-pw1') as HTMLInputElement).value;
        const pw2 = (this.body.querySelector('#pf-pw2') as HTMLInputElement).value;
        if (pw1 !== pw2) {
          toast('The two passwords are different.', 'error');
          return;
        }
        const perms = {
          print: (this.body.querySelector('#pf-print') as HTMLInputElement).checked,
          copy: (this.body.querySelector('#pf-copy') as HTMLInputElement).checked,
          edit: (this.body.querySelector('#pf-edit') as HTMLInputElement).checked,
        };
        const r = await this.host.busy('Protecting…', () => protectAndSave(pw1, perms));
        if (r === 'saved') toast('Saved a password-protected copy.', 'ok');
        break;
      }
      case 'export': {
        const mime = this.radio('pf-fmt') as 'image/png' | 'image/jpeg';
        const dpi = Number(this.radio('pf-dpi')) || 150;
        const which = this.radio('pf-pages');
        const r = await this.host.busy('Rendering pages…', () => exportImages({ dpi, mime, keys: which === 'target' ? store.targetKeys() : undefined }));
        if (r === 'saved') toast('Images saved.', 'ok');
        break;
      }
      case 'fields-on':
        store.setFieldsOn(true);
        if (!['hand', 'select', 'text', 'mark'].includes(store.tool)) store.setTool('hand');
        break;
      case 'stamp-design': {
        const st = await openStampMaker();
        if (st) {
          this.render();
          if (await useStamp(st.id)) toast(`Saved “${st.name}”. Click on a page to place it.`, 'ok');
        }
        break;
      }
      case 'stamp-png': {
        const [file] = await pick('image/png,image/webp,image/jpeg,image/gif', false);
        if (!file) return;
        const st = await addPngStamp(file);
        if (st) {
          this.render();
          if (await useStamp(st.id)) toast(`Added “${st.name}”. Click on a page to place it.`, 'ok');
        }
        break;
      }
      case 'help':
        openHelp();
        break;
      case 'find':
        this.host.openFind();
        break;
      case 'split': {
        const groups = this.splitGroups();
        if (typeof groups === 'string') {
          toast(groups, 'error', 6000);
          return;
        }
        petSignal('split');
        const r = await this.host.busy('Splitting…', () => splitAndSave(groups));
        if (r === 'saved') toast(`Saved ${groups.length} files in one ZIP.`, 'ok');
        break;
      }
      case 'forget': {
        const { ask } = await import('./dialog');
        const r = await ask({
          title: isDesktop() ? 'Forget everything saved in this app?' : 'Forget everything saved in this browser?',
          body: '<p>Removes your settings, remembered signature, stamps, study notes kept on this device, unsaved-work copies, earlier versions of saved files and Nibby (your desk pet). Open files and files on disk are not affected.</p>',
          actions: [
            { label: 'Cancel', value: false, kind: 'quiet' },
            { label: 'Forget', value: true, kind: 'danger' },
          ],
        });
        if (!r?.value) return;
        try {
          for (const k of Object.keys(localStorage)) if (k.startsWith('nib.')) localStorage.removeItem(k);
        } catch {
          /* storage unavailable */
        }
        await idbClear().catch(() => undefined);
        for (const t of store.tabs) t.bookId = null;
        store.emit('library');
        toast('Saved data removed from this browser.', 'ok');
        this.render();
        break;
      }
      case 'save-notes':
        await this.host.busy('Saving notes…', () => saveNotes());
        break;
      case 'backup-notes':
        if (store.doc) {
          const r = await this.host.busy('Saving…', () => exportBackup(store.doc!));
          if (r === 'saved') toast('Notes backup saved. Restore it from the start screen on another device.', 'ok');
        }
        break;
      case 'latest':
        await invoke('open_website').catch(() => toast('Could not open the browser.', 'error'));
        break;
    }
  }

  /**
   * Split into files: page groups (0-based), or a message saying what is wrong.
   * "Every N pages", or page numbers: "3, 7" splits after pages 3 and 7;
   * "1-4, 5-9" makes exactly those files.
   */
  private splitGroups(): number[][] | string {
    const n = store.pages.length;
    if (n < 2) return 'This PDF has only one page.';
    const all = Array.from({ length: n }, (_, i) => i);
    if (this.radio('pf-split') !== 'at') {
      const k = Math.floor(Number((this.body.querySelector('#pf-split-n') as HTMLInputElement | null)?.value) || 0);
      if (k < 1) return 'Enter how many pages go into each file.';
      if (k >= n) return `With ${k} pages per file there is nothing to split (this PDF has ${n} pages).`;
      const out: number[][] = [];
      for (let i = 0; i < n; i += k) out.push(all.slice(i, i + k));
      return out;
    }
    const text = ((this.body.querySelector('#pf-split-at') as HTMLInputElement | null)?.value ?? '').trim();
    if (!text) return 'Enter page numbers, for example 3, 7 or 1-4, 5-9.';
    const parts = text.split(/[,;\s]+/).filter(Boolean);
    if (parts.some((p) => !/^\d+(-\d+)?$/.test(p))) return 'Use page numbers like 3, 7 or ranges like 1-4, 5-9.';
    if (parts.some((p) => p.includes('-'))) {
      const out: number[][] = [];
      for (const p of parts) {
        const [a, b = a] = p.split('-').map(Number);
        if (a < 1 || b > n || a > b) return `Ranges must be between 1 and ${n}, like 1-4.`;
        out.push(all.slice(a - 1, b));
      }
      return out;
    }
    const cuts = [...new Set(parts.map(Number))].filter((x) => x >= 1 && x < n).sort((a, b) => a - b);
    if (!cuts.length) return `Split after a page between 1 and ${n - 1}.`;
    const out: number[][] = [];
    let from = 0;
    for (const c of [...cuts, n]) {
      out.push(all.slice(from, c));
      from = c;
    }
    return out;
  }

  /** "3 files: 1–4, 5–8, 9" under the Split options. */
  private splitPreview(): void {
    const el = this.body.querySelector('#pf-split-preview');
    if (!el) return;
    const g = this.splitGroups();
    const span = (x: number[]) => (x.length === 1 ? `${x[0] + 1}` : `${x[0] + 1}–${x[x.length - 1] + 1}`);
    el.textContent = typeof g === 'string' ? g : `${g.length} files: ${g.slice(0, 8).map(span).join(', ')}${g.length > 8 ? ', …' : ''}`;
  }

  /** Called after a redaction run to show its report. */
  showResult(text: string): void {
    this.lastResult = text;
    this.render();
  }
}
