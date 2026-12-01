"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Briefcase, Handshake, MessageSquareHeart, Plus, Search, ShieldCheck, Users } from "lucide-react";
import GroupCard, { type GroupCardData } from "@/components/groups/GroupCard";
import CreateGroupModal from "@/components/groups/CreateGroupModal";
import { GROUP_CATEGORIES, isGroupCategory, type GroupCategory } from "@/lib/groups/catalog";

type Data = { key: string; groups: GroupCardData[]; signedIn: boolean; setupPending?: boolean };

export default function GroupsHub() {
  const router = useRouter();
  const sp = useSearchParams();
  const init = sp.get("category");
  const [category, setCategory] = useState<GroupCategory | "">(isGroupCategory(init) ? init : "");
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [data, setData] = useState<Data | null>(null);
  const [creating, setCreating] = useState(sp.get("create") === "1");
  const [joining, setJoining] = useState("");
  const [msg, setMsg] = useState("");
  const [tick, setTick] = useState(0);

  const key = new URLSearchParams(Object.entries({ category, q }).filter(([, v]) => v) as [string, string][]).toString();
  useEffect(() => {
    const t = setTimeout(async () => {
      const r = await fetch(`/api/groups?${key}`, { cache: "no-store" });
      const d = await r.json().catch(() => ({ groups: [] }));
      setData({ key, groups: d.groups ?? [], signedIn: !!d.signedIn, setupPending: d.setupPending });
    }, 200);
    return () => clearTimeout(t);
  }, [key, tick]);

  const list = data?.key === key ? data.groups : null;
  const mine = (list ?? []).filter((g) => g.my && g.my !== "pending");
  const login = () => router.push(`/login?redirect=${encodeURIComponent("/groups")}`);
  const startCreate = () => {
    if (data?.setupPending) return setMsg("Groups are being set up. Creating groups will open very soon.");
    if (data && !data.signedIn) return login();
    setCreating(true);
  };

  async function join(g: GroupCardData) {
    if (!data?.signedIn) return login();
    setJoining(g.id);
    const r = await fetch(`/api/groups/${g.slug}/membership`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "join" }) });
    const d = await r.json().catch(() => ({}));
    setJoining("");
    if (!r.ok) return setMsg(d.error ?? "Couldn't join. Please try again.");
    if (d.status === "active") return router.push(`/groups/${g.slug}?welcome=1`);
    setMsg(`Request sent to ${g.name}. We'll notify you when you're approved.`);
    setTick((t) => t + 1);
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-zinc-950">
      <section className="bg-gradient-to-br from-emerald-700 via-emerald-800 to-zinc-950 text-white px-4 pt-12 pb-16">
        <div className="max-w-6xl mx-auto">
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-200 inline-flex items-center gap-1.5"><Users className="w-4 h-4" aria-hidden="true" /> GRID Groups</p>
          <h1 className="text-3xl sm:text-5xl font-bold mt-2 max-w-3xl">Find your people in music</h1>
          <p className="text-emerald-50/90 mt-3 max-w-2xl">Join communities of producers, vocalists, DJs and industry pros. Get feedback, find collaborators and hear about paid work first.</p>
          <div className="mt-6 flex flex-col sm:flex-row gap-3 max-w-3xl">
            <div className="flex-1 flex items-center gap-2 bg-white rounded-full p-1.5 pl-4">
              <Search className="w-5 h-5 text-gray-400 flex-none" aria-hidden="true" />
              <label htmlFor="grp-q" className="sr-only">Search groups</label>
              <input id="grp-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Try “London”, “techno” or “mixing”" className="flex-1 min-w-0 py-2 text-gray-900 bg-transparent focus:outline-none" />
            </div>
            <button type="button" onClick={startCreate} className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full font-bold bg-white text-emerald-800 hover:bg-emerald-50">
              <Plus className="w-5 h-5" aria-hidden="true" /> Create a group
            </button>
          </div>
          <ul className="mt-8 grid sm:grid-cols-3 gap-3 max-w-4xl text-sm">
            {[
              { Icon: MessageSquareHeart, t: "Honest feedback", d: "Post a track, get real notes." },
              { Icon: Handshake, t: "Find collaborators", d: "Vocalists, players, engineers." },
              { Icon: Briefcase, t: "Paid work first", d: "Gigs and jobs posted by members." },
            ].map(({ Icon, t, d }) => (
              <li key={t} className="flex items-start gap-2 rounded-xl bg-white/10 p-3">
                <Icon className="w-5 h-5 text-emerald-200 flex-none" aria-hidden="true" />
                <span><span className="block font-semibold">{t}</span><span className="text-emerald-50/80">{d}</span></span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
        {msg && <p role="status" className="rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-900 dark:text-emerald-200 p-3 text-sm">{msg}</p>}

        {mine.length > 0 && !q && !category && (
          <section aria-labelledby="mine-h">
            <h2 id="mine-h" className="text-lg font-bold text-gray-900 dark:text-white mb-3">Your groups</h2>
            <div className="flex gap-3 overflow-x-auto pb-2">
              {mine.map((g) => (
                <a key={g.id} href={`/groups/${g.slug}`} className="flex-none w-60 flex items-center gap-3 bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 p-3 hover:border-emerald-400">
                  <span className="w-10 h-10 rounded-lg bg-emerald-600 text-white grid place-items-center font-bold" aria-hidden="true">{g.name[0]}</span>
                  <span className="min-w-0"><span className="block font-semibold text-sm text-gray-900 dark:text-white truncate">{g.name}</span><span className="block text-xs text-gray-500">{g.my === "owner" ? "Owner" : g.my === "admin" ? "Admin" : "Member"} · {g.member_count} members</span></span>
                </a>
              ))}
            </div>
          </section>
        )}

        <section aria-labelledby="disc-h">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-4">
            <h2 id="disc-h" className="text-lg font-bold text-gray-900 dark:text-white">Discover groups</h2>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-3" role="tablist" aria-label="Group topics">
            {[["", "All"] as const, ...Object.entries(GROUP_CATEGORIES)].map(([id, l]) => (
              <button key={id} type="button" role="tab" aria-selected={category === id} onClick={() => setCategory(id as GroupCategory | "")} className={`flex-none px-4 py-2 rounded-full text-sm font-semibold border transition-colors ${category === id ? "bg-emerald-600 border-emerald-600 text-white" : "bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-400"}`}>
                {l}
              </button>
            ))}
          </div>

          {!list ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4" aria-busy="true">
              {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="h-56 rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 animate-pulse" />)}
            </div>
          ) : data?.setupPending ? (
            <p className="rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 p-8 text-center text-gray-600 dark:text-gray-400">Groups are being set up. Check back soon.</p>
          ) : list.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 p-8 text-center">
              <p className="font-semibold text-gray-900 dark:text-white">No groups match yet.</p>
              <p className="text-sm text-gray-500 mt-1">Start the first one and invite your scene.</p>
              <button type="button" onClick={startCreate} className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-full font-bold text-white bg-emerald-600 hover:bg-emerald-700"><Plus className="w-4 h-4" aria-hidden="true" /> Create a group</button>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {list.map((g) => <GroupCard key={g.id} g={g} onJoin={join} busy={joining === g.id} />)}
            </div>
          )}
        </section>

        <aside className="rounded-2xl bg-zinc-900 text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center gap-4">
          <span className="w-12 h-12 rounded-xl bg-emerald-600 grid place-items-center flex-none" aria-hidden="true"><ShieldCheck className="w-6 h-6" /></span>
          <div className="flex-1">
            <p className="font-bold text-lg">Run a group, grow your name</p>
            <p className="text-white/70 text-sm">Group owners become the go-to person in their scene. Boost your group to the top of Discover from £2.99.</p>
          </div>
          <button type="button" onClick={startCreate} className="px-5 py-2.5 rounded-full font-bold bg-white text-zinc-900 hover:bg-emerald-50 text-center">Start a group</button>
        </aside>
      </div>
      {creating && <CreateGroupModal onClose={() => setCreating(false)} />}
    </div>
  );
}
