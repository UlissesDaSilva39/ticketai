"use client";
import { useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import CoffeeDialog from "./CoffeeDialog";
import { COFFEES, DEFAULT_COFFEE, ENGAGED_EVENT, NUDGE_AUTO_HIDE_MS, coffeeLabel, cups, markShown, markSupported, readNudge, shouldNudge, writeNudge, type Engaged } from "@/lib/coffee";
import { HOST_SHARE, formatGbp } from "@/lib/live/catalog";

/**
 * A small thank-you card after you like or reply to someone's post: "Enjoying Maya's posts? Buy Maya a coffee."
 * Gentle by design: once a week per creator, at most 2 a day, never after you just supported them,
 * hides by itself, and "Don't show these" turns it off for good.
 */
export default function CoffeeNudge({ viewerId }: { viewerId: string | null }) {
  const [n, setN] = useState<Engaged | null>(null);
  const [coins, setCoins] = useState<number>(DEFAULT_COFFEE);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ need: boolean } | null>(null);
  const hold = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hide = () => { if (timer.current) clearTimeout(timer.current); setN(null); setDone(null); setErr(null); };
  const autoHide = (ms = NUDGE_AUTO_HIDE_MS) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { if (!hold.current) setN(null); }, ms);
  };

  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<Engaged>).detail;
      if (!d?.creatorId) return;
      const s = readNudge();
      if (!shouldNudge(s, d.creatorId, viewerId)) return;
      writeNudge(markShown(s, d.creatorId));
      // A moment after the like, so it doesn't feel jumpy.
      setTimeout(() => { setCoins(DEFAULT_COFFEE); setDone(null); setErr(null); setN(d); autoHide(); }, 900);
    };
    window.addEventListener(ENGAGED_EVENT, on);
    return () => { window.removeEventListener(ENGAGED_EVENT, on); if (timer.current) clearTimeout(timer.current); };
  }, [viewerId]);

  async function send() {
    if (!n) return;
    setBusy(true); setErr(null);
    const r = await fetch("/api/tips", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ targetType: "post", targetId: n.postId, coins }) }).catch(() => null);
    const d = await r?.json().catch(() => ({}));
    setBusy(false);
    if (r?.ok) {
      writeNudge(markSupported(readNudge(), n.creatorId));
      setDone(`Thank you! ${n.creatorName.split(" ")[0]} gets ${formatGbp(Math.floor(coins * HOST_SHARE))} ☕`);
      hold.current = false;
      autoHide(3500);
    } else if (d?.code === "insufficient_coins" || r?.status === 402) setDialog({ need: true });
    else setErr(d?.error || "Couldn't send the coffee. Try again.");
  }
  function never() {
    writeNudge({ ...readNudge(), never: true });
    hide();
  }

  if (!n) return null;
  const first = n.creatorName.split(" ")[0] || n.creatorName;
  return (
    <>
      <div role="dialog" aria-label={`Buy ${first} a coffee`} className="fixed z-50 bottom-4 right-4 left-4 sm:left-auto sm:w-[360px] bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-xl p-4 animate-[fadeIn_.2s_ease-out]"
        onMouseEnter={() => { hold.current = true; }} onMouseLeave={() => { hold.current = false; autoHide(5000); }} onFocus={() => { hold.current = true; }} data-testid="coffee-nudge">
        <button type="button" onClick={hide} aria-label="Close" className="absolute top-3 right-3 text-gray-400 hover:text-gray-600"><X className="w-4 h-4" /></button>
        {done ? (
          <p role="status" className="text-sm font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5 pr-6"><Check className="w-4 h-4" aria-hidden="true" />{done}</p>
        ) : (
          <>
            <p className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2 pr-6">
              {n.avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={n.avatar} alt="" className="w-8 h-8 rounded-full object-cover" />
              ) : <span className="w-8 h-8 rounded-full bg-emerald-700 text-white grid place-items-center text-xs" aria-hidden="true">{first.slice(0, 2).toUpperCase()}</span>}
              Enjoying {first}&apos;s posts?
            </p>
            <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">Buy {first} a coffee. 70% goes straight to them.</p>
            <div className="grid grid-cols-3 gap-2 mt-3" role="radiogroup" aria-label="Coffee size">
              {COFFEES.map((c) => (
                <button key={c.coins} type="button" role="radio" aria-checked={coins === c.coins} onClick={() => setCoins(c.coins)} className={`text-center text-sm font-bold rounded-lg border py-2 ${coins === c.coins ? "border-amber-400 bg-amber-50 dark:bg-amber-900/20 text-amber-900 dark:text-amber-300" : "border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300"}`}>{cups(c.coins)} {c.label}</button>
              ))}
            </div>
            {err && <p role="alert" className="mt-2 text-xs text-red-600">{err}</p>}
            <div className="flex items-center gap-2 mt-3">
              <button type="button" onClick={send} disabled={busy} className="flex-1 text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-full py-2 disabled:opacity-60" data-testid="nudge-send">{busy ? "Sending…" : `Send ${coffeeLabel(coins)} coffee`}</button>
              <button type="button" onClick={hide} className="text-xs font-semibold text-gray-500 hover:text-gray-700 px-2">Not now</button>
            </div>
            <p className="text-[10px] text-gray-400 mt-2">Paid with GRID coins · <button type="button" onClick={never} className="underline hover:text-gray-600" data-testid="nudge-never">Don&apos;t show these</button></p>
          </>
        )}
      </div>
      {dialog && <CoffeeDialog open onClose={() => { setDialog(null); hide(); }} creatorId={n.creatorId} creatorName={n.creatorName} targetType="post" targetId={n.postId} initialCoins={coins} startNeedCoins={dialog.need} />}
    </>
  );
}
