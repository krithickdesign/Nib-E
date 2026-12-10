// Nibby's look: one drawing rig shared by every pet, plus the shop items.
// Pure data and SVG strings (no state). Coordinates: a 120 × 140 box.

export type SpeciesId = 'nib' | 'cat' | 'dog' | 'turtle';
export type Slot = 'hat' | 'face' | 'neck';
export type Progress = 'streak' | 'sessions' | 'pages' | 'signed';

export interface Species {
  name: string;
  lid: string;
  arm: string;
  /** Where the head starts (hats sit relative to it). */
  top: number;
  back: string;
  body: string;
  /** Drawn over the arms (the cat's whiskers). */
  over?: string;
  /** Locked until this progress reaches n. */
  unlock?: Progress;
  n?: number;
  how?: string;
}

export interface Accessory {
  slot: Slot;
  name: string;
  /** Drops; 0 = not for sale (a milestone). */
  price: number;
  svg: string;
  tag?: string;
  /** Can only be bought in this month (0 = January). */
  season?: number;
  /** A milestone item: given when this progress reaches n. */
  unlock?: Progress;
  /** Also given for free when this progress reaches n. */
  alt?: Progress;
  n?: number;
  how?: string;
}

export interface Platform {
  name: string;
  price: number;
  /** Moves the pet down (sits on it) or up. */
  dy: number;
  back: string;
  front: string;
}

export interface Snack {
  id: string;
  name: string;
  price: number;
  mood: number;
  svg: string;
  tag?: string;
  /** Only this pet can have it. */
  only?: SpeciesId;
}

export interface PetLook {
  species: string;
  acc: Partial<Record<Slot, string | null>>;
  plat: string;
  meal?: { id: string; stage: number } | null;
}

let uidN = 0;

export const SPECIES: Record<SpeciesId, Species> = {
  nib: {
    name: 'Nibby',
    lid: '#3a4be0',
    arm: '#2534b8',
    top: 31,
    back: '',
    body: `<defs><linearGradient id="__GID__" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a6bff"/><stop offset="1" stop-color="#2f3fd6"/></linearGradient></defs>
  <path d="M60 16C70 30 92 44 92 70C92 92 78 104 60 104C42 104 28 92 28 70C28 44 50 30 60 16Z" fill="url(#__GID__)"/>
  <path d="M60 18V43" stroke="#c9d0ff" stroke-width="2.4" stroke-linecap="round"/><circle cx="60" cy="47" r="3.6" fill="#e8ebff"/>
  <path d="M36 62C36 50 44 40 52 33" stroke="#fff" stroke-opacity=".35" stroke-width="3.5" fill="none" stroke-linecap="round"/>`,
  },
  cat: {
    name: 'Cat',
    unlock: 'streak',
    n: 3,
    how: '3-day streak',
    lid: '#f2a45f',
    arm: '#d9823a',
    top: 34,
    back: `<path d="M88 94C104 92 108 76 100 66" stroke="#e48c43" stroke-width="7" fill="none" stroke-linecap="round"/>`,
    body: `<path d="M34 44L30 20L52 34Z" fill="#f2a45f"/><path d="M86 44L90 20L68 34Z" fill="#f2a45f"/><path d="M36 38L34 26L46 34Z" fill="#ffc4c4"/><path d="M84 38L86 26L74 34Z" fill="#ffc4c4"/>
  <path d="M60 32C84 32 94 50 94 72C94 94 80 104 60 104C40 104 26 94 26 72C26 50 36 32 60 32Z" fill="#f2a45f"/>
  <path d="M54 36l3 8M60 34v9M66 36l-3 8" stroke="#d9823a" stroke-width="2.4" stroke-linecap="round"/><ellipse cx="60" cy="92" rx="18" ry="10" fill="#fbd6ad"/>`,
    over: `<path d="M56.4 73.4h7.2q-.5 2.8-3.6 4.2-3.1-1.4-3.6-4.2z" fill="#ff7b8a"/><path d="M60 77.4v2.4" stroke="#1b1d2b" stroke-width="1.6" stroke-linecap="round"/>
  <g stroke="#7a4a22" stroke-width="1.4" stroke-linecap="round" opacity=".85"><path d="M41 74L19 69M41 77.5L18 78M42 81L21 87M79 74L101 69M79 77.5L102 78M78 81L99 87"/></g>`,
  },
  dog: {
    name: 'Dog',
    unlock: 'sessions',
    n: 10,
    how: '10 focus sessions',
    lid: '#d9a066',
    arm: '#b98244',
    top: 34,
    back: `<path d="M90 90c8-2 12-8 10-16" stroke="#b98244" stroke-width="6" fill="none" stroke-linecap="round"/>`,
    body: `<path d="M60 32C84 32 94 50 94 72C94 94 80 104 60 104C40 104 26 94 26 72C26 50 36 32 60 32Z" fill="#d9a066"/>
  <ellipse cx="60" cy="81" rx="15" ry="11" fill="#f4dcc0"/><ellipse cx="60" cy="74.5" rx="4.5" ry="3.2" fill="#2a2420"/>
  <path d="M33 42C20 46 20 70 28 74C34 70 36 54 38 46Z" fill="#8a5a2b"/><path d="M87 42C100 46 100 70 92 74C86 70 84 54 82 46Z" fill="#8a5a2b"/>`,
  },
  turtle: {
    name: 'Turtle',
    lid: '#8fcf7a',
    arm: '#6fb35a',
    top: 36,
    back: `<ellipse cx="60" cy="94" rx="44" ry="20" fill="#3f8f5a"/><path d="M30 94h60M44 80l-6 26M76 80l6 26M60 76v34" stroke="#2f7347" stroke-width="2.5"/>`,
    body: `<circle cx="60" cy="64" r="27" fill="#8fcf7a"/><ellipse cx="60" cy="90" rx="22" ry="8" fill="#c8e8a8"/><circle cx="51" cy="44" r="2.5" fill="#79b965"/><circle cx="69" cy="46" r="2" fill="#79b965"/>`,
  },
};

export const ACC: Record<string, Accessory> = {
  glasses: {
    slot: 'face',
    name: 'Round glasses',
    price: 20,
    svg: '<g stroke="#2b2f3d" stroke-width="2.2" fill="rgba(255,255,255,.18)"><circle cx="48" cy="66" r="9"/><circle cx="72" cy="66" r="9"/><path d="M57 66h6" fill="none"/></g>',
  },
  bowtie: {
    slot: 'neck',
    name: 'Bow tie',
    price: 25,
    svg: '<g fill="#e5484d"><path d="M60 96l-11-6v12zM60 96l11-6v12z"/><circle cx="60" cy="96" r="3"/></g>',
  },
  scarf: {
    slot: 'neck',
    name: 'Cosy scarf',
    price: 30,
    svg: '<path d="M31 88Q60 100 89 88L90 96Q60 108 30 96Z" fill="#e8833a"/><path d="M66 98h10v18h-10z" fill="#e8833a"/><path d="M66 112h10M66 106h10" stroke="#c96a24" stroke-width="1.5"/>',
  },
  flower: {
    slot: 'hat',
    name: 'Daisy',
    price: 20,
    svg: '<g transform="translate(80 34)"><g fill="#fff" stroke="#e2e2e2" stroke-width=".5"><circle cx="0" cy="-6" r="4"/><circle cx="6" cy="0" r="4"/><circle cx="0" cy="6" r="4"/><circle cx="-6" cy="0" r="4"/></g><circle r="3.6" fill="#f6c453"/></g>',
  },
  beanie: {
    slot: 'hat',
    name: 'Beanie',
    price: 40,
    svg: '<path d="M38 36Q60 4 82 36Z" fill="#2fa38a"/><rect x="36" y="31" width="48" height="9" rx="4" fill="#23806b"/><circle cx="60" cy="10" r="6" fill="#f4f4f4"/>',
  },
  santa: {
    slot: 'hat',
    name: 'Santa hat',
    price: 50,
    season: 11,
    tag: 'December only',
    svg: '<path d="M38 36Q52 2 84 12Q74 20 82 36Z" fill="#e5484d"/><rect x="35" y="31" width="50" height="9" rx="4.5" fill="#f7f7f7"/><circle cx="86" cy="12" r="6" fill="#f7f7f7"/>',
  },
  phones: {
    slot: 'hat',
    name: 'Headphones',
    price: 60,
    svg: '<path d="M32 66Q32 30 60 30Q88 30 88 66" stroke="#2b2f3d" stroke-width="5" fill="none"/><rect x="25" y="56" width="11" height="18" rx="5" fill="#e5484d"/><rect x="84" y="56" width="11" height="18" rx="5" fill="#e5484d"/>',
  },
  quill: {
    slot: 'hat',
    name: 'Quill',
    price: 0,
    unlock: 'signed',
    n: 1,
    how: 'Sign your first PDF',
    svg: '<g transform="translate(70 36) rotate(28)"><path d="M0 0C9-9 11-21 5-30C-4-21-6-9 0 0Z" fill="#fff" stroke="#c9cddb" stroke-width="1.2"/><path d="M0 0L5-27M2-9l5-3M3-15l4-3M1-9l-4-4M2-15l-3-4" stroke="#9aa0b4" stroke-width="1.1"/></g>',
  },
  star: {
    slot: 'neck',
    name: 'Star badge',
    price: 0,
    unlock: 'pages',
    n: 100,
    how: 'Read 100 pages',
    svg: '<path d="M55 89l5 7 5-7" stroke="#e5484d" stroke-width="3" fill="none"/><path d="M60 92l2.2 4.6 5 .6-3.7 3.4 1 5-4.5-2.5-4.5 2.5 1-5-3.7-3.4 5-.6z" fill="#f6c453" stroke="#d9a32f" stroke-width="1"/>',
  },
  grad: {
    slot: 'hat',
    name: 'Graduation cap',
    price: 120,
    alt: 'streak',
    n: 5,
    svg: '<path d="M32 26L60 14L88 26L60 38Z" fill="#23263a"/><path d="M46 30v8q14 6 28 0v-8" fill="#2f3346"/><path d="M60 26L84 30V44" stroke="#f6c453" stroke-width="2" fill="none"/><circle cx="84" cy="46" r="2.6" fill="#f6c453"/>',
  },
};

export const PLAT: Record<string, Platform> = {
  float: { name: 'Floating', price: 0, dy: 0, back: '', front: '' },
  cushion: {
    name: 'Cushion',
    price: 60,
    dy: 10,
    back: '<ellipse cx="60" cy="121" rx="46" ry="13" fill="#8b6cf2"/><ellipse cx="60" cy="117" rx="40" ry="8" fill="#a48cff"/><circle cx="60" cy="118" r="2" fill="#6d51d6"/>',
    front: '',
  },
  books: {
    name: 'Book stack',
    price: 80,
    dy: -2,
    back: '<rect x="24" y="104" width="72" height="9" rx="2" fill="#e5484d"/><rect x="30" y="113" width="64" height="9" rx="2" fill="#2fa38a"/><rect x="22" y="122" width="76" height="9" rx="2" fill="#f6c453"/><path d="M26 108h68M32 117h60M24 126h72" stroke="#fff" stroke-opacity=".5"/>',
    front: '',
  },
  pot: {
    name: 'Plant pot',
    price: 100,
    dy: 14,
    back: '<path d="M36 96C28 80 30 70 38 66C40 78 42 86 44 96ZM84 96C92 80 90 70 82 66C80 78 78 86 76 96Z" fill="#3f9b5c"/>',
    front: '<path d="M30 104H90L84 134H36Z" fill="#d9774a"/><rect x="27" y="100" width="66" height="10" rx="3" fill="#e88a5c"/>',
  },
  chair: {
    name: 'Gaming chair',
    price: 150,
    dy: 12,
    back: '<path d="M24 110V36Q24 18 42 16H78Q96 18 96 36V110Z" fill="#23263a"/><path d="M31 106V38Q31 25 43 23M89 106V38Q89 25 77 23" stroke="#e5484d" stroke-width="5" fill="none" stroke-linecap="round"/><rect x="46" y="19" width="28" height="9" rx="4.5" fill="#e5484d"/><path d="M18 97V112M102 97V112" stroke="#3a3f55" stroke-width="4"/><path d="M10 96H30M90 96H110" stroke="#3a3f55" stroke-width="6" stroke-linecap="round"/>',
    front:
      '<rect x="18" y="108" width="84" height="13" rx="6.5" fill="#2b2f3d"/><rect x="18" y="108" width="84" height="4" rx="2" fill="#e5484d"/><rect x="56" y="121" width="8" height="8" fill="#6b7085"/><path d="M28 130H92M60 129L44 134M60 129L76 134" stroke="#3a3f55" stroke-width="3.5" stroke-linecap="round"/><g fill="#23263a"><circle cx="28" cy="134" r="3"/><circle cx="92" cy="134" r="3"/><circle cx="44" cy="135" r="2.6"/><circle cx="76" cy="135" r="2.6"/></g>',
  },
  house: {
    name: 'Little house',
    price: 300,
    dy: 16,
    back: '<path d="M12 60L60 22L108 60V132H12Z" fill="#f2c98f"/><path d="M12 76H108M12 92H108M12 108H108" stroke="#d9a866" stroke-width="1.5"/><path d="M22 132V80Q22 43 60 43Q98 43 98 80V132Z" fill="#b07a4c"/><path d="M26 132V80Q26 47 60 47Q94 47 94 80V132Z" fill="#4a2f1c"/><path d="M34 132V84Q34 56 60 55Q86 56 86 84V132Z" fill="#3a2414"/><path d="M4 64L60 16L116 64" stroke="#e5484d" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M4 64L60 16L116 64" stroke="#c23a3f" stroke-width="3" stroke-dasharray="2 9" fill="none"/>',
    front: '<rect x="12" y="119" width="96" height="15" fill="#f2c98f"/><path d="M12 127H108" stroke="#d9a866" stroke-width="1.5"/><rect x="18" y="116" width="84" height="6" rx="3" fill="#b07a4c"/>',
  },
};

export const SNACKS: Snack[] = [
  {
    id: 'cookie',
    name: 'Cookie',
    price: 2,
    mood: 10,
    svg: '<circle cx="32" cy="32" r="20" fill="#d9a066"/><g fill="#6b4226"><circle cx="25" cy="26" r="3"/><circle cx="38" cy="30" r="3"/><circle cx="30" cy="40" r="2.6"/></g>',
  },
  {
    id: 'berries',
    name: 'Berries',
    price: 2,
    mood: 10,
    svg: '<g fill="#5a5cd6"><circle cx="24" cy="36" r="9"/><circle cx="40" cy="36" r="9"/><circle cx="32" cy="24" r="9"/></g><path d="M32 14l4-6" stroke="#3f9b5c" stroke-width="3" stroke-linecap="round"/>',
  },
  {
    id: 'ink',
    name: 'Ink bottle',
    price: 3,
    mood: 18,
    tag: 'Favourite',
    only: 'nib',
    svg: '<rect x="20" y="22" width="24" height="30" rx="6" fill="#2f3fd6"/><rect x="25" y="12" width="14" height="10" rx="2" fill="#23263a"/><path d="M26 34h12" stroke="#fff" stroke-opacity=".5" stroke-width="3" stroke-linecap="round"/>',
  },
  {
    id: 'tea',
    name: 'Warm tea',
    price: 5,
    mood: 25,
    svg: '<path d="M16 26h28v14a14 14 0 0 1-28 0z" fill="#f4f4f4" stroke="#c9cddb" stroke-width="2"/><path d="M44 30a6 6 0 0 1 0 10" stroke="#c9cddb" stroke-width="3" fill="none"/><path d="M24 20q3-5 0-10M34 20q3-5 0-10" stroke="#c9cddb" stroke-width="2" fill="none" stroke-linecap="round"/>',
  },
];

/** Bites or sips per snack (a meal lasts a minute) and how the food moves. */
export const MEAL: Record<string, { n: number; cls: string }> = {
  cookie: { n: 8, cls: '' },
  berries: { n: 8, cls: ' still' },
  ink: { n: 10, cls: ' still' },
  tea: { n: 6, cls: ' sip' },
};
export const MEAL_MS = 60_000;

export function mealSVG(id: string, st: number, sp: Species): string {
  const hands = `<ellipse cx="47" cy="98" rx="6" ry="7.5" fill="${sp.arm}"/><ellipse cx="73" cy="98" rx="6" ry="7.5" fill="${sp.arm}"/>`;
  const chomp =
    '<g class="mo"><ellipse cx="60" cy="82" rx="5" ry="4" fill="#1b1d2b"/></g><g class="mc"><path d="M54 81q6 5 12 0" stroke="#1b1d2b" stroke-width="2.4" fill="none" stroke-linecap="round"/></g>';
  if (id === 'cookie') {
    const u = `nibby-bite-${++uidN}`,
      A = [-90, -62, -118, -35, -145, -8, -172, -90],
      bites = A.slice(0, st)
        .map(
          (a: number, i: number) =>
            `<circle cx="${(60 + Math.cos((a * Math.PI) / 180) * 11).toFixed(1)}" cy="${(95 + Math.sin((a * Math.PI) / 180) * 11).toFixed(1)}" r="${i === 7 ? 9 : 5.5}" fill="#000"/>`,
        )
        .join('');
    return (
      chomp +
      `<g class="hold"><mask id="${u}"><rect x="40" y="80" width="40" height="30" fill="#fff"/>${bites}</mask><g mask="url(#${u})"><circle cx="60" cy="95" r="11" fill="#d9a066"/><circle cx="60" cy="95" r="11" fill="none" stroke="#c48a4f" stroke-width="1.2"/><g fill="#6b4226"><circle cx="55" cy="92" r="1.8"/><circle cx="64" cy="94" r="1.8"/><circle cx="58" cy="100" r="1.6"/><circle cx="66" cy="100" r="1.4"/></g></g>${hands}</g><g fill="#c48a4f"><circle class="crumb" cx="56" cy="88" r="1.2"/><circle class="crumb" cx="64" cy="89" r="1"/></g>`
    );
  }
  if (id === 'berries') {
    const P = [
        [52, 96],
        [58, 95],
        [64, 96],
        [69, 97],
        [55, 99],
        [61, 99],
        [66, 100],
        [50, 100],
      ],
      left = P.slice(0, 8 - st)
        .map(([x, y]: number[]) => `<circle cx="${x}" cy="${y}" r="3.3" fill="#5a5cd6"/><circle cx="${x - 1}" cy="${y - 1}" r=".9" fill="#fff" opacity=".6"/>`)
        .join('');
    return (
      chomp +
      `<g class="hold"><path d="M42 98q18 16 36 0z" fill="#3f9b5c"/><path d="M60 98v8" stroke="#2f7347" stroke-width="1.2"/>${left}${hands}</g><circle class="fly" cx="60" cy="93" r="3.3" fill="#5a5cd6"/>`
    );
  }
  if (id === 'ink') {
    const lvl = 17 * (1 - st / 10);
    return `<ellipse class="so" cx="60" cy="82" rx="2.6" ry="2.8" fill="#1b1d2b"/><g class="hold"><path d="M64 98L61.5 83" stroke="#ff7b8a" stroke-width="2.6" stroke-linecap="round"/><rect x="51" y="91" width="18" height="20" rx="5" fill="#dfe3ff" stroke="#9aa0b4" stroke-width="1.2"/><rect x="52.2" y="${(110 - lvl).toFixed(1)}" width="15.6" height="${lvl.toFixed(1)}" rx="4" fill="#2f3fd6"/><rect x="55" y="87" width="10" height="5" rx="1.5" fill="#23263a"/><g fill="#9fb0ff"><circle class="bub" cx="57" cy="106" r="1.1"/><circle class="bub" cx="62" cy="108" r=".9"/></g>${hands}</g>`;
  }
  const top = 92 + st * 1.6; /* tea */
  return (
    chomp +
    `<g class="hold"><path d="M50 90h20v9a10 10 0 0 1-20 0z" fill="#f4f4f4" stroke="#9aa0b4" stroke-width="1.5"/><path d="M70 93a4 4 0 0 1 0 8" stroke="#9aa0b4" stroke-width="2" fill="none"/>${st < 6 ? `<ellipse cx="60" cy="${top.toFixed(1)}" rx="${(9.4 - st * 0.5).toFixed(1)}" ry="1.6" fill="#b7703a"/>` : ''}<g stroke="#c9cddb" stroke-width="1.5" fill="none" stroke-linecap="round"><path class="steam" d="M56 87q2-3 0-6"/><path class="steam" d="M63 87q2-3 0-6"/></g>${hands}</g>`
  );
}

export function petSVG(o: PetLook): string {
  const sp = SPECIES[o.species as SpeciesId] ?? SPECIES.nib,
    pl = PLAT[o.plat] ?? PLAT.float,
    dy = sp.top - 34;
  const gid = `nibby-g${++uidN}`;
  const hat = o.acc.hat && ACC[o.acc.hat] ? `<g class="acc" transform="translate(0 ${o.acc.hat === 'flower' ? dy * 0.6 : dy})">${ACC[o.acc.hat].svg}</g>` : '';
  const face = o.acc.face && ACC[o.acc.face] ? ACC[o.acc.face].svg : '';
  const neck = o.acc.neck && ACC[o.acc.neck] ? ACC[o.acc.neck].svg : '';
  return `<g class="pet-root">${pl.back}
 ${o.plat === 'float' || !o.plat ? '<ellipse class="shadow" cx="60" cy="130" rx="24" ry="4" fill="currentColor" opacity=".14"/>' : ''}
 <g transform="translate(0 ${pl.dy})"><g class="bobber"><g class="breath">
  ${sp.back}<g class="body">${sp.body.split('__GID__').join(gid)}</g>
  <g class="arms"><ellipse class="arm-l" cx="29" cy="84" rx="6" ry="9" fill="${sp.arm}"/><ellipse class="arm-r" cx="91" cy="84" rx="6" ry="9" fill="${sp.arm}"/></g>
  <g class="face">
   <g class="eyes-open"><ellipse cx="48" cy="66" rx="7" ry="8.4" fill="#fff"/><ellipse cx="72" cy="66" rx="7" ry="8.4" fill="#fff"/>
    <g class="pupils"><circle cx="48" cy="67" r="3.9" fill="#1b1d2b"/><circle cx="72" cy="67" r="3.9" fill="#1b1d2b"/><circle cx="49.4" cy="65.4" r="1.3" fill="#fff"/><circle cx="73.4" cy="65.4" r="1.3" fill="#fff"/></g>
    <rect class="lid" x="40" y="57" width="16" height="18" rx="7" fill="${sp.lid}"/><rect class="lid" x="64" y="57" width="16" height="18" rx="7" fill="${sp.lid}"/></g>
   <g class="alt eyes-shut" stroke="#1b1d2b" stroke-width="2.4" fill="none" stroke-linecap="round"><path d="M42 67q6 5 12 0M66 67q6 5 12 0"/></g>
   <g class="alt eyes-happy" stroke="#1b1d2b" stroke-width="2.6" fill="none" stroke-linecap="round"><path d="M42 69q6-8 12 0M66 69q6-8 12 0"/></g>
   <g class="brow" stroke="#1b1d2b" stroke-width="2.4" stroke-linecap="round"><path class="brow-l" d="M42 55h11"/><path class="brow-r" d="M67 55h11"/></g>
   <ellipse cx="39" cy="77" rx="5" ry="3" fill="#ff8fa3" opacity=".55"/><ellipse cx="81" cy="77" rx="5" ry="3" fill="#ff8fa3" opacity=".55"/>
   <g stroke="#1b1d2b" stroke-width="2.4" fill="none" stroke-linecap="round">
    <path class="m m-smile" d="M53 80q7 7 14 0"/><path class="m m-flat" d="M54 82h12"/><path class="m m-frown" d="M54 84q6-5 12 0"/>
    <path class="m m-wobble" d="M52 83q2-3 4 0t4 0 4 0 4 0"/><path class="m m-smirk" d="M54 82q8 4 13-2"/></g>
   <ellipse class="m m-o" cx="60" cy="82" rx="3" ry="3.6" fill="#1b1d2b"/>
   <ellipse class="m m-yawn" cx="60" cy="82" rx="5" ry="6.5" fill="#1b1d2b"/>
   <ellipse class="m m-chomp" cx="60" cy="82" rx="5" ry="4" fill="#1b1d2b"/>
   <g class="m m-grin"><path d="M50 79q10 13 20 0z" fill="#1b1d2b"/><path d="M55 84q5 4 10 0" fill="#ff7b8a"/></g>
   <g class="m m-tongue"><path d="M53 80q7 7 14 0" stroke="#1b1d2b" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M63 83q3 5 6 0" fill="#ff7b8a"/></g>
  </g>
  ${sp.over || ''}${neck}${face}${hat}
  <g class="prop p-pen"><path d="M94 92L104 70" stroke="#23263a" stroke-width="4" stroke-linecap="round"/><path d="M104 70l2-5" stroke="#f6c453" stroke-width="4" stroke-linecap="round"/></g>
  <g class="prop p-brush"><path d="M94 92L108 72" stroke="#b07a4c" stroke-width="3.4" stroke-linecap="round"/><path d="M108 72l4-6" stroke="#2f3fd6" stroke-width="6" stroke-linecap="round"/></g>
  <g class="prop p-read" stroke="#23263a" stroke-width="2" fill="rgba(255,255,255,.2)"><path d="M40 68h16a8 6 0 0 1-16 0zM64 68h16a8 6 0 0 1-16 0z"/><path d="M56 68h8" fill="none"/></g>
  <g class="prop p-band"><rect x="30" y="${sp.top + 18}" width="60" height="7" rx="3.5" fill="#e5484d"/><path d="M88 ${sp.top + 21}l10-4v10z" fill="#e5484d"/></g>
  <g class="prop p-shades"><path d="M38 61h20l-2 9q-8 4-16 0zM62 61h20l-2 9q-8 4-16 0z" fill="#111"/><path d="M58 63h4" stroke="#111" stroke-width="2"/><path d="M42 63l5 3" stroke="#fff" stroke-opacity=".5" stroke-width="1.5"/></g>
  <g class="prop p-glass"><circle cx="84" cy="74" r="9" fill="rgba(160,210,255,.35)" stroke="#23263a" stroke-width="3"/><path d="M90 81l9 9" stroke="#23263a" stroke-width="4" stroke-linecap="round"/></g>
  <g class="prop p-scissors"><g class="bl"><path d="M92 86l16-8" stroke="#9aa0b4" stroke-width="3" stroke-linecap="round"/></g><path d="M92 86l16 4" stroke="#9aa0b4" stroke-width="3" stroke-linecap="round"/><circle cx="90" cy="82" r="3.5" fill="none" stroke="#e5484d" stroke-width="2.5"/><circle cx="90" cy="91" r="3.5" fill="none" stroke="#e5484d" stroke-width="2.5"/></g>
  <g class="prop p-book"><path d="M31 87l29 4 29-4v22l-29 4-29-4z" fill="#e0703a"/><path d="M35 87q13-3 25 3v19q-12-5-25-3z" fill="#fffdf6" stroke="#d8d2c2" stroke-width=".8"/><path d="M85 87q-13-3-25 3v19q12-5 25-3z" fill="#fffdf6" stroke="#d8d2c2" stroke-width=".8"/><path d="M39 92q8-1.5 17 2M39 96q8-1.5 17 2M39 100q8-1.5 17 2M64 94q8-3.5 17-2M64 98q8-3.5 17-2M64 102q8-3.5 17-2" stroke="#c9cddb" stroke-width="1.1" stroke-linecap="round" fill="none"/><path class="flip" d="M85 87q-13-3-25 3v19q12-5 25-3z" fill="#f3efe2" stroke="#d8d2c2" stroke-width=".8"/><ellipse cx="32" cy="100" rx="5.5" ry="7" fill="${sp.arm}"/><ellipse cx="88" cy="100" rx="5.5" ry="7" fill="${sp.arm}"/></g>
  <g class="prop p-tea"><path d="M88 84h14v7a7 7 0 0 1-14 0z" fill="#f4f4f4" stroke="#9aa0b4" stroke-width="1.5"/><path d="M93 80q2-3 0-6" stroke="#9aa0b4" stroke-width="1.5" fill="none"/></g>
  ${o.meal ? `<g class="prop p-meal${MEAL[o.meal.id].cls}" style="--cy:${60 / MEAL[o.meal.id].n}s">${mealSVG(o.meal.id, o.meal.stage, sp)}</g>` : ''}
 </g></g>
 ${pl.front}
 <g class="fx fx-z" fill="#7b85b8" font-family="Fredoka, sans-serif" font-weight="600"><text x="84" y="40" font-size="12">z</text><text x="92" y="30" font-size="15">z</text><text x="100" y="18" font-size="18">Z</text></g>
 <g class="fx fx-spark" fill="#f6c453"><path d="M22 34l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/><path d="M98 26l1.6 4.4 4.4 1.6-4.4 1.6-1.6 4.4-1.6-4.4-4.4-1.6 4.4-1.6z"/><path d="M102 70l1.4 3.6 3.6 1.4-3.6 1.4-1.4 3.6-1.4-3.6-3.6-1.4 3.6-1.4z"/></g>
 <g class="fx fx-sweat"><path d="M86 50c3 4 4 6 4 8a4 4 0 0 1-8 0c0-2 1-4 4-8z" fill="#7cc4ff"/></g>
 <g class="fx fx-taps" stroke="#7b85b8" stroke-width="2" stroke-linecap="round"><path d="M104 60l4-4M108 68h6"/></g>
 <g class="fx fx-win"><rect x="94" y="30" width="20" height="15" rx="3" fill="#fff" stroke="#7b85b8" stroke-width="1.6"/><path d="M94 35h20" stroke="#7b85b8" stroke-width="1.6"/><path d="M98 39h10M98 42h7" stroke="#c9cddb" stroke-width="1.4" stroke-linecap="round"/></g>
 <g class="fx fx-heart" fill="#ff6b81"><path d="M88 46c0-3 4-4 5-1 1-3 5-2 5 1 0 3-5 6-5 6s-5-3-5-6z"/></g>
 </g>`;
}
