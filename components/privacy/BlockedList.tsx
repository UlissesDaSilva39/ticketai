"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Blocked = { id: string; name: string; username: string | null; avatar: string | null; since: string };

/** Settings → Privacy: the accounts you've blocked, with Unblock. */
export default function BlockedList() {
  const [list, setList] = useState<Blocked[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    fetch("/api/blocks", { cache: "no-store" })
      .then(async (r) => ({ ok: r.ok, d: await r.json().catch(() => ({})) }))
      .then(({ ok, d }) => (ok ? setList(d.blocked ?? []) : (setError(d.error || "Couldn't load."), setList([]))))
      .catch(() => { setError("Couldn't load."); setList([]); });
  }, []);
  const unblock = async (id: string) => {
    const res = await fetch(`/api/blocks/${id}`, { method: "DELETE" }).catch(() => null);
    if (res?.ok) setList((xs) => (xs ?? []).filter((x) => x.id !== id));
    else setError("Couldn't unblock. Try again.");
  };
  if (list === null) return <p className="text-sm text-gray-500">Loading…</p>;
  return (
    <div>
      {error && <p role="alert" className="text-sm text-red-600 mb-2">{error}</p>}
      {list.length === 0 ? (
        <p className="text-sm text-gray-600 dark:text-gray-400">You haven&apos;t blocked anyone. To block someone, open their profile and choose <b>Block</b>.</p>
      ) : (
        <ul className="divide-y divide-gray-100 dark:divide-gray-800">
          {list.map((p) => (
            <li key={p.id} className="flex items-center gap-3 py-3">
              {p.avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.avatar} alt="" className="w-10 h-10 rounded-full object-cover" />
              ) : (
                <span className="w-10 h-10 rounded-full bg-emerald-800 text-white grid place-items-center text-sm font-bold" aria-hidden="true">{p.name.slice(0, 1).toUpperCase()}</span>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-gray-900 dark:text-white truncate">{p.username ? <Link href={`/u/${p.username}`} className="hover:underline">{p.name}</Link> : p.name}</p>
                <p className="text-xs text-gray-500">Blocked {new Date(p.since).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</p>
              </div>
              <button type="button" onClick={() => unblock(p.id)} className="px-4 py-1.5 rounded-full text-sm font-bold border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:border-emerald-600 hover:text-emerald-700">Unblock</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
