// Focus timer in the tool bar: 25 minutes of focus and a 5 minute break (or
// 50 / 10). Works on its own; Nibby takes part when it is on.
import { icon } from './icons';
import { toast } from './toast';

export type TimerMode = 'focus' | 'break';

export interface TimerExtras {
  /** Extra rows in the pop-up (Nibby's "joins in" switch). */
  html(): string;
  change(el: HTMLInputElement): void;
}

const RING = 2 * Math.PI * 52;
const fmt = (s: number) => {
  const t = Math.max(0, Math.ceil(s));
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};

export class FocusTimer {
  pre: [number, number] = [25, 5];
  mode: TimerMode = 'focus';
  /** Seconds left in this part. */
  left = 25 * 60;
  running = false;
  extras: TimerExtras | null = null;
  private last = 0;
  private int = 0;
  private pop: HTMLDivElement;
  private done = new Set<(mode: TimerMode) => void>();
  private ticks = new Set<() => void>();

  constructor(
    private slot: HTMLElement,
    host: HTMLElement,
  ) {
    this.pop = document.createElement('div');
    this.pop.className = 'timer-pop';
    this.pop.hidden = true;
    this.pop.setAttribute('role', 'dialog');
    this.pop.setAttribute('aria-label', 'Focus timer');
    host.append(this.pop);
    slot.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('.timer-btn')) this.toggle(this.pop.hidden);
    });
    this.pop.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      if (b.dataset.pre) {
        const [f, r] = b.dataset.pre.split(',').map(Number);
        this.pre = [f, r];
        if (!this.running) this.reset();
        this.render();
      } else if (b.dataset.t === 'start') this.setRunning(!this.running);
      else if (b.dataset.t === 'reset') this.reset();
    });
    this.pop.addEventListener('change', (e) => this.extras?.change(e.target as HTMLInputElement));
    document.addEventListener('pointerdown', (e) => {
      if (this.pop.hidden) return;
      const t = e.target as HTMLElement;
      if (!this.pop.contains(t) && !slot.contains(t)) this.toggle(false);
    });
    this.render();
  }

  get total(): number {
    return (this.mode === 'focus' ? this.pre[0] : this.pre[1]) * 60;
  }

  /** Called when a focus part (or a break) ends. */
  onDone(fn: (mode: TimerMode) => void): void {
    this.done.add(fn);
  }

  /** Called every second while it runs. */
  onTick(fn: () => void): void {
    this.ticks.add(fn);
  }

  /** Closes the pop-up. True when it was open. */
  close(): boolean {
    if (this.pop.hidden) return false;
    this.toggle(false);
    return true;
  }

  toggle(open: boolean): void {
    this.pop.hidden = !open;
    this.slot.querySelector('.timer-btn')?.setAttribute('aria-expanded', String(open));
    if (!open) return;
    this.render();
    // The floating layer is drawn at the interface size: place it in that scale.
    const ui = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1;
    const btn = this.slot.getBoundingClientRect();
    const host = this.pop.parentElement!.getBoundingClientRect();
    const w = this.pop.offsetWidth * ui;
    const left = Math.max(8, Math.min(host.width - w - 8, btn.left + btn.width / 2 - host.left - w / 2));
    this.pop.style.left = `${left / ui}px`;
    this.pop.style.bottom = `${(host.bottom - btn.top + 10) / ui}px`;
  }

  setRunning(on: boolean): void {
    if (on === this.running) return;
    this.running = on;
    clearInterval(this.int);
    if (on) {
      this.last = Date.now();
      this.int = window.setInterval(() => this.step(), 1000);
    }
    this.render();
    for (const fn of this.ticks) fn();
  }

  reset(): void {
    this.setRunning(false);
    this.mode = 'focus';
    this.left = this.pre[0] * 60;
    this.render();
    for (const fn of this.ticks) fn();
  }

  private step(): void {
    const now = Date.now();
    // The clock, not the number of ticks: hidden windows tick less often.
    this.left -= (now - this.last) / 1000;
    this.last = now;
    if (this.left <= 0) {
      const ended = this.mode;
      if (ended === 'focus') {
        this.mode = 'break';
        this.left = this.pre[1] * 60;
        toast('Focus session done: time for a break.', 'ok', 6000);
      } else {
        this.mode = 'focus';
        this.left = this.pre[0] * 60;
        this.setRunning(false);
        toast('Break over. Start the next session when you are ready.', 'info', 6000);
      }
      for (const fn of this.done) fn(ended);
    }
    this.render();
    for (const fn of this.ticks) fn();
  }

  private render(): void {
    const started = this.running || this.left < this.total - 0.5 || this.mode === 'break';
    const cls = this.running ? (this.mode === 'break' ? ' brk' : ' on') : '';
    const label = this.mode === 'break' ? 'Break' : 'Focus timer';
    let btn = this.slot.querySelector<HTMLButtonElement>('.timer-btn');
    if (!btn) {
      this.slot.innerHTML = `<button class="timer-btn" type="button" aria-haspopup="dialog" aria-expanded="false"></button>`;
      btn = this.slot.querySelector('.timer-btn')!;
    }
    btn.className = `timer-btn${cls}`;
    btn.title = `${label}${started ? ` · ${fmt(this.left)}` : ''}`;
    btn.setAttribute('aria-label', label);
    btn.innerHTML = `${icon('timer')}${started ? `<span>${fmt(this.left)}</span>` : ''}`;
    if (this.pop.hidden) return;
    const off = RING * (1 - Math.max(0, this.left) / this.total);
    const preset = `${this.pre[0]},${this.pre[1]}`;
    const keep = document.activeElement && this.pop.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.t || (document.activeElement as HTMLElement).dataset.pre : '';
    this.pop.innerHTML = `
      <div class="timer-ring"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52" fill="none" stroke="var(--line)" stroke-width="9"/><circle cx="60" cy="60" r="52" fill="none" stroke="${this.mode === 'focus' ? 'var(--accent)' : 'var(--ok)'}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${RING.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"/></svg>
        <div class="tx"><div><b>${fmt(this.left)}</b><small>${this.mode === 'focus' ? 'Focus' : 'Break'}</small></div></div></div>
      <div class="seg" role="group" aria-label="Timer length">${[
        ['25,5', '25 / 5'],
        ['50,10', '50 / 10'],
      ]
        .map(([v, l]) => `<button type="button" class="btn sm" data-pre="${v}" aria-pressed="${preset === v}">${l}</button>`)
        .join('')}</div>
      <div class="seg"><button type="button" class="btn sm${this.running ? '' : ' btn-primary'}" data-t="start">${this.running ? 'Pause' : started ? 'Resume' : 'Start'}</button><button type="button" class="btn sm" data-t="reset">Reset</button></div>
      ${this.extras?.html() ?? ''}
      <p>Minutes of focus, then a short break. The timer keeps going while you work in other windows.</p>`;
    if (keep) (this.pop.querySelector(`[data-t="${keep}"], [data-pre="${keep}"]`) as HTMLElement | null)?.focus();
  }
}
