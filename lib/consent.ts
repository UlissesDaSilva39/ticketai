"use client";

// Cookie consent (UK GDPR / PECR). Essential cookies (login, security, your
// settings) are always on. "all" also allows third-party players (YouTube,
// Twitch, Spotify, SoundCloud), which set their own cookies.
import { useSyncExternalStore } from "react";

export type Consent = "all" | "essential";
const COOKIE = "grid_consent";
const EVENT = "grid-consent-changed";
export const OPEN_SETTINGS_EVENT = "grid-open-cookie-settings";

export function readConsent(): Consent | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(/(?:^|;\s*)grid_consent=(all|essential)/);
  return (m?.[1] as Consent) ?? null;
}

export function saveConsent(c: Consent) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${COOKIE}=${c}; Max-Age=${60 * 60 * 24 * 365}; Path=/; SameSite=Lax${secure}`;
  window.dispatchEvent(new CustomEvent(EVENT, { detail: c }));
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}

/**
 * Current choice, kept in sync across components: "all" | "essential",
 * null = not chosen yet, undefined = not known yet (server render).
 */
export function useConsent(): Consent | null | undefined {
  return useSyncExternalStore(subscribe, readConsent, () => undefined);
}

export const openCookieSettings = () => window.dispatchEvent(new Event(OPEN_SETTINGS_EVENT));

export function providerName(src: string): string {
  if (/youtube/.test(src)) return "YouTube";
  if (/twitch/.test(src)) return "Twitch";
  if (/spotify/.test(src)) return "Spotify";
  if (/soundcloud/.test(src)) return "SoundCloud";
  return "this player";
}
