// What Nib-E tells Nibby: only that something happened, never what. Nibby
// listens only while it is on; with Nibby off these calls do nothing.
export type PetSignal = 'saved' | 'signed' | 'error' | 'ocr-start' | 'ocr-end' | 'split' | 'picker-open' | 'picker-close';

const listeners = new Set<(s: PetSignal) => void>();

export function petSignal(s: PetSignal): void {
  for (const fn of listeners) fn(s);
}

export function onPetSignal(fn: (s: PetSignal) => void): void {
  listeners.add(fn);
}
