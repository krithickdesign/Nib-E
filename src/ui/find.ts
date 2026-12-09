// Find in the PDF (Ctrl+F): a search box in the tool bar at the bottom.
// Searches the PDF's own text on every page (scans need Text recognition
// first). Runs in small steps so long documents stay responsive.
import { pageChars } from '../doc';
import { findText, type Rect } from '../pdf/text';
import { store } from '../store';
import { icon } from './icons';

export interface FindHost {
  /** Draws the matches: per page key, every match (as line rects) and which one is current (-1: none). */
  show(hits: Map<string, { matches: Rect[][]; cur: number }>): void;
  /** Scrolls the match into view. */
  reveal(pageIndex: number, key: string, rect: Rect): void;
  /** PDF text selected with the Select tool (fills the box when Find opens). */
  selectedText(): string;
}

interface Hit {
  page: number;
  key: string;
  rects: Rect[];
}

/** Pages searched per step before the browser gets a moment to draw. */
const STEP = 12;

export class FindBar {
  private isOpen = false;
  private query = '';
  private hits: Hit[] = [];
  private cur = -1;
  private run = 0;
  private searching = false;
  private debounce = 0;
  private input!: HTMLInputElement;
  private count!: HTMLElement;

  constructor(
    private root: HTMLElement,
    private host: FindHost,
  ) {
    this.render();
    root.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      switch (b.dataset.find) {
        case 'open':
          this.open();
          break;
        case 'next':
          this.step(1);
          break;
        case 'prev':
          this.step(-1);
          break;
        case 'close':
          this.close();
          break;
      }
    });
    store.on((why) => {
      if (!this.isOpen) return;
      if (why === 'doc') {
        this.input.value = '';
        this.setQuery('');
      } else if (why === 'pages' && this.query) this.setQuery(this.query, true);
    });
  }

  get opened(): boolean {
    return this.isOpen;
  }

  private render(): void {
    this.root.innerHTML = this.isOpen
      ? `<label class="find-box" title="Find in the PDF (Ctrl+F)">${icon('search')}<input type="search" class="find-input" id="find-input" placeholder="Find" aria-label="Find in the PDF" spellcheck="false" autocomplete="off"/><span class="find-count" id="find-count" aria-live="polite"></span></label>
         <button class="icon-btn sm" type="button" data-find="prev" title="Previous (Shift+Enter)" aria-label="Previous match">${icon('prev')}</button>
         <button class="icon-btn sm" type="button" data-find="next" title="Next (Enter)" aria-label="Next match">${icon('next')}</button>
         <button class="icon-btn sm" type="button" data-find="close" title="Close (Esc)" aria-label="Close find">${icon('close')}</button>`
      : `<button class="tool" type="button" data-find="open" title="Find in the PDF (Ctrl+F)" aria-label="Find">${icon('search')}</button>`;
    this.root.classList.toggle('open', this.isOpen);
    if (!this.isOpen) return;
    this.input = this.root.querySelector('#find-input')!;
    this.count = this.root.querySelector('#find-count')!;
    this.input.value = this.query;
    this.input.addEventListener('input', () => {
      clearTimeout(this.debounce);
      this.debounce = window.setTimeout(() => this.setQuery(this.input.value), 180);
    });
    this.input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter' || e.key === 'F3') {
        e.preventDefault();
        clearTimeout(this.debounce);
        if (this.input.value !== this.query) this.setQuery(this.input.value);
        else this.step(e.shiftKey ? -1 : 1);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        this.close();
      }
    });
    this.showCount();
  }

  /** Opens the box (Ctrl+F) and selects its text. Selected PDF text becomes the search. */
  open(): void {
    if (!store.doc) return;
    const picked = this.host.selectedText().replace(/\s+/g, ' ').trim();
    if (!this.isOpen) {
      this.isOpen = true;
      this.render();
    }
    if (picked && picked.length <= 80) {
      this.input.value = picked;
      this.setQuery(picked);
    }
    this.input.focus();
    this.input.select();
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.run++;
    this.query = '';
    this.hits = [];
    this.cur = -1;
    this.host.show(new Map());
    this.render();
  }

  /** F3 / Shift+F3 outside the box. */
  step(dir: 1 | -1): void {
    if (!this.hits.length) return;
    this.cur = (this.cur + dir + this.hits.length) % this.hits.length;
    this.draw(true);
  }

  private setQuery(q: string, keepPlace = false): void {
    const query = q.replace(/\s+/g, ' ').trim();
    const was = keepPlace ? this.hits[this.cur] : undefined;
    this.query = query;
    this.hits = [];
    this.cur = -1;
    const run = ++this.run;
    if (!query) {
      this.searching = false;
      this.host.show(new Map());
      this.showCount();
      return;
    }
    this.searching = true;
    this.showCount();
    const pages = [...store.pages];
    const start = store.current;
    let i = 0;
    const next = () => {
      if (run !== this.run) return;
      const end = Math.min(pages.length, i + STEP);
      for (; i < end; i++) {
        const p = pages[i];
        for (const m of findText(pageChars(p), query)) if (m.length) this.hits.push({ page: i, key: p.key, rects: m });
      }
      // The first match at or after the page you are on becomes current.
      if (this.cur < 0) {
        const at = was ? this.hits.findIndex((h) => h.key === was.key && h.rects[0].y >= was.rects[0].y - 1) : this.hits.findIndex((h) => h.page >= start);
        if (at >= 0) {
          this.cur = at;
          this.draw(true);
        }
      }
      if (i < pages.length) {
        setTimeout(next, 0);
        return;
      }
      this.searching = false;
      if (this.cur < 0 && this.hits.length) this.cur = 0;
      this.draw(this.cur === 0 && !was);
    };
    next();
  }

  private draw(reveal: boolean): void {
    const map = new Map<string, { matches: Rect[][]; cur: number }>();
    this.hits.forEach((h, i) => {
      let e = map.get(h.key);
      if (!e) {
        e = { matches: [], cur: -1 };
        map.set(h.key, e);
      }
      if (i === this.cur) e.cur = e.matches.length;
      e.matches.push(h.rects);
    });
    this.host.show(map);
    this.showCount();
    const h = this.hits[this.cur];
    if (reveal && h) this.host.reveal(h.page, h.key, h.rects[0]);
  }

  private showCount(): void {
    if (!this.isOpen || !this.count) return;
    const n = this.hits.length;
    this.count.classList.toggle('none', !!this.query && !n && !this.searching);
    if (!this.query) this.count.textContent = '';
    else if (!n) this.count.textContent = this.searching ? '…' : '0';
    else this.count.textContent = `${this.cur + 1} / ${n}${this.searching ? '…' : ''}`;
    this.count.title = this.query && !n && !this.searching ? 'No matches. Scanned pages have no text until you use Toolbox → Text recognition.' : '';
  }
}
