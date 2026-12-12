"use client";
import { useEffect } from "react";
import { INSTALL_READY, applyA11y, readA11y, type InstallEvent } from "@/lib/a11y";

/** Applies the member's accessibility choices on every page, and keeps the "install app" event for Settings. */
export default function GlobalPrefs() {
  useEffect(() => {
    applyA11y(readA11y());
    const onInstall = (e: Event) => {
      e.preventDefault();
      window.__gridInstall = e as InstallEvent;
      window.dispatchEvent(new Event(INSTALL_READY));
    };
    window.addEventListener("beforeinstallprompt", onInstall);
    return () => window.removeEventListener("beforeinstallprompt", onInstall);
  }, []);
  return null;
}
