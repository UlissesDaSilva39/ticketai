"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function UnsaveButton({ postId }: { postId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await fetch(`/api/posts/${postId}/save`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ saved: false }) }).catch(() => {});
        router.refresh();
      }}
      className="self-start text-xs font-bold text-gray-500 hover:text-red-600 disabled:opacity-50"
    >
      {busy ? "Removing…" : "Remove"}
    </button>
  );
}
