// Who made Nib-E: shown in About and What's new.
// The desktop app has no internet of its own, so it asks the system browser to
// open these pages, and only these (the same list is in src-tauri/src/lib.rs).
import { invoke, isDesktop } from './platform/env';

export interface Credit {
  /** Key for the desktop app's link list. */
  id: string;
  name: string;
  url: string;
  /** What they did (English, short). */
  what?: string;
}

export const DEVELOPER: Credit = { id: 'developer', name: 'Krithick Ravi', url: 'https://www.krithick.com' };

/** People who contributed, oldest first. Add new contributors here and in lib.rs (CREDITS). */
export const CONTRIBUTORS: Credit[] = [{ id: 'tiagoanoliveira', name: 'Tiago (tiagoanoliveira)', url: 'https://github.com/tiagoanoliveira', what: 'Desktop fixes and ideas in 0.7.0' }];

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** A link to a credited person (opens in the browser, also from the desktop app). */
export function creditLink(c: Credit, text = c.name): string {
  return `<a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer" data-credit="${esc(c.id)}">${esc(text)}</a>`;
}

/** Desktop app: credit links open in the system browser. */
export function wireCreditLinks(): void {
  if (!isDesktop()) return;
  document.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest?.('a[data-credit]') as HTMLAnchorElement | null;
    if (!a) return;
    e.preventDefault();
    void invoke('open_credit', { id: a.dataset.credit }).catch(() => undefined);
  });
}
