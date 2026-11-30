"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ExternalLink, Info, X } from "lucide-react";
import { faqItem } from "@/lib/faq";

/**
 * Small "How does this work?" link next to payment and booking buttons.
 * Opens a short plain-English answer, with a link to the full FAQ answer.
 */
export default function HelpLink({ id, label, className = "", dark = false }: { id: string; label?: string; className?: string; dark?: boolean }) {
  const item = faqItem(id);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number }>({ left: 8 });
  const ref = useRef<HTMLSpanElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onScroll = () => setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [open]);

  if (!item) return null;
  const text = item.summary ?? item.a[0];
  return (
    <span ref={ref} className={`relative inline-block text-left ${className}`}>
      <button
        type="button"
        onClick={(e) => {
          // Keep the popup fully on screen (it can sit inside cards that clip overflow).
          const r = e.currentTarget.getBoundingClientRect();
          const w = Math.min(288, window.innerWidth - 16);
          const left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
          setPos(window.innerHeight - r.bottom < 240 && r.top > 240 ? { left, bottom: window.innerHeight - r.top + 8 } : { left, top: r.bottom + 8 });
          setOpen((o) => !o);
        }}
        aria-expanded={open}
        aria-controls={panelId}
        className={`inline-flex items-center gap-1 text-xs font-semibold underline-offset-2 hover:underline ${dark ? "text-emerald-200" : "text-emerald-700 dark:text-emerald-400"}`}
      >
        <Info className="w-3.5 h-3.5" aria-hidden="true" /> {label ?? item.q}
      </button>
      {open && (
        <span id={panelId} role="note" style={pos} className="fixed z-50 w-72 max-w-[calc(100vw-16px)] rounded-xl border border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 shadow-xl p-4 text-sm text-gray-700 dark:text-gray-300 block">
          <span className="flex items-start justify-between gap-2">
            <span className="font-bold text-gray-900 dark:text-white">{item.q}</span>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="p-0.5 rounded text-gray-400 hover:text-gray-700"><X className="w-4 h-4" aria-hidden="true" /></button>
          </span>
          <span className="block mt-1.5 leading-6">{text}</span>
          <a href={`/faq#${item.id}`} target="_blank" rel="noopener" className="mt-2 inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 hover:underline">
            Read the full answer <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </span>
      )}
    </span>
  );
}
