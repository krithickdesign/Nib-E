// Toolbox → Nibby: meet the pet, the shop, unlocks and Nibby's settings.
import { ACC, PLAT, SNACKS, SPECIES, type SpeciesId } from './data';
import { DROP_ICON, look, nibby, petMarkup } from './pet';
import { accLocked, buy, canFeed, DAILY_CAP, EARN_MS, loadCode, moodName, offSeason, pet, progress, quietSave, saveCode, saved, setOn, speciesOpen } from './state';
import { icon } from '../ui/icons';
import { toast } from '../ui/toast';

type Tab = 'snacks' | 'acc' | 'plat';
let tab: Tab = 'snacks';

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

const price = (n: number) => `<span class="pet-price">${DROP_ICON}${n}</span>`;
const section = (title: string, body: string) => `<section class="pv-section"><h3>${title}</h3>${body}</section>`;
const sw = (id: string, on: boolean, label: string) => `<label class="switch"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}/><span>${label}</span></label>`;

/** The panel: the master switch and About on top, then the pet (when on). */
export function petPanel(): string {
  const top = `<div class="pet-master"><label class="switch"><input type="checkbox" id="pet-on" ${pet.on ? 'checked' : ''}/><span>Nibby</span></label><button class="btn sm" type="button" data-pet="about">${icon('info')}About Nibby</button></div>`;
  if (!pet.on) return top + intro();
  return top + stage() + shop() + unlocks() + settings();
}

function intro(): string {
  return (
    `<div class="pet-stage">${petMarkup(look({ species: 'nib', acc: {}, plat: 'float' }), 'win')}<strong>Meet Nibby</strong><p class="muted small">A tiny desk pet that keeps you company while you work. Turn it on with the switch above.</p></div>` +
    (pet.gifted ? '' : `<p class="muted small">Comes with 20 drops as a welcome gift. Off again with the same switch, any time.</p>`)
  );
}

/** About Nibby: what it is, how drops and unlocks work, privacy. */
export async function aboutNibby(): Promise<void> {
  const { modal } = await import('../ui/helpmenu');
  await modal(`<div class="about-head">${petMarkup(look({ species: 'nib', acc: {}, plat: 'float' }), 'win', 'about-pet')}<div><h2>About Nibby</h2><p class="muted">An optional desk pet for Nib-E</p></div></div>
    <ul class="help-points compact">
      <li>${icon('pet')}<span><strong>Company while you work.</strong> Nibby sits beside your pages. It types when you type, reads when you scroll, draws when you draw, naps after 5 minutes away and wakes up when you are back.</span></li>
      <li>${icon('timer')}<span><strong>Ink drops.</strong> One for every 5 minutes of work with a file open, one for the first visit of the day, 3 for a finished focus session. At most ${DAILY_CAP} a day.</span></li>
      <li>${icon('shop')}<span><strong>Shop.</strong> Snacks (each eaten for a minute), things to wear and places to live. Mood goes down slowly, never below “a bit grumpy”. Nothing can be lost.</span></li>
      <li>${icon('trophy')}<span><strong>Unlocks.</strong> Cat: 3 days in a row. Dog: 10 focus sessions. Quill: sign a PDF. Star badge: 100 pages. Santa hat: December only.</span></li>
      <li>${icon('select')}<span><strong>Click Nibby</strong> for a boop. <strong>Double-click</strong> for a quick menu: shop, progress, mood and drops, settings. Drag to move it; pull its corner to resize.</span></li>
      <li>${icon('lock')}<span><strong>Private.</strong> Nibby only notices that something happened in Nib-E, never what you type, read or open, and nothing in other apps. Its counters stay on this device. While it is off, nothing is counted.</span></li>
    </ul>`);
}

/** Drops, mood and today at a glance (quick menu). */
export function statsHtml(): string {
  const left = Math.max(0, Math.ceil((EARN_MS - pet.carry) / 60_000));
  return `<div class="pet-meters">
    <div class="pet-kv"><span>Ink drops</span><span class="pet-drops">${DROP_ICON}${pet.drops}</span></div>
    <div class="pet-kv"><span>Earned today</span><span>${pet.today} / ${DAILY_CAP}</span></div>
    <div><div class="pet-kv"><span>Next drop</span><span>${pet.today >= DAILY_CAP ? 'Tomorrow' : `${left} min`}</span></div><div class="pet-meter drops"><i style="width:${Math.round((pet.carry / EARN_MS) * 100)}%"></i></div></div>
    <div><div class="pet-kv"><span>Mood</span><span>${moodName()}</span></div><div class="pet-meter"><i style="width:${Math.round(pet.mood)}%"></i></div></div>
    <div class="pet-kv"><span>Day streak</span><span>${pet.streak}</span></div>
  </div>`;
}

/** The shop on its own (quick menu). */
export function shopHtml(): string {
  return shop(false);
}

/** Progress and unlocks on their own (quick menu). */
export function progressHtml(): string {
  return unlocks(false);
}

function stage(): string {
  const left = nibby()?.eating ?? 0;
  return `<div class="pet-stage">${petMarkup(look(), left ? 'eating' : 'active')}
    <label class="field-label pet-name">Name<input class="text-input" id="pet-name" maxlength="16" value="${esc(pet.name)}" spellcheck="false"/></label>
    <div class="pet-meters">
      <div class="pet-kv"><span>Ink drops</span><span class="pet-drops">${DROP_ICON}${pet.drops}</span></div>
      <div class="pet-kv"><span>Earned today</span><span>${pet.today} / ${DAILY_CAP}</span></div>
      <div><div class="pet-kv"><span>Mood</span><span>${moodName()}</span></div><div class="pet-meter"><i style="width:${Math.round(pet.mood)}%"></i></div></div>
    </div>
    <div class="pet-species" role="group" aria-label="Pet">${(Object.keys(SPECIES) as SpeciesId[])
      .map((id) => {
        const s = SPECIES[id];
        const open = speciesOpen(id);
        return `<button type="button" data-pet="species" data-id="${id}" aria-pressed="${pet.species === id}" class="${open ? '' : 'locked'}" title="${open ? s.name : `${s.name}: unlocks with a ${s.how}`}">${petMarkup(look({ species: id, acc: {}, plat: 'float' }))}${s.name}${open ? '' : `<small>${icon('lock')} ${s.how}</small><small>${Math.min(progress(s.unlock!), s.n!)} / ${s.n}</small>`}</button>`;
      })
      .join('')}</div>
  </div>`;
}

function shop(titled = true): string {
  const tabs: [Tab, string][] = [
    ['snacks', 'Snacks'],
    ['acc', 'Accessories'],
    ['plat', 'Places'],
  ];
  const eating = nibby()?.eating ?? 0;
  let items = '';
  if (tab === 'snacks')
    items = SNACKS.map((s) => {
      const no = !!s.only && s.only !== pet.species;
      const sub = no ? 'Nibby only' : s.tag ?? `Mood +${s.mood}`;
      const label = no ? 'Not for this pet' : eating ? 'Eating…' : 'Give';
      return `<div class="pet-item${no ? ' off' : ''}"><svg viewBox="0 0 64 64" aria-hidden="true">${s.svg}</svg><b>${s.name}</b><small>${sub}</small>${price(s.price)}<button class="btn sm btn-primary" type="button" data-pet="feed" data-id="${s.id}" ${no || eating || !canFeed(s.id) ? 'disabled' : ''}>${label}</button></div>`;
    }).join('');
  if (tab === 'acc')
    items = Object.entries(ACC)
      .map(([id, a]) => {
        const own = !!pet.owned[id];
        const worn = pet.acc[a.slot] === id;
        const locked = accLocked(id);
        const off = offSeason(id);
        const sub = locked ? `${a.how} (${Math.min(progress(a.unlock!), a.n!)}/${a.n})` : a.alt && !own ? `or a ${a.n}-day streak (${Math.min(progress(a.alt), a.n!)}/${a.n})` : off ? 'Back in December' : a.tag ?? (a.unlock ? 'Milestone' : a.slot === 'hat' ? 'On the head' : a.slot === 'face' ? 'Face' : 'Neck');
        const tag = own ? '<span class="pet-price">Owned</span>' : locked ? `<span class="pet-price">${icon('lock')}Locked</span>` : price(a.price);
        const btn = own
          ? `<button class="btn sm" type="button" data-pet="${worn ? 'off' : 'wear'}" data-id="${id}">${worn ? 'Take off' : 'Wear'}</button>`
          : locked
            ? `<button class="btn sm" type="button" disabled>Keep going</button>`
            : `<button class="btn sm btn-primary" type="button" data-pet="buy" data-id="${id}" ${off || pet.drops < a.price ? 'disabled' : ''}>${off ? 'Not yet' : 'Buy'}</button>`;
        return `<div class="pet-item${worn ? ' on' : ''}${locked || off ? ' off' : ''}">${petMarkup(look({ species: 'nib', acc: { [a.slot]: id }, plat: 'float' }))}<b>${a.name}</b><small>${sub}</small>${tag}${btn}</div>`;
      })
      .join('');
  if (tab === 'plat')
    items = Object.entries(PLAT)
      .map(([id, p]) => {
        const own = !!pet.owned[id] || !p.price;
        const used = pet.plat === id;
        const tag = own ? `<span class="pet-price">${p.price ? 'Owned' : 'Free'}</span>` : price(p.price);
        const btn = own ? `<button class="btn sm" type="button" data-pet="use" data-id="${id}" ${used ? 'disabled' : ''}>${used ? 'In use' : 'Use'}</button>` : `<button class="btn sm btn-primary" type="button" data-pet="buyp" data-id="${id}" ${pet.drops < p.price ? 'disabled' : ''}>Buy</button>`;
        return `<div class="pet-item${used ? ' on' : ''}">${petMarkup(look({ species: 'nib', acc: {}, plat: id }))}<b>${p.name}</b><small>${id === 'float' ? 'Default' : 'A place to live'}</small>${tag}${btn}</div>`;
      })
      .join('');
  return (titled ? (b: string) => section('Shop', b) : (b: string) => b)(
    `<div class="pet-tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" data-pet="tab" data-id="${k}" aria-selected="${tab === k}">${l}</button>`).join('')}</div><div class="pet-items">${items}</div>` +
      (tab === 'snacks' ? `<p class="muted small">A snack lasts a minute and lifts the mood. Mood goes down a little every hour, never below “a bit grumpy”.</p>` : ''),
  );
}

function unlocks(titled = true): string {
  const row = (label: string, v: string) => `<div class="pet-kv"><span>${label}</span><span>${v}</span></div>`;
  return (titled ? (b: string) => section('Progress', b) : (b: string) => b)(
    `<div class="pet-progress">${row('Day streak', String(pet.streak))}${row('Focus sessions', String(pet.sessions))}${row('Pages read', String(pet.pages))}${row('Signed a PDF', pet.signed ? 'Yes' : 'Not yet')}</div>
     <p class="muted small">Cat: 3 days in a row. Dog: 10 finished focus sessions. Quill: sign a PDF. Star badge: 100 pages. Graduation cap: 120 drops or 5 days in a row. Santa hat: December only (yours to keep). The date comes from this device's clock.</p>`,
  );
}

function settings(): string {
  return (
    section(
      'Settings',
      sw('pet-full', pet.showFull, 'Also in full page mode') +
        sw('pet-timer', pet.timer, 'Nibby joins the focus timer') +
        sw('pet-daily', pet.dailyCard, 'Daily card: yesterday in one look') +
        `<label class="field-label">Size<input type="range" id="pet-size" min="56" max="170" step="2" value="${pet.size}"/></label>
         <button class="btn btn-quiet wide" type="button" data-pet="place">Back to the corner</button>
         <p class="muted small">Drag Nibby anywhere on the page area; pull its corner to resize. Click it for a boop, double-click it for a quick menu.</p>`,
    ) +
    section(
      'Backup',
      `<div class="pet-backup"><button class="btn wide" type="button" data-pet="copy">${icon('copy')}Copy save code</button><button class="btn wide" type="button" data-pet="restore">${icon('backup')}Restore</button></div>
       <p class="muted small">Nibby's progress lives on this device only. A save code takes it to another browser or computer. Settings → Forget everything also forgets Nibby.</p>`,
    ) +
    section(
      'Privacy',
      `<p class="muted small">Nibby notices only that something happened in Nib-E (a key, a click, a scroll, a page turn) to choose its mood and count work time. Never which key, what text, or which file. It keeps counters and today's totals on this device and sends nothing anywhere. While Nibby is off, nothing is counted.</p>`,
    )
  );
}

/** Clicks in the panel. True when handled. */
export async function petClick(b: HTMLElement): Promise<boolean> {
  const a = b.dataset.pet;
  if (!a) return false;
  const id = b.dataset.id ?? '';
  switch (a) {
    case 'about':
      await aboutNibby();
      return true;
    case 'tab':
      tab = id as Tab;
      saved();
      break;
    case 'species':
      if (!speciesOpen(id as SpeciesId)) {
        const s = SPECIES[id as SpeciesId];
        toast(`${s.name} unlocks with a ${s.how} (${Math.min(progress(s.unlock!), s.n!)} of ${s.n}).`, 'info', 5000);
        return true;
      }
      // A default name follows the pet; a name you chose stays.
      if (Object.values(SPECIES).some((s) => s.name === pet.name)) pet.name = SPECIES[id as SpeciesId].name;
      pet.species = id as SpeciesId;
      saved();
      break;
    case 'feed':
      if (!nibby()?.feed(id)) toast('Nibby is still eating, or there are not enough drops.', 'info');
      break;
    case 'buy':
      if (buy('acc', id)) toast(`${ACC[id].name} is yours.`, 'ok');
      saved();
      break;
    case 'buyp':
      if (buy('plat', id)) toast(`${PLAT[id].name} is yours.`, 'ok');
      saved();
      break;
    case 'wear':
      if (pet.owned[id]) pet.acc[ACC[id].slot] = id;
      saved();
      break;
    case 'off':
      pet.acc[ACC[id].slot] = null;
      saved();
      break;
    case 'use':
      if (pet.owned[id] || !PLAT[id]?.price) pet.plat = id;
      saved();
      break;
    case 'place':
      nibby()?.resetPlace();
      break;
    case 'copy': {
      const code = saveCode();
      try {
        await navigator.clipboard.writeText(code);
        toast('Save code copied. Paste it into Restore on the other device.', 'ok', 5000);
      } catch {
        const { ask } = await import('../ui/dialog');
        await ask({ title: 'Save code', body: '<p>Select the code and copy it.</p>', input: { label: 'Save code', value: code }, actions: [{ label: 'Done', value: true, kind: 'primary' }] });
      }
      break;
    }
    case 'restore': {
      const { ask } = await import('../ui/dialog');
      const r = await ask({
        title: 'Restore Nibby',
        body: '<p>Paste a save code. It replaces the progress on this device.</p>',
        input: { label: 'Save code', placeholder: 'NIBBY-…' },
        actions: [
          { label: 'Cancel', value: false, kind: 'quiet' },
          { label: 'Restore', value: true, kind: 'primary' },
        ],
      });
      if (!r?.value) return true;
      if (loadCode(r.text)) toast(`Welcome back, ${pet.name}.`, 'ok');
      else toast('That is not a Nibby save code.', 'error');
      break;
    }
    default:
      return false;
  }
  return true;
}

/** Switches, the name and the size slider. True when handled. */
export function petChange(el: HTMLInputElement): boolean {
  switch (el.id) {
    case 'pet-on': {
      const first = el.checked && !pet.gifted;
      setOn(el.checked);
      if (el.checked) toast(first ? 'Nibby says hello. Here are 20 drops to start.' : 'Nibby is back.', 'ok', 5000);
      return true;
    }
    case 'pet-full':
      pet.showFull = el.checked;
      break;
    case 'pet-timer':
      pet.timer = el.checked;
      break;
    case 'pet-daily':
      pet.dailyCard = el.checked;
      break;
    case 'pet-size':
      pet.size = Number(el.value) || 84;
      break;
    case 'pet-name':
      pet.name = el.value.trim().slice(0, 16) || 'Nibby';
      break;
    default:
      return false;
  }
  saved();
  return true;
}

/** Live updates while typing a name or dragging the size slider (no redraw of the panel). */
export function petInput(el: HTMLInputElement): boolean {
  if (el.id === 'pet-size') {
    pet.size = Number(el.value) || 84;
    nibby()?.refreshPlace();
    quietSave();
    return true;
  }
  return false;
}
