"use client";

// Shown when a member comes back from Stripe: confirms the payment, then reloads the page without the session id.
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

export default function ConfirmPayment({ sessionId, done, label }: { sessionId: string; done: string; label: string }) {
  const [err, setErr] = useState("");
  useEffect(() => {
    let live = true;
    (async () => {
      const r = await fetch("/api/compose/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionId }) }).catch(() => null);
      const j = r ? await r.json().catch(() => ({})) : {};
      if (!live) return;
      if (r?.ok && j.paid) window.location.replace(done);
      else setErr(r?.ok ? "Your payment is still being confirmed. This page will update in a minute." : j.error || "Couldn't confirm the payment.");
    })();
    return () => { live = false; };
  }, [sessionId, done]);
  return (
    <p role="status" className="mb-4 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 text-emerald-900 dark:text-emerald-200 px-4 py-3 text-sm flex items-center gap-2" data-testid="confirm-payment">
      {err ? err : <><Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />{label}</>}
    </p>
  );
}
