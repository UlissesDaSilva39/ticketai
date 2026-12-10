"use client";
import { useEffect, useState, type ReactNode } from "react";
import { Lock, RotateCcw } from "lucide-react";
import { openBillingPortal } from "@/lib/hooks/useProStatus";
import { refreshMe } from "@/lib/hooks/useMe";

type Card = {
  plan: "pro" | "premium";
  name: string;
  status: string | null;
  trialing: boolean;
  interval: "month" | "year" | null;
  amountPence: number | null;
  renewsAt: string | null;
  renews: boolean;
  lockUntil: string;
  refund: { amountPence: number; until: string } | null;
};

const day = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");
const pounds = (p: number) => `£${(p / 100).toFixed(2).replace(/\.00$/, "")}`;
const btn = "rounded-full border border-gray-300 dark:border-zinc-700 font-bold px-4 py-2 text-sm text-gray-900 dark:text-white hover:bg-gray-50 dark:hover:bg-zinc-800 disabled:opacity-50";

/**
 * "Your plan": price, renewal date, price lock and one-click "Don't renew".
 * Renders nothing for members without a paid subscription.
 */
export default function PlanCard({ askRenewOff = false, onChange, empty = null }: { askRenewOff?: boolean; onChange?: () => void; empty?: ReactNode }) {
  const [card, setCard] = useState<Card | null | undefined>(undefined);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/trust/plan", { credentials: "include" })
      .then((r) => (r.ok ? (r.json() as Promise<{ card?: Card | null }>) : {}))
      .catch(() => ({}) as { card?: Card | null })
      .then((d: { card?: Card | null }) => alive && setCard(d.card ?? null));
    return () => {
      alive = false;
    };
  }, []);

  async function act(action: "dont_renew" | "renew" | "refund") {
    setBusy(action);
    setMsg(null);
    const r = await fetch("/api/trust/plan", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy(null);
    if (!r || !r.ok) return setMsg({ ok: false, text: d.error || "Couldn't reach the server. Try again." });
    setCard(d.card ?? null);
    refreshMe();
    onChange?.();
    setMsg({
      ok: true,
      text:
        action === "refund"
          ? `Cancelled. ${pounds(d.refundedPence ?? 0)} is on its way back to your card (it usually shows in 5–10 days).`
          : action === "dont_renew"
            ? "Done. Your plan won't renew. You keep it until the end of the period."
            : "Renewal is back on.",
    });
  }

  async function portal(which: string) {
    setBusy(which);
    const err = await openBillingPortal();
    if (err) {
      setMsg({ ok: false, text: err });
      setBusy(null);
    }
  }

  if (card === undefined) return <div className="rounded-2xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 h-40 animate-pulse" aria-busy="true" />;
  if (!card) return <>{empty}</>;

  const price = card.amountPence !== null && card.interval ? `${pounds(card.amountPence)} a ${card.interval}` : null;
  const statusLabel = card.status === "past_due" ? "Payment failed" : card.trialing ? "Free trial" : card.renews ? "Active" : "Ends " + day(card.renewsAt);

  return (
    <div id="plan" className="rounded-2xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm p-5 text-left">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase text-emerald-700 dark:text-emerald-400">Your plan</p>
          <p className="text-xl font-bold text-gray-900 dark:text-white">
            {card.name}
            {price ? ` · ${price}` : ""}
          </p>
          <p className="text-sm text-gray-600 dark:text-zinc-400">
            {card.status === "past_due" ? (
              "Your last payment failed. Update your card to keep your plan."
            ) : card.trialing ? (
              card.renews ? (
                <>
                  Free until <b>{day(card.renewsAt)}</b>
                  {price ? `, then ${price}` : ""}. We&apos;ll remind you 3 days before.
                </>
              ) : (
                <>
                  Free until <b>{day(card.renewsAt)}</b>. It won&apos;t renew, so you won&apos;t be charged.
                </>
              )
            ) : card.renews ? (
              <>
                Renews on <b>{day(card.renewsAt)}</b>. We&apos;ll remind you 7 days before.
              </>
            ) : (
              <>
                Won&apos;t renew. You keep {card.plan === "premium" ? "Premium" : "Pro"} until <b>{day(card.renewsAt)}</b>, then move to Free.
              </>
            )}
          </p>
        </div>
        <span className={`shrink-0 rounded-full text-xs font-bold px-3 py-1.5 ${card.status === "past_due" ? "bg-red-50 text-red-700" : card.renews ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300" : "bg-gray-100 text-gray-700 dark:bg-zinc-800 dark:text-zinc-300"}`}>{statusLabel}</span>
      </div>

      <div className="mt-4 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-900/20 p-3 text-sm text-emerald-900 dark:text-emerald-200 flex gap-2">
        <Lock className="w-4 h-4 mt-0.5 shrink-0" />
        <span>
          <b>Your price is locked until {day(card.lockUntil)}.</b> Your {card.plan === "premium" ? "Premium" : "Pro"} price{price ? ` (${pounds(card.amountPence!)})` : ""} and selling fee won&apos;t change for you before then. Any change after that is announced 30 days ahead.
        </span>
      </div>

      {askRenewOff && card.renews && (
        <p role="status" className="mt-4 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-900 p-3 text-sm text-amber-900 dark:text-amber-200">
          Want to stop your plan renewing? Press <b>Don&apos;t renew</b> below. That&apos;s all.
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {card.renews ? (
          <button type="button" className={btn} disabled={!!busy} onClick={() => act("dont_renew")}>
            {busy === "dont_renew" ? "Saving…" : "Don't renew"}
          </button>
        ) : (
          <button type="button" className={btn} disabled={!!busy} onClick={() => act("renew")}>
            {busy === "renew" ? "Saving…" : "Turn renewal back on"}
          </button>
        )}
        <button type="button" className={btn} disabled={!!busy} onClick={() => portal("card")}>
          Update card
        </button>
        <button type="button" className={btn} disabled={!!busy} onClick={() => portal("invoices")}>
          Invoices
        </button>
      </div>
      <p className="mt-2 text-xs text-gray-500 dark:text-zinc-500">
        {card.renews
          ? `Don't renew: you keep your plan until ${day(card.renewsAt)}, then move to Free. You can switch renewal back on any time before then.`
          : "You can switch renewal back on any time before your plan ends."}{" "}
        Yearly plans: cancel within 14 days of being charged for a full refund.
      </p>

      {card.refund && (
        <div className="mt-3 rounded-xl border border-gray-200 dark:border-zinc-800 p-3 text-sm flex flex-wrap items-center justify-between gap-2">
          <span className="text-gray-700 dark:text-zinc-300">
            Changed your mind? You can cancel now and get <b>{pounds(card.refund.amountPence)}</b> back, until {day(card.refund.until)}.
          </span>
          <button
            type="button"
            className={`${btn} inline-flex items-center gap-1.5`}
            disabled={!!busy}
            onClick={() => {
              if (window.confirm(`Cancel your plan now and refund ${pounds(card.refund!.amountPence)} to your card? Your plan ends straight away.`)) act("refund");
            }}
          >
            <RotateCcw className="w-4 h-4" /> {busy === "refund" ? "Refunding…" : `Cancel and refund ${pounds(card.refund.amountPence)}`}
          </button>
        </div>
      )}

      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={`mt-3 text-sm ${msg.ok ? "text-emerald-700 dark:text-emerald-400" : "text-red-600"}`}>
          {msg.text}
        </p>
      )}
    </div>
  );
}
