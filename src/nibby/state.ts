// Nibby's progress: drops, items, mood and unlocks, kept on this device only.
// One small record in this browser's (or the app's) storage: counters and
// today's totals. No file names, no text, no list of days or pages.
// While Nibby is off nothing is counted at all.
import { ACC, PLAT, SNACKS, SPECIES, type Progress, type Slot, type SpeciesId } from './data';

const KEY = 'nib.pet.v1';

/** One drop per five minutes of work in Nib-E. */
export const EARN_MS = 5 * 60_000;
export const DAILY_CAP = 30;
export const SESSION_BONUS = 3;
export const WELCOME_GIFT = 20;
/** Mood never goes below "a bit grumpy". */
export const MOOD_FLOOR = 25;
/** Mood goes down one point per hour (also while Nib-E is closed). */
export const MOOD_HOUR = 3_600_000;

export interface DayStats {
  /** Time working in Nib-E (ms). */
  focus: number;
  pages: number;
  drops: number;
}

export interface PetData {
  v: 1;
  /** Nibby is shown and counts (off by default). */
  on: boolean;
  /** The one-time "Meet Nibby" card was answered. */
  asked: boolean;
  species: SpeciesId;
  name: string;
  drops: number;
  /** Drops earned on `day` (the daily cap). */
  today: number;
  /** Local date of `today`, YYYY-MM-DD. */
  day: string;
  mood: number;
  /** When mood was last brought up to date (ms since 1970). */
  seen: number;
  owned: Record<string, 1>;
  /** Pets unlocked by progress. */
  got: Partial<Record<SpeciesId, 1>>;
  acc: Record<Slot, string | null>;
  plat: string;
  /** Width in interface pixels. */
  size: number;
  /** Distance from the right and bottom edge of the page area (interface pixels). */
  pos: { right: number; bottom: number } | null;
  showFull: boolean;
  dailyCard: boolean;
  /** Nibby takes part in the focus timer (+3 drops a finished session). */
  timer: boolean;
  gifted: boolean;
  /** Work time towards the next drop (ms). */
  carry: number;
  streak: number;
  sessions: number;
  pages: number;
  signed: boolean;
  stats: DayStats;
  yesterday: (DayStats & { day: string }) | null;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar date (the device clock; nothing is looked up online). */
export function dayKey(offsetDays = 0, now = Date.now()): string {
  const t = new Date(now + offsetDays * 86_400_000);
  return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
}

/** 0 = January … 11 = December, from the device clock. */
export function month(now = Date.now()): number {
  return new Date(now).getMonth();
}

function fresh(): PetData {
  return {
    v: 1,
    on: false,
    asked: false,
    species: 'nib',
    name: 'Nibby',
    drops: 0,
    today: 0,
    day: '',
    mood: 80,
    seen: 0,
    owned: { float: 1 },
    got: {},
    acc: { hat: null, face: null, neck: null },
    plat: 'float',
    size: 84,
    pos: null,
    showFull: false,
    dailyCard: false,
    timer: true,
    gifted: false,
    carry: 0,
    streak: 0,
    sessions: 0,
    pages: 0,
    signed: false,
    stats: { focus: 0, pages: 0, drops: 0 },
    yesterday: null,
  };
}

const num = (v: unknown, min: number, max: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d);
const str = (v: unknown, max: number, d: string) => (typeof v === 'string' ? v.slice(0, max) : d);

/** Takes only known fields with sane values (storage and save codes are not trusted). */
function clean(raw: unknown): PetData {
  const d = fresh();
  if (!raw || typeof raw !== 'object') return d;
  const o = raw as Record<string, unknown>;
  const flag = (k: keyof PetData) => (typeof o[k] === 'boolean' ? (o[k] as boolean) : (d[k] as boolean));
  const ids = (v: unknown, known: (k: string) => boolean): Record<string, 1> => {
    const out: Record<string, 1> = {};
    if (v && typeof v === 'object') for (const k of Object.keys(v)) if (known(k)) out[k] = 1;
    return out;
  };
  const stats = (v: unknown): DayStats => {
    const s = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
    return { focus: num(s.focus, 0, 86_400_000, 0), pages: num(s.pages, 0, 1e6, 0), drops: num(s.drops, 0, 1e4, 0) };
  };
  const acc = (o.acc && typeof o.acc === 'object' ? o.acc : {}) as Record<string, unknown>;
  const slot = (s: Slot) => (typeof acc[s] === 'string' && ACC[acc[s] as string]?.slot === s ? (acc[s] as string) : null);
  const pos = o.pos && typeof o.pos === 'object' ? (o.pos as Record<string, unknown>) : null;
  const y = o.yesterday && typeof o.yesterday === 'object' ? (o.yesterday as Record<string, unknown>) : null;
  const out: PetData = {
    v: 1,
    on: flag('on'),
    asked: flag('asked'),
    species: (typeof o.species === 'string' && o.species in SPECIES ? o.species : 'nib') as SpeciesId,
    name: str(o.name, 16, d.name).trim() || 'Nibby',
    drops: Math.floor(num(o.drops, 0, 100_000, 0)),
    today: Math.floor(num(o.today, 0, DAILY_CAP, 0)),
    day: str(o.day, 10, ''),
    mood: num(o.mood, MOOD_FLOOR, 100, d.mood),
    seen: num(o.seen, 0, 1e14, 0),
    owned: { ...ids(o.owned, (k) => k in ACC || k in PLAT), float: 1 },
    got: ids(o.got, (k) => k in SPECIES) as PetData['got'],
    acc: { hat: slot('hat'), face: slot('face'), neck: slot('neck') },
    plat: typeof o.plat === 'string' && o.plat in PLAT ? o.plat : 'float',
    size: num(o.size, 56, 170, d.size),
    pos: pos ? { right: num(pos.right, 0, 5000, 18), bottom: num(pos.bottom, 0, 5000, 86) } : null,
    showFull: flag('showFull'),
    dailyCard: flag('dailyCard'),
    timer: flag('timer'),
    gifted: flag('gifted'),
    carry: num(o.carry, 0, EARN_MS, 0),
    streak: Math.floor(num(o.streak, 0, 1e5, 0)),
    sessions: Math.floor(num(o.sessions, 0, 1e6, 0)),
    pages: Math.floor(num(o.pages, 0, 1e7, 0)),
    signed: flag('signed'),
    stats: stats(o.stats),
    yesterday: y ? { ...stats(y), day: str(y.day, 10, '') } : null,
  };
  // Items worn must be owned; the platform too.
  for (const s of ['hat', 'face', 'neck'] as Slot[]) if (out.acc[s] && !out.owned[out.acc[s]!]) out.acc[s] = null;
  if (!out.owned[out.plat]) out.plat = 'float';
  return out;
}

function load(): PetData {
  try {
    return clean(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return fresh();
  }
}

/** Nibby's record (mutable; call saved() after changes). */
export let pet: PetData = load();

type Listener = () => void;
const listeners = new Set<Listener>();

export function onPetChange(fn: Listener): void {
  listeners.add(fn);
}

let saveT = 0;
/** Writes the record and tells the views. */
export function saved(now = false): void {
  clearTimeout(saveT);
  const write = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(pet));
    } catch {
      /* storage unavailable: Nibby still works for this session */
    }
  };
  if (now) write();
  else saveT = window.setTimeout(write, 400);
  for (const fn of listeners) fn();
}

/** Saves without telling the views (the clock, counters). */
export function quietSave(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(pet));
  } catch {
    /* storage unavailable */
  }
}

/** After Settings → Forget everything (storage is empty again): starts over, off. */
export function reload(): void {
  clearTimeout(saveT);
  pet = load();
  for (const fn of listeners) fn();
}

// ---------- mood ----------

/** Brings mood up to date with the clock (it goes down slowly, also while closed). */
export function ageMood(now = Date.now()): void {
  if (pet.seen) pet.mood = Math.max(MOOD_FLOOR, pet.mood - Math.max(0, now - pet.seen) / MOOD_HOUR);
  pet.seen = now;
}

export function moodKey(): 'good' | 'ok' | 'low' {
  return pet.mood >= 60 ? 'good' : pet.mood >= 35 ? 'ok' : 'low';
}

export function moodName(): string {
  return pet.mood >= 60 ? 'Happy' : pet.mood >= 35 ? 'Content' : 'A bit grumpy';
}

// ---------- drops ----------

/** Earns drops (at most DAILY_CAP a day). Returns how many were added. */
export function earn(n: number): number {
  const room = DAILY_CAP - pet.today;
  if (room <= 0 || n <= 0) return 0;
  const k = Math.min(n, room);
  pet.drops += k;
  pet.today += k;
  pet.stats.drops += k;
  return k;
}

/** A new calendar day: yesterday's totals, the streak, the daily drop. Returns true on a new day. */
export function rollDay(now = Date.now()): boolean {
  const d = dayKey(0, now);
  if (pet.day === d) return false;
  if (pet.day) pet.yesterday = { ...pet.stats, day: pet.day };
  pet.streak = pet.day === dayKey(-1, now) ? pet.streak + 1 : 1;
  pet.day = d;
  pet.today = 0;
  pet.stats = { focus: 0, pages: 0, drops: 0 };
  earn(1);
  return true;
}

/** Turns Nibby on (the first time with the welcome gift) or off. */
export function setOn(on: boolean): void {
  pet.on = on;
  pet.asked = true;
  if (on) {
    ageMood();
    if (!pet.gifted) {
      pet.gifted = true;
      pet.drops += WELCOME_GIFT;
    }
  }
  saved(true);
}

// ---------- unlocks ----------

export function progress(p: Progress): number {
  return p === 'streak' ? pet.streak : p === 'sessions' ? pet.sessions : p === 'pages' ? pet.pages : pet.signed ? 1 : 0;
}

export function speciesOpen(id: SpeciesId): boolean {
  const s = SPECIES[id];
  return !s.unlock || !!pet.got[id] || progress(s.unlock) >= (s.n ?? 1);
}

/** A milestone item that is not earned yet. */
export function accLocked(id: string): boolean {
  const a = ACC[id];
  return !!a.unlock && !pet.owned[id] && progress(a.unlock) < (a.n ?? 1);
}

/** A seasonal item outside its month (owned ones stay yours). */
export function offSeason(id: string, now = Date.now()): boolean {
  const a = ACC[id];
  return a.season !== undefined && !pet.owned[id] && month(now) !== a.season;
}

/** Gives everything whose condition is met. Returns the names of what was new. */
export function checkUnlocks(): string[] {
  const got: string[] = [];
  for (const [id, s] of Object.entries(SPECIES) as [SpeciesId, (typeof SPECIES)[SpeciesId]][]) {
    if (s.unlock && !pet.got[id] && progress(s.unlock) >= (s.n ?? 1)) {
      pet.got[id] = 1;
      got.push(s.name);
    }
  }
  for (const [id, a] of Object.entries(ACC)) {
    if (pet.owned[id]) continue;
    if ((a.unlock && progress(a.unlock) >= (a.n ?? 1)) || (a.alt && progress(a.alt) >= (a.n ?? 1))) {
      pet.owned[id] = 1;
      got.push(a.name);
    }
  }
  return got;
}

// ---------- shop ----------

export function buy(kind: 'acc' | 'plat', id: string): boolean {
  const price = kind === 'acc' ? ACC[id]?.price : PLAT[id]?.price;
  if (!price || pet.owned[id] || pet.drops < price) return false;
  if (kind === 'acc' && (accLocked(id) || offSeason(id))) return false;
  pet.drops -= price;
  pet.owned[id] = 1;
  if (kind === 'acc') pet.acc[ACC[id].slot] = id;
  else pet.plat = id;
  return true;
}

export function canFeed(id: string): boolean {
  const s = SNACKS.find((x) => x.id === id);
  return !!s && (!s.only || s.only === pet.species) && pet.drops >= s.price;
}

/** Pays for a snack and raises mood. */
export function feed(id: string): boolean {
  const s = SNACKS.find((x) => x.id === id);
  if (!s || !canFeed(id)) return false;
  pet.drops -= s.price;
  pet.mood = Math.min(100, pet.mood + s.mood);
  return true;
}

// ---------- backup ----------

/** Progress as a text code to copy (for another browser or device). */
export function saveCode(): string {
  const { on: _on, asked: _asked, pos: _pos, ...rest } = pet;
  const json = JSON.stringify(rest);
  return `NIBBY-${btoa(unescape(encodeURIComponent(json)))}`;
}

/** Restores progress from a save code. Returns false when the code is not valid. */
export function loadCode(code: string): boolean {
  const m = /^NIBBY-([A-Za-z0-9+/=\s]+)$/.exec(code.trim());
  if (!m) return false;
  try {
    const raw = JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/\s+/g, '')))));
    const next = clean({ ...raw, on: true, asked: true, pos: pet.pos });
    pet = next;
    saved(true);
    return true;
  } catch {
    return false;
  }
}
