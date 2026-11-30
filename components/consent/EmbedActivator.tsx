"use client";

import { useEffect, useRef } from "react";
import { providerName, useConsent } from "@/lib/consent";

/**
 * For HTML we render ourselves (articles): players are output with data-grid-src
 * and no src. This turns them on when cookies are allowed, or shows a
 * "Load YouTube" button that loads just that one.
 */
export default function EmbedActivator({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const consent = useConsent();

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    root.querySelectorAll<HTMLIFrameElement>("iframe[data-grid-src]").forEach((f) => {
      const src = f.dataset.gridSrc!;
      if (!/^https:\/\/(open\.spotify\.com|www\.youtube-nocookie\.com|www\.youtube\.com|w\.soundcloud\.com|player\.twitch\.tv)\//.test(src)) return;
      const load = () => {
        f.src = src;
        f.previousElementSibling?.classList.contains("grid-embed-gate") && f.previousElementSibling.remove();
        f.style.display = "";
      };
      if (consent === "all") return load();
      if (f.src || f.previousElementSibling?.classList.contains("grid-embed-gate")) return;
      f.style.display = "none";
      const gate = document.createElement("div");
      gate.className = "grid-embed-gate flex flex-col items-center justify-center gap-2 rounded-xl bg-zinc-900 text-white p-6 text-center";
      gate.style.minHeight = `${Math.min(Number(f.getAttribute("height")) || 160, 352)}px`;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-sm font-bold";
      btn.textContent = `▶ Load ${providerName(src)}`;
      btn.addEventListener("click", load);
      const note = document.createElement("p");
      note.className = "text-xs text-white/70";
      note.textContent = `${providerName(src)} may set cookies.`;
      gate.append(btn, note);
      f.before(gate);
    });
  }, [consent]);

  return <div ref={ref}>{children}</div>;
}
