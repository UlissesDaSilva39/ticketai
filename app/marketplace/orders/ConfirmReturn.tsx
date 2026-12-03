"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

/** Back from Stripe: confirm the payment, then show the order. */
export default function ConfirmReturn({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState("Confirming your payment…");
  useEffect(() => {
    fetch("/api/marketplace/confirm", { method: "POST", headers: { "content-type": "application/json" }, credentials: "include", body: JSON.stringify({ sessionId }) })
      .then((r) => r.json())
      .then((d) => setMsg(d.paid ? `Paid ✓ ${d.title ? `“${d.title}”` : "Your gear"} is yours. We've told the seller; we'll hold your payment until you have it.` : "Your payment is still processing. This page will update shortly."))
      .catch(() => setMsg("We couldn't confirm the payment yet. Refresh in a minute."))
      .finally(() => router.replace("/marketplace/orders"));
  }, [sessionId, router]);
  return <p className="rounded-2xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-900 dark:text-emerald-200 text-sm font-semibold p-4" role="status">{msg}</p>;
}
