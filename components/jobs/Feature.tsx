"use client";

// Featured job posts: the "Feature it" window and "Your posts" on the Jobs page.
import { useCallback, useEffect, useState } from "react";
import { Check, Pin, Rocket, Sparkles, Users, X } from "lucide-react";

const PLANS = [
  { id: "7d", label: "7 days", pence: 999 },
  { id: "14d", label: "14 days", pence: 1699 },
  { id: "30d", label: "30 days", pence: 2999 },
] as const;
const gbp = (p: number) => `£${(p / 100).toFixed(2)}`;
type Post = { id: string; title: string; category: string | null; deadline: string | null; featuredUntil: string | null };

/** Pick a length and pay to pin a job post at the top of Jobs. */
export function FeatureDialog({ post, justPosted = false, onClose }: { post: { id: string; title: string }; justPosted?: boolean; onClose: () => void }) {
  const [plan, setPlan] = useState<(typeof PLANS)[number]["id"]>("7d");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const price = PLANS.find((p) => p.id === plan)!.pence;
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  async function pay() {
    setBusy(true); setErr("");
    const r = await fetch(`/api/opportunities/${post.id}/feature`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (r?.ok && j.url) return void window.location.assign(j.url);
    setBusy(false); setErr(j.error || "Couldn't start the payment.");
  }
  return (
    <div className="fixed inset-0 z-50 bg-black/50 grid place-items-center p-4" role="dialog" aria-modal="true" aria-label="Feature your post" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl bg-white dark:bg-zinc-900 shadow-xl" data-testid="feature-dialog">
        <div className="p-5 bg-emerald-50 dark:bg-emerald-900/20 border-b border-emerald-100 dark:border-emerald-900 flex items-start justify-between gap-3">
          <div>
            {justPosted && <p className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1"><Check className="w-4 h-4" aria-hidden="true" />Your post is live</p>}
            <h2 className="text-lg font-bold text-gray-900 dark:text-white mt-1">{post.title}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-700"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-5 space-y-3">
          <p className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-1.5"><Sparkles className="w-4 h-4 text-amber-500" aria-hidden="true" />Get more applicants: feature it</p>
          <div role="radiogroup" aria-label="How long" className="space-y-2">
            {PLANS.map((p) => (
              <label key={p.id} className={`flex items-center gap-3 rounded-lg border p-3 cursor-pointer ${plan === p.id ? "border-2 border-emerald-600 bg-emerald-50/60 dark:bg-emerald-900/20" : "border-gray-200 dark:border-zinc-700"}`}>
                <input type="radio" name="feature-plan" checked={plan === p.id} onChange={() => setPlan(p.id)} className="accent-emerald-600" data-testid="feature-plan" />
                <span className="flex-1 text-sm font-semibold text-gray-900 dark:text-white">{p.label}</span><b className="text-gray-900 dark:text-white">{gbp(p.pence)}</b>
              </label>
            ))}
          </div>
          <ul className="text-xs text-gray-600 dark:text-gray-400 space-y-1">
            <li className="flex gap-2"><Pin className="w-3.5 h-3.5 text-amber-500 shrink-0" aria-hidden="true" />Pinned at the top of Jobs with a Featured label</li>
            <li className="flex gap-2"><Users className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />Shown in Featured opportunities on everyone&apos;s Network page</li>
            <li className="flex gap-2"><Rocket className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />Already featured? Paying again adds the time on</li>
          </ul>
          {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
        </div>
        <div className="px-5 pb-5 flex gap-2">
          <button type="button" onClick={pay} disabled={busy} className="flex-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 disabled:opacity-60" data-testid="feature-pay">{busy ? "Opening secure checkout…" : `Feature for ${gbp(price)}`}</button>
          <button type="button" onClick={onClose} className="rounded-full border border-gray-300 dark:border-zinc-700 font-bold px-4 py-2.5 text-gray-800 dark:text-gray-200">Not now</button>
        </div>
      </div>
    </div>
  );
}

/** "Your posts" on Jobs: feature one, or see when its feature ends. */
export function MyPostsCard({ refreshKey }: { refreshKey: number }) {
  const [d, setD] = useState<{ posts: Post[]; canFeature: boolean } | null>(null);
  const [featuring, setFeaturing] = useState<Post | null>(null);
  const load = useCallback(() => {
    fetch("/api/opportunities/mine", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then(setD).catch(() => setD(null));
  }, []);
  useEffect(() => { const t = setTimeout(load, 0); return () => clearTimeout(t); }, [load, refreshKey]);
  if (!d || !d.posts.length) return null;
  return (
    <div className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 p-4 shadow-sm" data-testid="my-posts">
      <h3 className="font-bold text-gray-900 dark:text-white text-base">Your posts</h3>
      <ul className="mt-2 space-y-2">
        {d.posts.slice(0, 5).map((p) => (
          <li key={p.id} className="flex items-center gap-2 text-sm" data-testid="my-post">
            <span className="flex-1 min-w-0"><b className="block truncate text-gray-900 dark:text-white">{p.title}</b>{p.featuredUntil && <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1"><Pin className="w-3 h-3" aria-hidden="true" />Featured until {new Date(p.featuredUntil).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>}</span>
            {d.canFeature && <button type="button" onClick={() => setFeaturing(p)} className="shrink-0 rounded-full border border-amber-400 text-amber-800 dark:text-amber-300 text-xs font-bold px-2.5 py-1 hover:bg-amber-50 dark:hover:bg-amber-900/20" data-testid="feature-open">{p.featuredUntil ? "Extend" : "Feature"}</button>}
          </li>
        ))}
      </ul>
      {featuring && <FeatureDialog post={featuring} onClose={() => setFeaturing(null)} />}
    </div>
  );
}

/** Shown when the poster comes back from Stripe: confirms, then refreshes. */
export function ConfirmFeature({ sessionId, onDone }: { sessionId: string; onDone: () => void }) {
  const [text, setText] = useState("Payment received. Featuring your post…");
  useEffect(() => {
    let live = true;
    fetch("/api/opportunities/feature-confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionId }) })
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => { if (!live) return; setText(ok && j.paid ? "Your post is featured: it's pinned at the top of Jobs." : "Your payment is still being confirmed. It will be featured in a minute."); onDone(); })
      .catch(() => live && setText("Couldn't confirm the payment yet. Refresh in a minute."));
    return () => { live = false; };
  }, [sessionId, onDone]);
  return <p role="status" className="rounded-xl bg-emerald-50 dark:bg-emerald-900/20 text-emerald-900 dark:text-emerald-200 px-4 py-3 text-sm" data-testid="feature-confirm">{text}</p>;
}
