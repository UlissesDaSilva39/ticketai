// Accessibility preferences, kept on this device. Applied to <html> as data attributes (see globals.css).
export type TextSize = "normal" | "large" | "larger";
export type A11y = { text: TextSize; reduceMotion: boolean; underlineLinks: boolean };
export const A11Y_KEY = "grid:a11y";
export const A11Y_EVENT = "grid-a11y-changed";
export const DEFAULT_A11Y: A11y = { text: "normal", reduceMotion: false, underlineLinks: false };

export function cleanA11y(v: unknown): A11y {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const text = o.text === "large" || o.text === "larger" ? o.text : "normal";
  return { text, reduceMotion: o.reduceMotion === true, underlineLinks: o.underlineLinks === true };
}
export function readA11y(): A11y {
  try { return cleanA11y(JSON.parse(window.localStorage.getItem(A11Y_KEY) || "{}")); } catch { return DEFAULT_A11Y; }
}
export function applyA11y(a: A11y) {
  const el = document.documentElement;
  if (a.text === "normal") el.removeAttribute("data-text"); else el.setAttribute("data-text", a.text);
  if (a.reduceMotion) el.setAttribute("data-motion", "reduce"); else el.removeAttribute("data-motion");
  if (a.underlineLinks) el.setAttribute("data-underline", "1"); else el.removeAttribute("data-underline");
}
export function saveA11y(a: A11y) {
  try { window.localStorage.setItem(A11Y_KEY, JSON.stringify(a)); } catch { /* storage blocked: applies until refresh */ }
  applyA11y(a);
  window.dispatchEvent(new Event(A11Y_EVENT));
}

// "Install GRID": the browser's install event is kept here so the Settings page can use it later.
export type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
export const INSTALL_READY = "grid-install-ready";
declare global { interface Window { __gridInstall?: InstallEvent | null } }
