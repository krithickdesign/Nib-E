import { petSignal } from '../nibby/signals';

export type ToastKind = 'info' | 'error' | 'ok';

export function toast(message: string, kind: ToastKind = 'info', ms = 4200): void {
  if (kind === 'error') petSignal('error');
  const host = document.getElementById('toasts');
  if (!host) return;
  const el = document.createElement('div');
  el.className = `toast toast-${kind}`;
  el.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  el.textContent = message;
  host.append(el);
  requestAnimationFrame(() => el.classList.add('in'));
  setTimeout(() => {
    el.classList.remove('in');
    setTimeout(() => el.remove(), 250);
  }, ms);
}
