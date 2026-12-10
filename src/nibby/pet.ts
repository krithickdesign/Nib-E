// Nibby on the page area: draws the pet, works out its mood from activity
// inside Nib-E, and counts work time for drops.
//
// Privacy: only *that* something happened is noted (a key, a click, a scroll,
// a page turn), as a time in memory. Never which key, what text, or which file.
// Nothing at all is noted while Nibby is off.
import '@fontsource/fredoka/latin-500.css';
import '@fontsource/fredoka/latin-600.css';
import './nibby.css';
import { MEAL, MEAL_MS, SPECIES, mealSVG, petSVG, type PetLook } from './data';
import { onPetSignal, type PetSignal } from './signals';
import { ageMood, checkUnlocks, EARN_MS, earn, feed as payFeed, MOOD_FLOOR, MOOD_HOUR, moodKey, onPetChange, pet, quietSave, reload, rollDay, saved, setOn, SESSION_BONUS } from './state';
import { progressHtml, petClick, shopHtml, statsHtml } from './panel';
import { store } from '../store';
import { icon } from '../ui/icons';
import type { FocusTimer } from '../ui/timer';
import { toast } from '../ui/toast';

export type PetState = 'book' | 'active' | 'typing' | 'writing' | 'reading' | 'watch' | 'idle' | 'asleep' | 'waking' | 'focus' | 'break' | 'win' | 'worried' | 'eating' | 'redact' | 'ocr' | 'crop';

/** No input for this long: idle, then asleep. */
const IDLE = 120_000;
const SLEEP = 300_000;
/** A quick look at another app or tab still counts as work. */
const GRACE = 120_000;
/** Another window in front, Nib-E still visible: counts this long after the last input in Nib-E. */
const WATCH = 1_200_000;
/** States that are not work (no drops). */
const REST = new Set<PetState>(['idle', 'asleep', 'break']);
const DROP = '<svg viewBox="0 0 16 18" aria-hidden="true"><path d="M8 1c3 4 6 7 6 10a6 6 0 0 1-12 0c0-3 3-6 6-10z" fill="currentColor"/></svg>';
export const DROP_ICON = DROP;

export function look(extra: Partial<PetLook> = {}): PetLook {
  return { species: pet.species, acc: pet.acc, plat: pet.plat, ...extra };
}

/** Draws a pet into an <svg viewBox="0 0 120 140"> element. */
export function drawPet(el: Element, o: PetLook, state: PetState = 'active', mood = 'good'): void {
  el.innerHTML = petSVG(o);
  el.classList.add('pet');
  el.setAttribute('data-state', state);
  el.setAttribute('data-mood', mood);
  el.setAttribute('data-plat', o.plat || 'float');
}

/** Pet markup for panels and cards. */
export function petMarkup(o: PetLook, state: PetState = 'active', cls = ''): string {
  return `<svg class="pet ${cls}" viewBox="0 0 120 140" aria-hidden="true" data-state="${state}" data-mood="${moodKey()}" data-plat="${o.plat || 'float'}">${petSVG(o)}</svg>`;
}

export class Nibby {
  private box: HTMLDivElement;
  private svg: SVGSVGElement;
  private bubble: HTMLDivElement;
  private card: HTMLElement;
  private state: PetState = 'active';
  private transient: PetState | null = null;
  private transientUntil = 0;
  private meal: { id: string; start: number; stage: number } | null = null;
  private lastIn = Date.now();
  private lastType = 0;
  private lastDraw = 0;
  private lastScroll = 0;
  private lastWin = 0;
  private wasAsleep = false;
  private blurred = !document.hasFocus();
  private hiddenAt = document.hidden ? Date.now() : 0;
  private lastTick = Date.now();
  private lastSave = 0;
  private lastDay = 0;
  private pageSince = Date.now();
  private ocr = false;
  /** The system's Open or Save window is up. */
  private picking = false;
  private pickT = 0;
  private pickAt = 0;
  private int = 0;
  private openedAt = 0;
  private offerT = 0;
  private drag: { rz: boolean; x: number; y: number; right: number; bottom: number; size: number; moved: boolean } | null = null;
  private clickT = 0;
  /** The quick menu (double-click) and the card it opens. */
  private menu: HTMLDivElement;
  private pop: HTMLDivElement;
  private popKind: 'shop' | 'progress' | 'stats' | null = null;

  constructor(
    private host: HTMLElement,
    private timer: FocusTimer,
    private openPanel: () => void,
  ) {
    this.box = document.createElement('div');
    this.box.className = 'nibby';
    this.box.hidden = true;
    this.box.tabIndex = 0;
    this.box.setAttribute('role', 'img');
    this.box.innerHTML = '<div class="nibby-bubble" aria-live="polite"></div><svg viewBox="0 0 120 140" aria-hidden="true"></svg><span class="nibby-rz" aria-hidden="true"></span>';
    this.svg = this.box.querySelector('svg')!;
    this.bubble = this.box.querySelector('.nibby-bubble')!;
    this.card = document.createElement('aside');
    this.card.className = 'nibby-card';
    this.card.hidden = true;
    this.menu = document.createElement('div');
    this.menu.className = 'nibby-menu';
    this.menu.hidden = true;
    this.menu.setAttribute('role', 'menu');
    this.menu.setAttribute('aria-label', 'Nibby');
    this.pop = document.createElement('div');
    this.pop.className = 'nibby-pop';
    this.pop.hidden = true;
    this.pop.setAttribute('role', 'dialog');
    host.append(this.box, this.card, this.menu, this.pop);
    this.listen();
    this.wireMenus();
    onPetChange(() => {
      this.apply();
      if (this.popKind) this.renderPop();
    });
    onPetSignal((s) => this.signal(s));
    timer.onDone((mode) => this.timerDone(mode));
    this.apply();
  }

  // ---------- on / off, look, place ----------

  /** Shows or hides Nibby and starts or stops counting, after any change. */
  private apply(): void {
    const on = pet.on;
    this.box.hidden = !on;
    document.getElementById('app')?.classList.toggle('nibby-full', on && pet.showFull);
    this.box.setAttribute('aria-label', pet.name);
    this.box.title = `${pet.name} · double-click for Toolbox → Nibby`;
    if (on && !this.int) {
      ageMood();
      this.lastTick = Date.now();
      this.lastIn = Date.now();
      this.int = window.setInterval(() => this.tick(), 250);
      this.tick();
    } else if (!on && this.int) {
      clearInterval(this.int);
      this.int = 0;
      this.meal = null;
    }
    if (!on) this.closeMenus();
    if (on) {
      this.redraw();
      this.place();
    }
    this.renderOffer();
  }

  private redraw(): void {
    drawPet(this.svg, look(this.meal ? { meal: { id: this.meal.id, stage: this.meal.stage } } : {}), this.state, moodKey());
  }

  private ui(): number {
    return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1;
  }

  /** Size and spot (kept inside the page area). Default: bottom right, above the tool bar. */
  private place(): void {
    const ui = this.ui();
    const r = this.host.getBoundingClientRect();
    const w = r.width / ui;
    const h = r.height / ui;
    const size = pet.size;
    const tall = (size * 140) / 120;
    const pos = pet.pos ?? { right: 18, bottom: 86 };
    const right = Math.max(0, Math.min(pos.right, Math.max(0, w - size)));
    const bottom = Math.max(0, Math.min(pos.bottom, Math.max(0, h - tall)));
    Object.assign(this.box.style, { width: `${size}px`, right: `${right}px`, bottom: `${bottom}px` });
  }

  /** After the size slider moved. */
  refreshPlace(): void {
    this.place();
  }

  resetPlace(): void {
    pet.pos = null;
    pet.size = 84;
    saved();
  }

  // ---------- input (times only) ----------

  private listen(): void {
    const touch = () => {
      if (pet.on) this.lastIn = Date.now();
    };
    document.addEventListener('pointermove', (e) => {
      touch();
      if (!pet.on) return;
      // Drawing on a page with a pen-like tool.
      if (e.buttons && ['pen', 'highlighter', 'eraser', 'shape', 'markup'].includes(store.tool) && (e.target as HTMLElement).closest?.('.pages')) this.lastDraw = Date.now();
      this.follow(e);
    }, { passive: true });
    document.addEventListener('pointerdown', touch, { passive: true });
    // Captured first: some boxes (Find) keep their keys to themselves.
    document.addEventListener(
      'keydown',
      (e) => {
        touch();
        if (!pet.on) return;
        const t = e.target as HTMLElement;
        // Typing in a text box, form field or editor (password boxes are left out entirely).
        if (t.matches?.('textarea, [contenteditable="true"], input:not([type]), input[type="text"], input[type="search"], input[type="email"], input[type="number"]')) this.lastType = Date.now();
      },
      true,
    );
    document.addEventListener(
      'scroll',
      (e) => {
        if (!pet.on) return;
        if ((e.target as HTMLElement).classList?.contains('viewer')) {
          this.lastScroll = Date.now();
          touch();
        }
      },
      { capture: true, passive: true },
    );
    window.addEventListener('blur', () => (this.blurred = true));
    window.addEventListener('focus', () => {
      this.blurred = false;
      touch();
      // Back from a file window that gave no answer (the browser's own file window when cancelled).
      if (this.picking && Date.now() - this.pickAt > 800) setTimeout(() => (this.picking = false), 400);
    });
    document.addEventListener('visibilitychange', () => {
      this.hiddenAt = document.hidden ? Date.now() : 0;
      if (!document.hidden) touch();
      if (pet.on) this.tick();
    });
    window.addEventListener('pagehide', () => pet.on && quietSave());
    window.addEventListener('resize', () => pet.on && this.place());
    store.on((why) => {
      if (why === 'current' && pet.on && store.doc) this.pageTurn();
      if (why === 'items' && pet.on && store.tool === 'sign') this.milestone(() => (pet.signed = true));
      if (why === 'prefs' && pet.on) requestAnimationFrame(() => this.place());
      if (why === 'doc') {
        if (store.doc && !this.openedAt) this.openedAt = Date.now();
        this.renderOffer();
      }
      // Settings → Forget everything empties storage: Nibby starts over (off).
      if (why === 'library' && !localStorage.getItem('nib.pet.v1')) reload();
    });

    // Drag to move, the corner to resize, click to say hello, double-click for the panel.
    this.box.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.box.setPointerCapture(e.pointerId);
      const cs = getComputedStyle(this.box);
      this.drag = { rz: (e.target as HTMLElement).classList.contains('nibby-rz'), x: e.clientX, y: e.clientY, right: parseFloat(cs.right) || 0, bottom: parseFloat(cs.bottom) || 0, size: pet.size, moved: false };
      if (!this.menu.hidden && !this.clickT) this.closeMenus();
      this.box.classList.add('drag', 'sel');
    });
    this.box.addEventListener('pointermove', (e) => {
      const d = this.drag;
      if (!d) return;
      const ui = this.ui();
      const dx = (e.clientX - d.x) / ui;
      const dy = (e.clientY - d.y) / ui;
      if (Math.abs(dx) + Math.abs(dy) > 3 && !d.moved) {
        d.moved = true;
        this.closeMenus();
      }
      if (d.rz) {
        const size = Math.round(Math.max(56, Math.min(170, d.size + dx)));
        const grow = size - d.size;
        pet.size = size;
        pet.pos = { right: d.right - grow, bottom: d.bottom - (grow * 140) / 120 };
      } else pet.pos = { right: d.right - dx, bottom: d.bottom - dy };
      this.place();
    });
    const up = () => {
      const d = this.drag;
      if (!d) return;
      this.drag = null;
      this.box.classList.remove('drag');
      setTimeout(() => this.box.classList.remove('sel'), 1200);
      if (d.moved) saved();
      else if (!d.rz) {
        // One click: a boop. Two quick clicks: the quick menu (the boop waits to see which).
        if (this.clickT) {
          clearTimeout(this.clickT);
          this.clickT = 0;
          this.openMenu();
        } else
          this.clickT = window.setTimeout(() => {
            this.clickT = 0;
            this.boop();
          }, 260);
      }
    };
    this.box.addEventListener('pointerup', up);
    this.box.addEventListener('pointercancel', up);
    this.box.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.openMenu();
      }
    });
  }

  /** A click: Nibby squishes, closes its eyes happily and says boop. */
  boop(): void {
    this.svg.classList.remove('boop');
    void this.svg.getBoundingClientRect();
    this.svg.classList.add('boop');
    clearTimeout((this.boop as unknown as { t: number }).t);
    (this.boop as unknown as { t: number }).t = window.setTimeout(() => this.svg.classList.remove('boop'), 650);
    this.say(Math.random() < 0.8 ? 'Boop!' : ['Hi!', 'Hehe', 'Keep going!'][Math.floor(Math.random() * 3)]);
  }

  // ---------- quick menu (double-click) ----------

  private wireMenus(): void {
    this.menu.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('[data-nbm]') as HTMLElement | null;
      if (!b) return;
      const a = b.dataset.nbm as 'shop' | 'progress' | 'stats' | 'settings';
      this.menu.hidden = true;
      if (a === 'settings') {
        this.closeMenus();
        this.openPanel();
      } else this.openPop(a);
    });
    this.pop.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button') as HTMLElement | null;
      if (!b) return;
      if (b.dataset.nbp === 'close') this.closeMenus();
      else if (b.dataset.nbp === 'settings') {
        this.closeMenus();
        this.openPanel();
      } else if (b.dataset.pet) void petClick(b);
    });
    document.addEventListener('pointerdown', (e) => {
      if (this.menu.hidden && this.pop.hidden) return;
      const t = e.target as HTMLElement;
      if (!this.menu.contains(t) && !this.pop.contains(t) && !this.box.contains(t)) this.closeMenus();
    });
  }

  /** Where the pet is, in the page area's (interface) pixels. */
  private petRect(): { cx: number; cy: number; w: number; h: number; hw: number; hh: number } {
    const ui = this.ui();
    const host = this.host.getBoundingClientRect();
    const r = this.svg.getBoundingClientRect();
    return { cx: (r.left + r.width / 2 - host.left) / ui, cy: (r.top + r.height * 0.5 - host.top) / ui, w: r.width / ui, h: r.height / ui, hw: host.width / ui, hh: host.height / ui };
  }

  /** Four round buttons on an arc around the pet, on the side with more room. */
  openMenu(): void {
    if (!pet.on || this.box.hidden) return;
    this.pop.hidden = true;
    this.popKind = null;
    const p = this.petRect();
    const items: [string, string, string][] = [
      ['shop', 'shop', 'Shop'],
      ['progress', 'trophy', 'Progress'],
      ['stats', 'heart', 'Mood and drops'],
      ['settings', 'settings', 'Settings'],
    ];
    // Fan out toward the open part of the page area (a little upward, away from the tool bar).
    const toward = Math.atan2(p.hh * 0.35 - p.cy, p.hw / 2 - p.cx);
    const r = Math.max(p.w, p.h) * 0.5 + 44;
    const bottom = p.hh - 96;
    this.menu.innerHTML = items
      .map(([k, ic, label], i) => {
        const a = toward + ((i - 1.5) * 42 * Math.PI) / 180;
        const x = Math.max(28, Math.min(p.hw - 28, p.cx + r * Math.cos(a)));
        const y = Math.max(28, Math.min(bottom, p.cy + r * Math.sin(a)));
        return `<button type="button" role="menuitem" class="nibby-menu-btn" data-nbm="${k}" title="${label}" aria-label="${label}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;--fx:${(p.cx - x).toFixed(1)}px;--fy:${(p.cy - y).toFixed(1)}px;--d:${i * 30}ms">${icon(ic)}<span>${label}</span></button>`;
      })
      .join('');
    this.menu.hidden = false;
    (this.menu.querySelector('button') as HTMLElement | null)?.focus({ preventScroll: true });
    this.say('Hi!');
  }

  private openPop(kind: 'shop' | 'progress' | 'stats'): void {
    this.popKind = kind;
    this.renderPop();
    this.pop.hidden = false;
    // Beside the pet, on the side with more room; kept inside the page area.
    const p = this.petRect();
    const w = this.pop.offsetWidth;
    const h = this.pop.offsetHeight;
    const left = p.cx > p.hw / 2 ? p.cx - p.w / 2 - 12 - w : p.cx + p.w / 2 + 12;
    const top = p.cy + p.h / 2 - h;
    this.pop.style.left = `${Math.max(8, Math.min(p.hw - w - 8, left))}px`;
    this.pop.style.top = `${Math.max(8, Math.min(p.hh - h - 8, top))}px`;
  }

  private renderPop(): void {
    const kind = this.popKind;
    if (!kind) return;
    const title = kind === 'shop' ? 'Shop' : kind === 'progress' ? 'Progress' : 'Mood and drops';
    const body = kind === 'shop' ? shopHtml() : kind === 'progress' ? progressHtml() : statsHtml();
    const scroll = this.pop.querySelector('.nibby-pop-body')?.scrollTop ?? 0;
    this.pop.setAttribute('aria-label', title);
    this.pop.innerHTML = `<div class="nibby-pop-head"><strong>${title}</strong><button type="button" class="icon-btn sm" data-nbp="settings" title="Toolbox → Nibby" aria-label="Open Toolbox → Nibby">${icon('settings')}</button><button type="button" class="icon-btn sm" data-nbp="close" title="Close" aria-label="Close">${icon('close')}</button></div><div class="nibby-pop-body">${body}</div>`;
    const b = this.pop.querySelector('.nibby-pop-body');
    if (b) b.scrollTop = scroll;
  }

  /** Closes the quick menu and its card (Esc, click elsewhere). True when one was open. */
  closeMenus(): boolean {
    const was = !this.menu.hidden || !this.pop.hidden;
    this.menu.hidden = true;
    this.pop.hidden = true;
    this.popKind = null;
    return was;
  }

  /** Eyes follow the pointer while Nibby is awake. */
  private follow(e: PointerEvent): void {
    if (!['active', 'typing', 'writing', 'focus'].includes(this.state) || this.box.hidden) return;
    const r = this.svg.getBoundingClientRect();
    if (!r.width) return;
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height * 0.47);
    const d = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, d / 220);
    this.svg.style.setProperty('--px', `${((dx / d) * 2.8 * k).toFixed(2)}px`);
    this.svg.style.setProperty('--py', `${((dy / d) * 2.4 * k).toFixed(2)}px`);
  }

  /** A page that stayed in view for 2 seconds counts as read. */
  private pageTurn(): void {
    const now = Date.now();
    if (now - this.pageSince >= 2000) {
      pet.pages += 1;
      pet.stats.pages += 1;
      if (pet.pages % 10 === 0) this.unlocks();
    }
    this.pageSince = now;
  }

  // ---------- events from Nib-E ----------

  private signal(s: PetSignal): void {
    if (!pet.on) return;
    switch (s) {
      case 'saved':
        // A little party, at most once a minute.
        if (Date.now() - this.lastWin > 60_000) {
          this.lastWin = Date.now();
          this.flash('win', 2400);
        }
        break;
      case 'signed':
        this.flash('win', 2400);
        this.milestone(() => (pet.signed = true));
        break;
      case 'error':
        this.flash('worried', 1800);
        break;
      case 'ocr-start':
        this.ocr = true;
        break;
      case 'ocr-end':
        this.ocr = false;
        this.flash('win', 1800);
        break;
      case 'split':
        this.flash('crop', 2400);
        break;
      case 'picker-open':
        this.picking = true;
        this.pickAt = Date.now();
        // Safety: some file windows never say they closed.
        clearTimeout(this.pickT);
        this.pickT = window.setTimeout(() => (this.picking = false), 600_000);
        break;
      case 'picker-close':
        this.picking = false;
        clearTimeout(this.pickT);
        break;
    }
    this.tick();
  }

  private milestone(set: () => void): void {
    set();
    this.unlocks();
  }

  private unlocks(): void {
    const got = checkUnlocks();
    if (!got.length) return;
    saved(true);
    this.flash('win', 2400);
    toast(`${got.join(', ')} unlocked for ${pet.name}. See Toolbox → Nibby.`, 'ok', 6000);
  }

  private timerDone(mode: 'focus' | 'break'): void {
    if (!pet.on || !pet.timer || mode !== 'focus') return;
    pet.sessions += 1;
    const k = earn(SESSION_BONUS);
    if (k) this.gain(k);
    this.flash('win', 2400);
    this.unlocks();
    saved();
  }

  private flash(s: PetState, ms: number): void {
    this.transient = s;
    this.transientUntil = Date.now() + ms;
  }

  say(msg: string): void {
    this.bubble.textContent = msg;
    this.bubble.classList.add('show');
    clearTimeout((this.say as unknown as { t: number }).t);
    (this.say as unknown as { t: number }).t = window.setTimeout(() => this.bubble.classList.remove('show'), 1800);
  }

  private gain(n: number): void {
    const g = document.createElement('span');
    g.className = 'nibby-gain';
    g.textContent = `+${n}`;
    this.box.append(g);
    setTimeout(() => g.remove(), 1300);
  }

  // ---------- snacks ----------

  get eating(): number {
    return this.meal ? Math.max(0, Math.ceil((this.meal.start + MEAL_MS - Date.now()) / 1000)) : 0;
  }

  /** Pays for a snack; Nibby eats it for a minute. */
  feed(id: string): boolean {
    if (this.meal || !payFeed(id)) return false;
    this.meal = { id, start: Date.now(), stage: 0 };
    this.transient = null;
    this.state = 'eating';
    this.redraw();
    this.say(({ cookie: 'Cookie!', berries: 'Berries!', ink: 'My favourite!', tea: 'Ahh, tea' } as Record<string, string>)[id] ?? 'Yum!');
    saved();
    return true;
  }

  // ---------- the clock ----------

  private tick(): void {
    const now = Date.now();
    const dt = Math.max(0, now - this.lastTick);
    this.lastTick = now;
    if (!pet.on) return;
    const quiet = now - this.lastIn;
    const timerOn = this.timer.running && pet.timer;
    let base: PetState;
    if (this.picking && !document.hidden) base = 'book';
    else if (document.hidden) base = timerOn ? (this.timer.mode === 'focus' ? 'focus' : 'break') : now - this.hiddenAt < GRACE ? 'active' : 'asleep';
    else if (timerOn && this.timer.mode === 'focus') base = now - this.lastType < 1500 ? 'typing' : 'focus';
    else if (timerOn) base = 'break';
    else if (now - this.lastType < 1500) base = 'typing';
    else if (now - this.lastDraw < 1200) base = 'writing';
    else if (now - this.lastScroll < 4000) base = 'reading';
    else if (this.blurred) base = quiet < WATCH ? 'watch' : 'asleep';
    else if (quiet > SLEEP) base = 'asleep';
    else if (quiet < IDLE) base = 'active';
    else base = 'idle';
    // Tool cameos: sunglasses while redacting, scissors while cropping, a magnifier while recognising text.
    if (this.ocr) base = 'ocr';
    else if (!REST.has(base) && base !== 'typing' && base !== 'writing' && base !== 'watch' && base !== 'book') {
      if (store.tool === 'redact') base = 'redact';
      else if (store.tool === 'crop') base = 'crop';
    }
    if (base === 'asleep') this.wasAsleep = true;
    else if (this.wasAsleep) {
      this.wasAsleep = false;
      this.flash('waking', 1400);
      this.say('Oh! Welcome back');
    }
    // A meal lasts a minute; the food is drawn again after every bite.
    if (this.meal) {
      const n = MEAL[this.meal.id]?.n ?? 6;
      const el = now - this.meal.start;
      if (el >= MEAL_MS) {
        this.meal = null;
        this.say('All gone. Thank you!');
        this.redraw();
        saved();
      } else {
        const st = Math.floor(el / (MEAL_MS / n));
        if (st !== this.meal.stage) {
          this.meal.stage = st;
          const g = this.svg.querySelector('.p-meal');
          if (g) g.innerHTML = mealSVG(this.meal.id, st, SPECIES[pet.species] ?? SPECIES.nib);
        }
      }
    }
    const busy = this.transient && now < this.transientUntil;
    if (!busy) this.transient = null;
    // The book wins over a snack (the snack waits on the table).
    const s: PetState = busy ? this.transient! : this.meal && base !== 'book' ? 'eating' : base;
    // Work time: only with a file open, and never while idle, asleep or on a break.
    // Hidden windows tick about once a minute; longer gaps (laptop asleep) are not paid.
    const step = Math.min(dt, document.hidden ? 65_000 : 5_000);
    if (store.doc && !REST.has(base)) {
      pet.stats.focus += step;
      pet.carry += step;
      while (pet.carry >= EARN_MS) {
        pet.carry -= EARN_MS;
        const k = earn(1);
        if (k) this.gain(k);
        saved();
      }
    }
    pet.mood = Math.max(MOOD_FLOOR, pet.mood - Math.min(dt, 65_000) / MOOD_HOUR);
    pet.seen = now;
    if (now - this.lastDay > 10_000) {
      this.lastDay = now;
      if (rollDay(now)) {
        this.unlocks();
        saved();
        this.daily();
      }
    }
    if (s !== this.state || this.svg.getAttribute('data-mood') !== moodKey()) {
      const needMeal = s === 'eating' && !this.svg.querySelector('.p-meal');
      this.state = s;
      if (needMeal) this.redraw();
      this.svg.setAttribute('data-state', s);
      this.svg.setAttribute('data-mood', moodKey());
    }
    if (now - this.lastSave > 20_000) {
      this.lastSave = now;
      quietSave();
    }
  }

  // ---------- cards ----------

  /** "Meet Nibby": offered once, some time after the first file is open (never during automated tests). */
  private renderOffer(): void {
    clearTimeout(this.offerT);
    const can = !pet.asked && !pet.on && !!store.doc && !navigator.webdriver;
    if (!can) {
      if (this.card.dataset.kind === 'offer') this.hideCard();
      return;
    }
    const wait = Math.max(0, (this.openedAt || Date.now()) + 45_000 - Date.now());
    this.offerT = window.setTimeout(() => {
      if (pet.asked || pet.on || !store.doc || store.fullpage || document.querySelector('dialog[open]')) return;
      this.showCard(
        'offer',
        `${petMarkup(look({ species: 'nib', acc: {}, plat: 'float' }), 'win')}<div><strong>Meet Nibby</strong><p>A tiny desk pet that keeps you company while you work, and a focus timer that feeds it. It only notices that you are busy, never what you type or read.</p><div class="btn-row"><button class="btn btn-quiet sm" type="button" data-nb="no">No thanks</button><button class="btn btn-primary sm" type="button" data-nb="yes">Say hello</button></div></div>`,
      );
    }, wait);
  }

  /** Yesterday in one look (optional, off by default). */
  private daily(): void {
    const y = pet.yesterday;
    if (!pet.dailyCard || !y || (!y.focus && !y.pages)) return;
    const min = Math.round(y.focus / 60_000);
    this.showCard(
      'daily',
      `${petMarkup(look(), 'win')}<div><strong>Yesterday with ${pet.name.replace(/[<>&"]/g, '')}</strong><div class="stats"><span><b>${min}</b>min focused</span><span><b>${y.pages}</b>pages</span><span><b>${y.drops}</b>drops</span></div><div class="btn-row"><button class="btn btn-primary sm" type="button" data-nb="ok">Nice</button></div></div>`,
    );
  }

  private showCard(kind: string, html: string): void {
    this.card.dataset.kind = kind;
    this.card.innerHTML = html;
    this.card.hidden = false;
    this.card.onclick = (e) => {
      const a = ((e.target as HTMLElement).closest('[data-nb]') as HTMLElement | null)?.dataset.nb;
      if (!a) return;
      if (a === 'yes') {
        setOn(true);
        toast('Nibby says hello. You got 20 drops to start. Everything else is in Toolbox → Nibby.', 'ok', 7000);
      } else if (a === 'no') {
        pet.asked = true;
        saved(true);
        toast('No problem. You can meet Nibby any time in Toolbox → Nibby.', 'info', 5000);
      }
      this.hideCard();
    };
  }

  private hideCard(): void {
    this.card.hidden = true;
    this.card.dataset.kind = '';
    this.card.innerHTML = '';
  }
}

let instance: Nibby | null = null;

export function startNibby(host: HTMLElement, timer: FocusTimer, openPanel: () => void): Nibby {
  instance = new Nibby(host, timer, openPanel);
  return instance;
}

export function nibby(): Nibby | null {
  return instance;
}
