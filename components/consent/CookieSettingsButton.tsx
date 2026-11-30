"use client";

import { openCookieSettings } from "@/lib/consent";

/** Re-opens the cookie choice (used in the footer and the Cookie Policy). */
export default function CookieSettingsButton({ className, children = "Cookie settings" }: { className?: string; children?: React.ReactNode }) {
  return (
    <button type="button" onClick={openCookieSettings} className={className}>
      {children}
    </button>
  );
}
