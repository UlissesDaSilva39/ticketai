"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Cookie } from "lucide-react";
import { OPEN_SETTINGS_EVENT, saveConsent, useConsent, type Consent } from "@/lib/consent";

/** Asks once which cookies to allow; reopened from "Cookie settings" in the footer. */
export default function CookieBanner() {
  const current = useConsent();
  const [reopened, setReopened] = useState(false);

  useEffect(() => {
    const reopen = () => setReopened(true);
    window.addEventListener(OPEN_SETTINGS_EVENT, reopen);
    return () => window.removeEventListener(OPEN_SETTINGS_EVENT, reopen);
  }, []);

  // Shown until a choice is made (never during the server render), or when reopened.
  const open = reopened || current === null;
  if (!open) return null;
  const choose = (c: Consent) => {
    saveConsent(c);
    setReopened(false);
  };

  return (
    <div role="dialog" aria-modal="false" aria-labelledby="cookie-title" className="fixed inset-x-0 bottom-0 z-[60] p-3 sm:p-4">
      <div className="mx-auto max-w-3xl rounded-2xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-2xl p-5 sm:flex sm:items-center sm:gap-5">
        <div className="flex gap-3 flex-1">
          <span className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400 grid place-items-center flex-none" aria-hidden="true">
            <Cookie className="w-5 h-5" />
          </span>
          <div>
            <p id="cookie-title" className="font-bold text-gray-900 dark:text-white">Cookies on GRID</p>
            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
              We use essential cookies to keep you logged in and the site secure. With your OK, music and video players (YouTube, Twitch, Spotify, SoundCloud) can set their own cookies. No advertising trackers.{" "}
              <Link href="/cookies" className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline">Cookie Policy</Link>
            </p>
            {current && <p className="text-xs text-gray-500 mt-1">Current choice: {current === "all" ? "all cookies" : "essential only"}.</p>}
          </div>
        </div>
        <div className="flex gap-2 mt-4 sm:mt-0 flex-none">
          <button type="button" onClick={() => choose("essential")} className="flex-1 sm:flex-none px-4 py-2.5 rounded-full text-sm font-bold border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-200 hover:border-emerald-500">
            Essential only
          </button>
          <button type="button" onClick={() => choose("all")} className="flex-1 sm:flex-none px-4 py-2.5 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700">
            Accept all
          </button>
        </div>
      </div>
    </div>
  );
}
