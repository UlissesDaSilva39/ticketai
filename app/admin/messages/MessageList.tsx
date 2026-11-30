"use client";

import { useState } from "react";
import { CONTACT_TOPICS } from "@/lib/contact";

type Row = { id: string; name: string; email: string; topic: string; message: string; status: string; user_id: string | null; created_at: string };
const FILTERS = ["new", "replied", "closed", "all"] as const;

export default function MessageList({ rows: initial }: { rows: Row[] }) {
  const [rows, setRows] = useState(initial);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("new");

  async function setStatus(id: string, status: string) {
    const r = await fetch(`/api/admin/messages/${id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ status }) });
    if (r.ok) setRows((x) => x.map((y) => (y.id === id ? { ...y, status } : y)));
  }

  const shown = rows.filter((r) => filter === "all" || r.status === filter);
  return (
    <>
      <div className="flex gap-2 mt-6">
        {FILTERS.map((f) => (
          <button key={f} type="button" onClick={() => setFilter(f)} className={`px-4 py-2 rounded-full text-sm font-bold capitalize border ${filter === f ? "bg-emerald-600 border-emerald-600 text-white" : "border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300"}`}>
            {f} {f !== "all" && `(${rows.filter((r) => r.status === f).length})`}
          </button>
        ))}
      </div>
      {!shown.length && <p className="mt-6 text-gray-600 dark:text-gray-400">No messages here.</p>}
      <ul className="mt-4 space-y-3">
        {shown.map((r) => (
          <li key={r.id} className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-5">
            <div className="flex flex-wrap justify-between gap-2">
              <p className="font-bold text-gray-900 dark:text-white">{r.name} <span className="font-normal text-gray-500">&lt;{r.email}&gt;</span>{r.user_id && <span className="ml-2 text-xs font-bold text-emerald-700">member</span>}</p>
              <p className="text-xs text-gray-500">{new Date(r.created_at).toLocaleString("en-GB")}</p>
            </div>
            <p className="text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400 mt-1">{CONTACT_TOPICS.find((t) => t.id === r.topic)?.label ?? r.topic}</p>
            {/* Plain text only: React escapes it, so nothing in a message can run as code. */}
            <p className="text-sm text-gray-800 dark:text-gray-200 mt-2 whitespace-pre-line break-words">{r.message}</p>
            <div className="flex flex-wrap gap-2 mt-3">
              <a href={`mailto:${encodeURIComponent(r.email)}?subject=${encodeURIComponent("Re: your message to GRID")}`} className="px-4 py-2 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700">Reply by email</a>
              {r.status !== "replied" && <button type="button" onClick={() => setStatus(r.id, "replied")} className="px-4 py-2 rounded-full text-sm font-bold border border-gray-300 dark:border-zinc-700">Mark replied</button>}
              {r.status !== "closed" && <button type="button" onClick={() => setStatus(r.id, "closed")} className="px-4 py-2 rounded-full text-sm font-bold border border-gray-300 dark:border-zinc-700">Close</button>}
              {r.status !== "new" && <button type="button" onClick={() => setStatus(r.id, "new")} className="px-4 py-2 rounded-full text-sm font-bold border border-gray-300 dark:border-zinc-700">Mark new</button>}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
