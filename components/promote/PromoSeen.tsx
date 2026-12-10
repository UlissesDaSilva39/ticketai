"use client";
import { useEffect, useRef } from "react";

// Counts real views and clicks on boosted items, so Boost results are honest:
// a view is the card being at least half on screen for a second; a click is a click on the card.
// Put <PromoSeen kind="post" id={...} /> inside the card, next to its "Promoted" label.
type Ev = { kind: string; id: string; type: "view" | "click" };
const queue: Ev[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
const sentToday = new Set<string>();

function flush() {
  timer = null;
  if (!queue.length) return;
  const events = queue.splice(0, 30);
  const body = JSON.stringify({ events });
  try {
    if (navigator.sendBeacon) navigator.sendBeacon("/api/promote/event", new Blob([body], { type: "application/json" }));
    else void fetch("/api/promote/event", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true });
  } catch {
    /* counting is best effort */
  }
  if (queue.length) timer = setTimeout(flush, 1500);
}

function push(e: Ev) {
  const key = `${e.type}:${e.kind}:${e.id}`;
  if (sentToday.has(key)) return;
  sentToday.add(key);
  queue.push(e);
  if (!timer) timer = setTimeout(flush, e.type === "click" ? 0 : 1500);
}

export default function PromoSeen({ kind, id }: { kind: string; id: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current?.closest("[data-promo-card], article, li, a") ?? ref.current?.parentElement;
    if (!el || !id) return;
    let shownAt = 0;
    let done = false;
    const io =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            ([entry]) => {
              if (done) return;
              if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
                shownAt = Date.now();
                setTimeout(() => {
                  if (!done && shownAt && Date.now() - shownAt >= 1000) {
                    done = true;
                    push({ kind, id, type: "view" });
                  }
                }, 1000);
              } else shownAt = 0;
            },
            { threshold: [0, 0.5, 1] }
          )
        : null;
    io?.observe(el);
    const onClick = () => push({ kind, id, type: "click" });
    el.addEventListener("click", onClick, { capture: true });
    return () => {
      io?.disconnect();
      el.removeEventListener("click", onClick, { capture: true });
    };
  }, [kind, id]);
  return <span ref={ref} hidden aria-hidden="true" data-promo-seen={`${kind}:${id}`} />;
}
