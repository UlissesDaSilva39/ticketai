"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Coffee, X } from "lucide-react";
import HelpLink from "@/components/help/HelpLink";
import { CoinIcon } from "@/components/live/icons";
import { COIN_PACKS, HOST_SHARE, formatGbp } from "@/lib/live/catalog";
import { COFFEES, DEFAULT_COFFEE, coffeeLabel, cups, markSupported, readNudge, writeNudge } from "@/lib/coffee";

/** "Buy <name> a coffee": a GRID coins tip in friendly amounts. The creator keeps 70%. */
export default function CoffeeDialog({ open, onClose, creatorId, creatorName, targetType, targetId, initialCoins = DEFAULT_COFFEE, startNeedCoins = false }: {
  open: boolean; onClose: () => void; creatorId: string; creatorName: string; targetType: "post" | "profile"; targetId: string; initialCoins?: number; startNeedCoins?: boolean;
}) {
  const first = creatorName.split(" ")[0] || creatorName;
  const [amount, setAmount] = useState(initialCoins);
  const [balance, setBalance] = useState<number | null>(null);
  const [needCoins, setNeedCoins] = useState(startNeedCoins);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const router = useRouter();

  const load = useCallback(async () => {
    const r = await fetch("/api/coins", { cache: "no-store" }).catch(() => null);
    if (r?.status === 401) return router.push(`/login?redirect=${encodeURIComponent(window.location.pathname)}`);
    const d = await r?.json().catch(() => ({}));
    setBalance(d?.balance ?? 0);
  }, [router]);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => { setAmount(initialCoins); setNeedCoins(startNeedCoins); setMsg(null); void load(); }, 0);
    return () => clearTimeout(t);
  }, [open, initialCoins, startNeedCoins, load]);

  async function send() {
    if (balance !== null && balance < amount) return setNeedCoins(true);
    setBusy("send");
    const r = await fetch("/api/tips", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ targetType, targetId, coins: amount }) }).catch(() => null);
    const d = await r?.json().catch(() => ({}));
    setBusy("");
    if (r?.ok) {
      setBalance(d.balance);
      writeNudge(markSupported(readNudge(), creatorId));
      setMsg({ ok: true, text: `Thank you! ${first} gets ${formatGbp(Math.floor(amount * HOST_SHARE))} ☕` });
    } else if (d?.code === "insufficient_coins") setNeedCoins(true);
    else setMsg({ ok: false, text: d?.error || "Couldn't send the coffee. Try again." });
  }
  async function buy(packId: string) {
    setBusy(packId);
    const r = await fetch("/api/coins/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ packId, returnTo: window.location.pathname }) }).catch(() => null);
    const d = await r?.json().catch(() => ({}));
    if (r?.ok && d?.url) return void window.location.assign(d.url);
    setBusy("");
    setMsg({ ok: false, text: d?.error || "Couldn't start checkout." });
  }
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="coffee-title" onKeyDown={(e) => e.key === "Escape" && onClose()} onClick={(e) => e.target === e.currentTarget && onClose()} data-testid="coffee-dialog">
      <div className="bg-white dark:bg-zinc-900 w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl p-6 text-left">
        <div className="flex items-start justify-between gap-4">
          <h2 id="coffee-title" className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2"><Coffee className="w-5 h-5 text-amber-600" aria-hidden="true" />Buy {first} a coffee</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1 rounded-full text-gray-500 hover:bg-gray-100 dark:hover:bg-zinc-800"><X className="w-5 h-5" aria-hidden="true" /></button>
        </div>
        <p className="text-sm text-gray-500 mt-1 inline-flex items-center gap-1.5">Your balance: <CoinIcon className="w-4 h-4" /> {balance === null ? "…" : balance.toLocaleString("en-GB")}</p>
        {!needCoins ? (
          <>
            <div className="grid grid-cols-3 gap-2 mt-4" role="radiogroup" aria-label="Coffee size">
              {COFFEES.map((c) => (
                <button key={c.coins} type="button" role="radio" aria-checked={amount === c.coins} onClick={() => setAmount(c.coins)} className={`py-2.5 rounded-xl text-sm font-bold border-2 transition-colors ${amount === c.coins ? "border-amber-400 bg-amber-50 dark:bg-amber-900/20 text-amber-900 dark:text-amber-300" : "border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300"}`}>
                  {cups(c.coins)} {c.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-gray-500 mt-2">{amount.toLocaleString("en-GB")} coins · {first} receives {formatGbp(Math.floor(amount * HOST_SHARE))}</p>
            {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-3 text-sm font-semibold flex items-center gap-1.5 ${msg.ok ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400"}`}>{msg.ok && <Check className="w-4 h-4" aria-hidden="true" />} {msg.text}</p>}
            {msg?.ok ? (
              <button type="button" onClick={onClose} className="mt-4 w-full py-3 rounded-full font-bold border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300">Done</button>
            ) : (
              <button type="button" disabled={!!busy} onClick={send} className="mt-4 w-full py-3 rounded-full font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 inline-flex items-center justify-center gap-2" data-testid="coffee-send">
                <Coffee className="w-5 h-5" aria-hidden="true" /> {busy === "send" ? "Sending…" : `Send ${coffeeLabel(amount)} coffee`}
              </button>
            )}
          </>
        ) : (
          <>
            <p className="text-sm font-semibold text-gray-900 dark:text-white mt-4">Get coins to send this coffee <HelpLink id="coins" label="About coins" className="ml-1 font-normal" /></p>
            <ul className="mt-2 space-y-2">
              {COIN_PACKS.slice(0, 4).map((p) => (
                <li key={p.id}>
                  <button type="button" disabled={!!busy} onClick={() => buy(p.id)} className={`w-full flex items-center justify-between gap-3 p-3 rounded-xl border-2 hover:border-emerald-500 disabled:opacity-60 ${p.label === "Most popular" ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20" : "border-gray-200 dark:border-zinc-700"}`}>
                    <span className="flex items-center gap-2 font-bold text-gray-900 dark:text-white"><CoinIcon className="w-5 h-5" /> {p.coins.toLocaleString("en-GB")}</span>
                    <span className="px-3 py-1 rounded-full text-sm font-bold text-white bg-emerald-600">{busy === p.id ? "…" : formatGbp(p.pence)}</span>
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" onClick={() => setNeedCoins(false)} className="mt-3 text-sm font-semibold text-gray-600 dark:text-gray-400 hover:underline">Back</button>
          </>
        )}
      </div>
    </div>
  );
}
