// Help menu (top right): tour, shortcuts, what's new, feedback, privacy, about.
// Feedback is never sent by Nib-E: it opens the project's issue form in the
// browser (filled in), or copies the text to paste anywhere.
import { APP_NAME, buildLabel, EDITION, FORM_URL, PUBLISHER, REPO_URL, updateNote } from '../config';
import { invoke, isDesktop } from '../platform/env';
import { CONTRIBUTORS, creditLink, DEVELOPER } from '../credits';
import { VERSION } from '../version';
import { openHelp } from './help';
import { icon } from './icons';
import { toast } from './toast';
import { openRating } from './rateprompt';

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

type HelpAction = 'tour' | 'keys' | 'new' | 'feedback' | 'survey' | 'rate' | 'privacy' | 'about';

const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';

/** A small modal built from HTML; resolves when closed. */
export function modal(html: string, wire?: (dlg: HTMLDialogElement, close: () => void) => void): Promise<void> {
  const dlg = document.getElementById('modal') as HTMLDialogElement;
  dlg.innerHTML = `<div class="modal-form info-dialog">${html}<div class="dialog-actions"><span class="grow"></span><button class="btn btn-primary" type="button" data-x="close">Close</button></div></div>`;
  return new Promise((resolve) => {
    const close = () => {
      dlg.onclose = null;
      if (dlg.open) dlg.close();
      resolve();
    };
    dlg.querySelectorAll('[data-x="close"]').forEach((b) => b.addEventListener('click', close));
    dlg.onclose = close;
    wire?.(dlg, close);
    dlg.showModal();
  });
}

function shortcuts(): void {
  const row = (k: string, what: string) => `<tr><td>${k
    .split(' ')
    .map((x) => `<kbd>${esc(x)}</kbd>`)
    .join(' ')}</td><td>${what}</td></tr>`;
  void modal(`<h2>Keyboard shortcuts</h2>
    <table class="keys">
      ${row(`${mod} O`, 'Open a PDF')}
      ${row(`${mod} S`, 'Save')}
      ${row(`${mod} ⇧ S`, 'Save as')}
      ${row(`${mod} F`, 'Find text in the PDF')}
      ${row('Enter / ⇧ Enter', 'Next / previous match')}
      ${row(`${mod} P`, 'Print')}
      ${row(`${mod} Z`, 'Undo')}
      ${row(`${mod} ⇧ Z`, 'Redo')}
      ${row(`${mod} + / −`, 'Zoom in / out')}
      ${row(`${mod} 0`, 'Fit to width')}
      ${row('F F11', 'Full page')}
      ${row('Esc', 'Close menus, leave full page')}
      ${row('P', 'Pen')}
      ${row('M', 'Highlighter')}
      ${row('E', 'Eraser')}
      ${row('T', 'Text')}
      ${row('H', 'Hand (scroll, fill forms)')}
      ${row('V', 'Select')}
      ${row('S', 'Signature')}
      ${row('Del', 'Delete the selected mark')}
      ${row('?', 'Help tour')}
    </table>`);
}

const VERSION_KEY = 'nib.version.v1';

/**
 * After an update (Store, installer or a new website version): a small note,
 * once, with a button to What's new. Not on a first install (the tour plays then).
 */
export function noteUpdate(firstRun: boolean): void {
  let prev: string | null;
  try {
    prev = localStorage.getItem(VERSION_KEY);
    localStorage.setItem(VERSION_KEY, VERSION);
  } catch {
    return;
  }
  // No record yet: a first install, or someone updating from a version before this note existed.
  if (prev === VERSION || (!prev && firstRun)) return;
  const note = document.createElement('aside');
  note.className = 'update-note';
  note.setAttribute('role', 'status');
  note.innerHTML = `<span class="update-ico">${icon('wand')}</span><span class="update-text"><strong><span>${APP_NAME} was updated to</span> <span>${esc(VERSION)}</span></strong><small>New features are waiting.</small></span>
    <button class="btn btn-primary sm" type="button" data-u="new">What's new</button><button class="icon-btn sm" type="button" data-u="close" title="Close" aria-label="Close">${icon('close')}</button>`;
  const close = () => {
    note.classList.remove('in');
    setTimeout(() => note.remove(), 250);
  };
  note.addEventListener('click', (e) => {
    const a = ((e.target as HTMLElement).closest('[data-u]') as HTMLElement | null)?.dataset.u;
    if (a === 'new') whatsNew();
    if (a) close();
  });
  document.body.append(note);
  requestAnimationFrame(() => note.classList.add('in'));
  setTimeout(close, 20_000);
}

function whatsNew(): void {
  void modal(`<h2>What's new in ${APP_NAME} ${esc(VERSION)}</h2>
    <ul class="help-points compact">
      <li>${icon('wand')}<span><strong>After an update</strong> a small note points here, once.</span></li>
      <li>${icon('pet')}<span><strong>Nibby</strong> reads a book while the Open or Save as window is open. Also: an on/off switch and “About Nibby” in Toolbox → Nibby. Click Nibby for a boop; double-click for a quick menu with the shop, progress, mood and settings.</span></li>
      <li>${icon('info')}<span><strong>About</strong> now names the developer and the people who helped.</span></li>
      <li>${icon('search')}<span><strong>Find</strong> (Ctrl+F): search the PDF's text from the tool bar at the bottom. Enter jumps to the next match.</span></li>
      <li>${icon('tools')}<span><strong>Toolbox search</strong>: type what you want to do, for example “split” or “password”.</span></li>
      <li>${icon('split')}<span><strong>Split PDF</strong> (Page manager): every few pages, or by page numbers. The parts are saved in one ZIP file.</span></li>
      <li>${icon('pet')}<span><strong>Nibby</strong>, an optional desk pet, and a <strong>focus timer</strong> in the tool bar. Nibby earns ink drops while you work. Off until you say hello (Toolbox → Nibby).</span></li>
      <li>${icon('lock')}<span><strong>Protected PDFs</strong>: adding form fields or signing no longer fails. The saved copy is then unprotected, and Nib-E tells you.</span></li>
      <li>${icon('fullscreen')}<span>F11 for full page, Esc closes menus, a button to hide the tool bar, the interface at 125 % for new users. In the desktop app, one bar at the top with the window buttons, and the logo opens a PDF in a new tab.</span></li>
      <li>${icon('heart')}<span>Thanks to ${CONTRIBUTORS.map((c) => creditLink(c)).join(', ')} for the desktop fixes and ideas.</span></li>
      <li>${icon('edit')}<span>From 0.6: crop pages, redaction on all pages, select and copy text, edit existing text, digital signatures, text recognition, six languages.</span></li>
    </ul>`);
}

function about(): void {
  void modal(`<div class="about-head"><span class="brand-mark big">${icon('nib')}</span><div><h2>${APP_NAME}</h2><p class="muted mono">${esc(VERSION)} · ${buildLabel(isDesktop())}</p></div></div>
    <p>The all-in-one PDF editor from the Desk-E line, published by ${esc(PUBLISHER)}. Every feature is free, and your files never leave this device.</p>
    <div class="net-row">${icon('network')}<span><strong>Network: none</strong><small>${isDesktop() ? 'The app has no permission to use the internet.' : 'This page is blocked from connecting to other websites once loaded. Only Text recognition loads its own files from this site.'} ${updateNote(isDesktop())}</small></span></div>
    <div class="credits">
      <div class="credit-row credit-dev"><span>Developer</span><strong>${creditLink(DEVELOPER)}</strong></div>
      <div class="credit-row credit-help"><span>With support from</span><span>${CONTRIBUTORS.map((c) => creditLink(c)).join(', ')}</span></div>
    </div>
    <p class="muted small">Nib-E is an independent project, not affiliated with any other PDF software maker. PDF is an open standard (ISO 32000).</p>
    <p class="muted small">MIT licence. Built on PDFium (the PDF engine inside Chrome) via EmbedPDF, pdf-lib, perfect-freehand, fflate, node-forge (certificate signing) and Tesseract (text recognition). Fonts under the SIL Open Font License.${REPO_URL && !isDesktop() ? ` Source code: <a href="${esc(REPO_URL)}" target="_blank" rel="noopener noreferrer">${esc(REPO_URL.replace(/^https:\/\//, ''))}</a>` : ''}</p>`);
}

// ---------- feedback ----------

const KINDS = [
  { id: 'bug', icon: 'shieldAlert', title: 'Something broke', hint: 'An error, a wrong result, a crash', ask: 'What did you do, and what happened instead?', place: '1. Opened a form\n2. Typed into the name box\n3. The text appeared on the wrong line' },
  { id: 'confusing', icon: 'help', title: 'Something is confusing', hint: 'Hard to find, unclear words', ask: 'What were you trying to do, and where did you get stuck?', place: 'I wanted to … but I could not find …' },
  { id: 'idea', icon: 'wand', title: 'Idea or missing feature', hint: 'What would make Nib-E better for you', ask: 'What would you like Nib-E to do, and why?', place: 'When I study, I would like …' },
  { id: 'feedback', icon: 'comment', title: 'General opinion', hint: 'What you like, what you do not', ask: 'Tell us anything.', place: '' },
] as const;

function systemInfo(): string {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'other';
  const os = /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? (navigator.maxTouchPoints > 1 ? 'iPadOS' : 'macOS') : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Linux/.test(ua) ? 'Linux' : 'other';
  const screen = `${window.innerWidth}×${window.innerHeight}`;
  const touch = matchMedia('(pointer: coarse)').matches ? ', touch' : '';
  return `${APP_NAME} ${VERSION} (${buildLabel(isDesktop())}) · ${browser} on ${os} · window ${screen}${touch}`;
}

function feedback(): void {
  const dlg = document.getElementById('modal') as HTMLDialogElement;
  let kind: (typeof KINDS)[number] = KINDS[0];
  const canSend = !!FORM_URL;
  dlg.innerHTML = `
    <form class="modal-form feedback">
      <h2>Send feedback</h2>
      <div class="fb-step" data-step="1">
        <p class="dialog-sub">What is it about?</p>
        <div class="fb-kinds">${KINDS.map((k) => `<button type="button" class="fb-kind" data-kind="${k.id}">${icon(k.icon)}<span><strong>${k.title}</strong><small>${k.hint}</small></span></button>`).join('')}</div>
        ${canSend ? `<p class="muted small">Or <button type="button" class="link-btn inline" data-fb="survey">take the 5-minute survey</button> about how you use PDF tools.</p>` : ''}
      </div>
      <div class="fb-step" data-step="2" hidden>
        <label class="field-label" for="fb-text" id="fb-ask"></label>
        <textarea class="text-input fb-text" id="fb-text" rows="6"></textarea>
        <label class="check-row"><input type="checkbox" id="fb-sys" checked/><span><strong>Add technical details</strong><small id="fb-sys-text"></small></span></label>
        <p class="fb-privacy">${icon('lock')}<span>Nib-E sends nothing by itself. ${canSend ? 'The button copies your text and opens the feedback form in your browser: paste it into the last question (Ctrl+V). No account needed.' : ''} Or copy the text and send it any way you like. <strong>Never attach private documents</strong>: describe the problem or use a screenshot with personal details covered.</span></p>
        <div class="dialog-actions">
          <button class="btn btn-quiet" type="button" data-fb="back">Back</button>
          <span class="grow"></span>
          <button class="btn" type="button" data-fb="copy">${icon('copy')}Copy text</button>
          ${canSend ? `<button class="btn btn-primary" type="button" data-fb="send">${icon('open')}Copy and open the form</button>` : ''}
        </div>
      </div>
      <div class="dialog-actions fb-cancel"><span class="grow"></span><button class="btn btn-quiet" type="button" data-fb="cancel">Cancel</button></div>
    </form>`;
  const step = (n: 1 | 2) => {
    dlg.querySelectorAll<HTMLElement>('.fb-step').forEach((el) => (el.hidden = el.dataset.step !== String(n)));
    (dlg.querySelector('.fb-cancel') as HTMLElement).hidden = n === 2;
  };
  const text = dlg.querySelector('#fb-text') as HTMLTextAreaElement;
  (dlg.querySelector('#fb-sys-text') as HTMLElement).textContent = systemInfo();
  const compose = () => {
    const sys = (dlg.querySelector('#fb-sys') as HTMLInputElement).checked;
    const body = `**${kind.title}**\n\n${text.value.trim() || '(no description)'}${sys ? `\n\n---\n${systemInfo()}` : ''}`;
    const first = text.value.trim().split('\n')[0].slice(0, 70);
    const title = `${kind.title}: ${first || 'feedback'}`;
    return { title, body };
  };
  dlg.addEventListener('click', async (e) => {
    const t = e.target as HTMLElement;
    const k = (t.closest('[data-kind]') as HTMLElement | null)?.dataset.kind;
    if (k) {
      kind = KINDS.find((x) => x.id === k) ?? KINDS[0];
      (dlg.querySelector('#fb-ask') as HTMLElement).textContent = kind.ask;
      text.placeholder = kind.place;
      step(2);
      text.focus();
      return;
    }
    const a = (t.closest('[data-fb]') as HTMLElement | null)?.dataset.fb;
    if (!a) return;
    if (a === 'back') step(1);
    if (a === 'cancel') dlg.close();
    if (a === 'copy') {
      const { title, body } = compose();
      try {
        await navigator.clipboard.writeText(`${title}\n\n${body}`);
        toast('Copied. Paste it into an email or message.', 'ok');
      } catch {
        text.select();
        toast('Select the text and copy it (Ctrl+C).', 'info');
      }
    }
    if (a === 'survey') {
      openForm();
      return;
    }
    if (a === 'send') {
      const { title, body } = compose();
      let copied = true;
      try {
        await navigator.clipboard.writeText(`${title}\n\n${body}`);
      } catch {
        copied = false;
      }
      openForm();
      dlg.close();
      toast(copied ? 'Copied. In the form, paste your text into the last question (Ctrl+V). Thank you!' : 'Form opened. Copy your text from Nib-E and paste it into the last question.', 'ok', 8000);
    }
  });
  dlg.showModal();
  (dlg.querySelector('.fb-kind') as HTMLElement).focus();
}

/** Opens the feedback / survey form in the person's browser. */
function openForm(): void {
  if (isDesktop()) void invoke('open_form').catch(() => toast('Could not open the browser.', 'error'));
  else window.open(FORM_URL, '_blank', 'noopener');
}

export function openFeedback(): void {
  feedback();
}

// ---------- menu ----------

export class HelpMenu {
  private isOpen = false;

  get opened(): boolean {
    return this.isOpen;
  }

  constructor(
    private anchor: HTMLElement,
    private menu: HTMLElement,
  ) {
    menu.setAttribute('role', 'menu');
    menu.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('[data-help]') as HTMLElement | null;
      if (!b) return;
      this.close();
      this.run(b.dataset.help as HelpAction);
    });
    menu.addEventListener('keydown', (e) => {
      const items = [...menu.querySelectorAll<HTMLButtonElement>('[data-help]')];
      const i = items.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === 'Escape') {
        e.preventDefault();
        this.close();
        anchor.focus();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
      }
    });
    document.addEventListener('pointerdown', (e) => {
      if (this.isOpen && !menu.contains(e.target as Node) && !anchor.contains(e.target as Node)) this.close();
    });
    window.addEventListener('resize', () => this.close());
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  open(): void {
    const item = (a: HelpAction, ic: string, label: string, sub = '') =>
      `<button type="button" role="menuitem" class="menu-item" data-help="${a}">${icon(ic)}<span class="mi-text"><span class="mi-label">${label}</span>${sub ? `<small>${sub}</small>` : ''}</span></button>`;
    this.menu.innerHTML =
      item('tour', 'help', 'Help and tour', 'How Nib-E works, in 9 short slides') +
      item('keys', 'edit', 'Keyboard shortcuts') +
      item('new', 'wand', "What's new", VERSION) +
      `<div class="menu-sep" role="separator"></div>` +
      item('feedback', 'comment', 'Send feedback', 'Report a problem or share an idea') +
      (FORM_URL ? item('survey', 'check', 'Take the survey', 'How you use PDF tools · 5 minutes') : '') +
      (EDITION === 'store' && isDesktop() ? item('rate', 'star', 'Rate Nib-E', 'In the Microsoft Store · helps others find it') : '') +
      `<div class="menu-sep" role="separator"></div>` +
      item('privacy', 'lock', 'Privacy and safe mode') +
      item('about', 'info', `About ${APP_NAME}`);
    const ui = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1;
    const r = this.anchor.getBoundingClientRect();
    this.menu.hidden = false;
    this.menu.style.top = `${Math.round((r.bottom + 6) / ui)}px`;
    this.menu.style.right = `${Math.max(8, Math.round((window.innerWidth - r.right) / ui))}px`;
    this.isOpen = true;
    this.anchor.setAttribute('aria-expanded', 'true');
    (this.menu.querySelector('[data-help]') as HTMLElement | null)?.focus();
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.menu.hidden = true;
    this.anchor.setAttribute('aria-expanded', 'false');
  }

  private run(a: HelpAction): void {
    switch (a) {
      case 'tour':
        openHelp();
        break;
      case 'keys':
        shortcuts();
        break;
      case 'new':
        whatsNew();
        break;
      case 'feedback':
        feedback();
        break;
      case 'survey':
        openForm();
        break;
      case 'rate':
        openRating();
        break;
      case 'privacy':
        openHelp(1);
        break;
      case 'about':
        about();
        break;
    }
  }
}
