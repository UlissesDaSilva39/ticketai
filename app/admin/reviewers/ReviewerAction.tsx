"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function ReviewerAction({ id, action, label }: { id: string; action: "verify" | "unverify" | "pause"; label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" disabled={busy} onClick={async () => { setBusy(true); await fetch(`/api/admin/reviewers/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) }).catch(() => null); setBusy(false); router.refresh(); }}
      className={`rounded-full px-3 py-1 text-xs font-bold disabled:opacity-50 ${action === "verify" ? "bg-emerald-600 text-white" : "border border-gray-300"}`} data-testid={`admin-${action}`}>{busy ? "…" : label}</button>
  );
}
