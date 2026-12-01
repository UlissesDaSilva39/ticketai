"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Briefcase, Crown, Disc3, Globe, Headphones, Lock, MapPin, Mic2, Music2, Plus, ShieldCheck, Sliders, Sparkles, Users } from "lucide-react";
import GroupCard from "@/components/groups/GroupCard";
import { GROUP_CATEGORIES, RESERVED_SLUGS, SUGGESTED_RULES, slugifyGroup, type GroupCategory } from "@/lib/groups/catalog";

type Limits = { signedIn: boolean; setupPending?: boolean; tier?: "free" | "pro" | "premium"; limit?: number; used?: number; canCreate?: boolean };
type Similar = { id: string; slug: string; name: string; member_count: number; visibility: string };
type Form = { name: string; description: string; category: GroupCategory | ""; city: string; visibility: "public" | "private"; rules: string };

const EMPTY: Form = { name: "", description: "", category: "", city: "", visibility: "public", rules: "" };
const DRAFT_KEY = "grid:group-draft";

const CATEGORY_INFO: Record<GroupCategory, { Icon: typeof Users; hint: string }> = {
  producers: { Icon: Sliders, hint: "Beats, works in progress, studio time" },
  artists: { Icon: Mic2, hint: "Releases, shows, growing a fanbase" },
  vocalists: { Icon: Music2, hint: "Toplines, features, finding beats" },
  djs: { Icon: Headphones, hint: "Mixes, gigs, nights and line-ups" },
  musicians: { Icon: Music2, hint: "Session work, bands, players" },
  engineers: { Icon: Disc3, hint: "Mixing, mastering, gear talk" },
  industry: { Icon: Briefcase, hint: "Labels, managers, A&R, marketing" },
  local: { Icon: MapPin, hint: "Everyone in one city's scene" },
};

const field = "w-full px-4 py-3 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500";
const label = "block text-sm font-semibold text-gray-800 dark:text-gray-200 mb-1.5";
const card = "rounded-2xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 shadow-sm";

function readDraft(): Form {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    return raw ? { ...EMPTY, ...JSON.parse(raw) } : EMPTY;
  } catch {
    return EMPTY;
  }
}

export default function CreateGroupForm() {
  const router = useRouter();
  const [f, setF] = useState<Form>(EMPTY);
  const [limits, setLimits] = useState<Limits | null>(null);
  const [existing, setExisting] = useState<Similar[]>([]);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; upgrade?: boolean } | null>(null);

  // Restore a saved draft and load the plan allowance.
  useEffect(() => {
    const t = setTimeout(() => setF(readDraft()), 0);
    fetch("/api/groups/limits", { cache: "no-store" })
      .then((r) => r.json())
      .then(setLimits)
      .catch(() => setLimits({ signedIn: true, setupPending: true }));
    return () => clearTimeout(t);
  }, []);

  // Save the draft as they type (only in this browser).
  useEffect(() => {
    try {
      if (f !== EMPTY) window.localStorage.setItem(DRAFT_KEY, JSON.stringify(f));
    } catch {
      /* storage unavailable: no draft */
    }
  }, [f]);

  // Similar groups already on GRID, so people join instead of duplicating.
  useEffect(() => {
    fetch("/api/groups", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setExisting(d.groups ?? []))
      .catch(() => {});
  }, []);
  const words = (t: string) => t.toLowerCase().replace(/&/g, " and ").split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !["the", "and", "for", "group", "club", "uk"].includes(w));
  const typed = words(f.name);
  const similarList = typed.length
    ? existing
        .map((g) => ({ g, shared: words(g.name).filter((w) => typed.includes(w)).length }))
        .filter((x) => x.shared >= Math.min(2, typed.length))
        .sort((x, y) => y.shared - x.shared || y.g.member_count - x.g.member_count)
        .slice(0, 3)
        .map((x) => x.g)
    : [];

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const slug = useMemo(() => {
    const b = slugifyGroup(f.name);
    return b.length >= 3 && !RESERVED_SLUGS.has(b) ? b : b ? `${b}-group` : "your-group";
  }, [f.name]);

  const problems = {
    name: f.name.trim().length < 3 ? "Give your group a name (at least 3 characters)." : "",
    description: f.description.trim().length < 20 ? `Describe it in a sentence or two (${Math.max(0, 20 - f.description.trim().length)} more characters).` : "",
    category: !f.category ? "Choose who the group is for." : "",
  };
  const valid = !problems.name && !problems.description && !problems.category;
  const atLimit = !!limits?.signedIn && !limits.setupPending && limits.canCreate === false;

  function addRule(r: string) {
    if (f.rules.includes(r)) return;
    set("rules", (f.rules.trim() ? `${f.rules.trim()}\n` : "") + r);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!valid || atLimit || busy) return;
    setBusy(true);
    setError(null);
    const r = await fetch("/api/groups", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(f) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      setBusy(false);
      setError({ text: d.error ?? "Something went wrong. Please try again.", upgrade: d.upgrade });
      return;
    }
    try {
      window.localStorage.removeItem(DRAFT_KEY);
    } catch {
      /* ignore */
    }
    router.push(`/groups/${d.slug}?welcome=1`);
  }

  const preview = {
    id: "preview",
    slug,
    name: f.name.trim() || "Your group name",
    description: f.description.trim() || "What your group is about will appear here.",
    category: (f.category || "producers") as GroupCategory,
    city: f.city.trim() || null,
    visibility: f.visibility,
    owner_id: null,
    official: false,
    member_count: 1,
    post_count: 0,
    last_post_at: null,
    created_at: new Date().toISOString(),
    my: "owner",
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-zinc-950">
      <section className="bg-gradient-to-br from-emerald-700 via-emerald-800 to-zinc-950 text-white px-4 pt-8 pb-16">
        <div className="max-w-6xl mx-auto">
          <Link href="/groups" className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-100 hover:text-white"><ArrowLeft className="w-4 h-4" aria-hidden="true" /> All groups</Link>
          <p className="mt-6 text-xs font-bold uppercase tracking-widest text-emerald-200 flex items-center gap-1.5"><Users className="w-4 h-4" aria-hidden="true" /> GRID Groups</p>
          <h1 className="text-3xl sm:text-4xl font-bold mt-1">Create a group</h1>
          <p className="text-emerald-50/90 mt-2 max-w-2xl">Bring your scene together. Owners become the go-to person for feedback, collabs and gigs.</p>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 -mt-10 pb-12 grid gap-6 lg:grid-cols-[1fr_340px]">
        <form onSubmit={submit} noValidate className="space-y-5 min-w-0">
          {/* Plan allowance */}
          {limits?.setupPending ? (
            <p role="status" className="rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 p-4 text-sm text-gray-700 dark:text-gray-300 shadow-sm">Groups are being set up. You can fill in your group now; creating will open very soon.</p>
          ) : limits?.signedIn && typeof limits.limit === "number" ? (
            <div className={`rounded-2xl border p-4 shadow-sm flex flex-col sm:flex-row sm:items-center gap-3 ${atLimit ? "bg-white dark:bg-zinc-900 border-emerald-300 dark:border-emerald-800" : "bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-800"}`}>
              <span className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400 grid place-items-center flex-none" aria-hidden="true">{atLimit ? <Crown className="w-5 h-5" /> : <ShieldCheck className="w-5 h-5" />}</span>
              <div className="flex-1 text-sm">
                <p className="font-bold text-gray-900 dark:text-white">{atLimit ? "You've reached your plan's group limit" : `You can run ${limits.limit - (limits.used ?? 0)} more group${limits.limit - (limits.used ?? 0) === 1 ? "" : "s"}`}</p>
                <p className="text-gray-500">{limits.tier === "premium" ? "Premium" : limits.tier === "pro" ? "Pro" : "Free"} plan: up to {limits.limit} group{limits.limit === 1 ? "" : "s"} · you run {limits.used ?? 0}. Joining groups is always unlimited.</p>
              </div>
              {limits.tier !== "premium" && (
                <Link href="/pro" className={`text-center px-4 py-2 rounded-full text-sm font-bold ${atLimit ? "text-white bg-emerald-600 hover:bg-emerald-700" : "border border-emerald-600 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/20"}`}>
                  {limits.tier === "pro" ? "Go Premium: run 10" : "Upgrade: run up to 3"}
                </Link>
              )}
            </div>
          ) : null}

          {/* Basics */}
          <section className={card} aria-labelledby="s-basics">
            <h2 id="s-basics" className="text-lg font-bold text-gray-900 dark:text-white mb-4">The basics</h2>
            <div className="space-y-4">
              <div>
                <label htmlFor="g-name" className={label}>Group name</label>
                <input id="g-name" value={f.name} onChange={(e) => set("name", e.target.value)} maxLength={80} placeholder="e.g. Manchester Drum & Bass" aria-invalid={touched && !!problems.name} aria-describedby="g-name-help" className={field} />
                <p id="g-name-help" className="mt-1.5 text-xs text-gray-500">
                  {touched && problems.name ? <span className="text-red-600">{problems.name}</span> : <>Your group&apos;s address: <span className="font-semibold text-gray-700 dark:text-gray-300">/groups/{slug}</span></>}
                </p>
                {similarList.length > 0 && (
                  <div className="mt-3 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 p-3 text-sm">
                    <p className="font-semibold text-emerald-900 dark:text-emerald-200">Similar groups already on GRID. Joining one might be quicker:</p>
                    <ul className="mt-2 space-y-1">
                      {similarList.map((g) => (
                        <li key={g.id}>
                          <Link href={`/groups/${g.slug}`} className="font-bold text-emerald-800 dark:text-emerald-300 hover:underline">{g.name}</Link>
                          <span className="text-emerald-900/70 dark:text-emerald-200/70"> · {g.member_count} members{g.visibility === "private" ? " · private" : ""}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
              <div>
                <label htmlFor="g-desc" className={label}>What is it about?</label>
                <textarea id="g-desc" value={f.description} onChange={(e) => set("description", e.target.value)} rows={3} maxLength={500} placeholder="Who should join, and what will people share here?" aria-invalid={touched && !!problems.description} aria-describedby="g-desc-help" className={field} />
                <p id="g-desc-help" className="mt-1.5 text-xs text-gray-500 flex justify-between gap-2">
                  <span className={touched && problems.description ? "text-red-600" : ""}>{touched && problems.description ? problems.description : "Tip: say who it's for and what members get."}</span>
                  <span>{f.description.length}/500</span>
                </p>
              </div>
            </div>
          </section>

          {/* Category */}
          <section className={card} aria-labelledby="s-cat">
            <h2 id="s-cat" className="text-lg font-bold text-gray-900 dark:text-white">Who is it for?</h2>
            {touched && problems.category && <p className="text-sm text-red-600 mt-1">{problems.category}</p>}
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2" role="radiogroup" aria-labelledby="s-cat">
              {(Object.keys(GROUP_CATEGORIES) as GroupCategory[]).map((c) => {
                const { Icon, hint } = CATEGORY_INFO[c];
                const on = f.category === c;
                return (
                  <button key={c} type="button" role="radio" aria-checked={on} onClick={() => set("category", c)} className={`flex items-start gap-3 p-3 rounded-xl border text-left transition-colors ${on ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-900/20" : "border-gray-200 dark:border-zinc-700 hover:border-emerald-400"}`}>
                    <Icon className="w-5 h-5 text-emerald-600 flex-none mt-0.5" aria-hidden="true" />
                    <span><span className="block font-semibold text-sm text-gray-900 dark:text-white">{GROUP_CATEGORIES[c]}</span><span className="block text-xs text-gray-500">{hint}</span></span>
                  </button>
                );
              })}
            </div>
            <div className="mt-4">
              <label htmlFor="g-city" className={label}>City <span className="font-normal text-gray-500">(optional, helps local members find you)</span></label>
              <input id="g-city" value={f.city} onChange={(e) => set("city", e.target.value)} maxLength={60} placeholder="e.g. Bristol" className={field} />
            </div>
          </section>

          {/* Privacy */}
          <section className={card} aria-labelledby="s-priv">
            <h2 id="s-priv" className="text-lg font-bold text-gray-900 dark:text-white mb-4">Who can see posts?</h2>
            <div className="grid sm:grid-cols-2 gap-2" role="radiogroup" aria-labelledby="s-priv">
              {[
                { v: "public" as const, Icon: Globe, t: "Public", d: "Anyone can find it and read posts. People join instantly. Best for growth." },
                { v: "private" as const, Icon: Lock, t: "Private", d: "You approve who joins. Only members read posts. Best for crews and paid communities." },
              ].map(({ v, Icon, t, d }) => (
                <button key={v} type="button" role="radio" aria-checked={f.visibility === v} onClick={() => set("visibility", v)} className={`flex gap-3 p-4 rounded-xl border text-left ${f.visibility === v ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-900/20" : "border-gray-200 dark:border-zinc-700 hover:border-emerald-400"}`}>
                  <Icon className="w-5 h-5 text-emerald-600 flex-none mt-0.5" aria-hidden="true" />
                  <span><span className="block font-semibold text-gray-900 dark:text-white">{t}</span><span className="block text-xs text-gray-500 mt-0.5">{d}</span></span>
                </button>
              ))}
            </div>
          </section>

          {/* Rules */}
          <section className={card} aria-labelledby="s-rules">
            <h2 id="s-rules" className="text-lg font-bold text-gray-900 dark:text-white">Group rules <span className="text-sm font-normal text-gray-500">(optional)</span></h2>
            <p className="text-sm text-gray-500 mt-1">Clear rules keep the group useful. Tap to add a suggestion.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {SUGGESTED_RULES.map((r) => {
                const added = f.rules.includes(r);
                return (
                  <button key={r} type="button" disabled={added} onClick={() => addRule(r)} className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold border ${added ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-800 dark:text-emerald-300" : "border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-400"}`}>
                    {!added && <Plus className="w-3 h-3" aria-hidden="true" />} {r}
                  </button>
                );
              })}
            </div>
            <label htmlFor="g-rules" className="sr-only">Group rules</label>
            <textarea id="g-rules" value={f.rules} onChange={(e) => set("rules", e.target.value)} rows={4} maxLength={2000} placeholder="One rule per line" className={`${field} mt-3`} />
          </section>

          {error && (
            <p role="alert" className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 p-3 text-sm text-red-700 dark:text-red-300">
              {error.text} {error.upgrade && <Link href="/pro" className="font-bold underline">See plans</Link>}
            </p>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
            <Link href="/groups" className="text-center px-6 py-3 rounded-full text-sm font-bold border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-500">Cancel</Link>
            <button type="submit" disabled={busy || atLimit || !!limits?.setupPending} className="inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60">
              <Sparkles className="w-4 h-4" aria-hidden="true" /> {busy ? "Creating…" : "Create group"}
            </button>
          </div>
          <p className="text-xs text-gray-500 text-center sm:text-right">Groups follow the GRID <Link href="/terms" className="underline">Terms</Link>. You can edit details and rules later in Manage.</p>
        </form>

        {/* Live preview */}
        <aside className="space-y-4">
          <div className="lg:sticky lg:top-20 space-y-4">
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-100 lg:text-emerald-700 lg:dark:text-emerald-400">Preview</p>
            <div className="pointer-events-none" aria-label="How your group will look">
              <GroupCard g={preview} onJoin={() => {}} />
            </div>
            <div className={card}>
              <p className="font-bold text-gray-900 dark:text-white">After you create it</p>
              <ol className="mt-2 space-y-2 text-sm text-gray-600 dark:text-gray-400 list-decimal pl-4">
                <li>Invite your people with the group link.</li>
                <li>Write a welcome post so the group isn&apos;t empty.</li>
                <li>Boost it to the top of Discover from £2.99.</li>
              </ol>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
