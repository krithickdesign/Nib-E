// Where Nib-E runs: the desktop app (Tauri) or a browser.
// The desktop app exposes a small, fixed set of commands (src-tauri/src/lib.rs).
// Nothing here reaches the network.

interface TauriWindow {
  minimize(): Promise<void>;
  toggleMaximize(): Promise<void>;
  isMaximized(): Promise<boolean>;
  onResized(fn: () => void): Promise<() => void>;
}

interface TauriGlobal {
  core: { invoke<T>(cmd: string, args?: unknown, opts?: { headers?: Record<string, string> }): Promise<T> };
  event: { listen<T>(name: string, fn: (e: { payload: T }) => void): Promise<() => void> };
  window?: { getCurrentWindow(): TauriWindow };
}

declare global {
  interface Window {
    __TAURI__?: TauriGlobal;
  }
}

export function isDesktop(): boolean {
  return !!window.__TAURI__?.core;
}

export function invoke<T>(cmd: string, args?: unknown, opts?: { headers?: Record<string, string> }): Promise<T> {
  const t = window.__TAURI__;
  if (!t) return Promise.reject(new Error('Only available in the desktop app.'));
  return t.core.invoke<T>(cmd, args, opts);
}

/** Listens to a desktop app event. Resolves once the listener is in place (so no event is missed). */
export function listen<T>(name: string, fn: (payload: T) => void): Promise<() => void> {
  return window.__TAURI__?.event.listen<T>(name, (e) => fn(e.payload)) ?? Promise.resolve(() => undefined);
}

/** This desktop window (minimise, maximise), or null in a browser. */
export function appWindow(): TauriWindow | null {
  return window.__TAURI__?.window?.getCurrentWindow() ?? null;
}

/** macOS keeps its own window buttons (drawn over Nib-E's bar); other systems get Nib-E's. */
export function isMac(): boolean {
  return /Mac/i.test(navigator.platform || navigator.userAgent);
}

export function inFrame(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}
