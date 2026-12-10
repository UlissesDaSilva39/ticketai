"use client";
import HelpLink from "@/components/help/HelpLink";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ImagePlus, Plus, Trash2 } from "lucide-react";
import { uploadMedia } from "@/components/grid/media";
import { BUYER_FEE_RATE, CANCELLATION, CATEGORIES, SELLER_FEE_RATE, SERVICE_GENRES, TIERS, gbp, withBuyerFee, type Cancellation, type ServiceCategory } from "@/lib/services/catalog";
import type { EditorInitial, Pkg } from "@/lib/services/editor";

const input = "w-full px-4 py-3 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500";
const lbl = "block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1.5";
const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4";
const chip = (on: boolean) => `cursor-pointer px-3.5 py-2 rounded-full text-sm font-semibold border has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-emerald-500 ${on ? "bg-emerald-600 border-emerald-600 text-white" : "border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300"}`;
const pence = (v: string) => Math.round(parseFloat(v || "0") * 100);

export default function ListingEditor({ initial }: { initial: EditorInitial }) {
  const router = useRouter();
  const [f, setF] = useState<EditorInitial>(initial);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof EditorInitial>(k: K, v: EditorInitial[K]) => setF((x) => ({ ...x, [k]: v }));
  const onsite = f.mode !== "remote";
  const remote = f.mode !== "onsite";

  async function cover(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return setError("Choose an image for the cover.");
    setUploading(true);
    try {
      set("cover_url", (await uploadMedia(file)).url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const body = {
      category: f.category,
      specialty: f.specialty,
      title: f.title,
      description: f.description,
      genres: f.genres,
      mode: f.mode,
      city: f.city,
      travel_km: Number(f.travel_km) || 0,
      equipment: f.equipment,
      cover_url: f.cover_url,
      portfolio: f.portfolio.filter((u) => u.trim()),
      faq: f.faq.filter((x) => x.q.trim() && x.a.trim()),
      packages: f.packages.filter((p) => p.on).map((p) => ({ tier: p.tier, name: p.name, price_pence: pence(p.price), delivery_days: Number(p.delivery_days), revisions: Number(p.revisions), hours: Number(p.hours), includes: p.includes.split("\n").map((s) => s.trim()).filter(Boolean) })),
      addons: f.addons.filter((a) => a.name.trim() && a.price).map((a) => ({ name: a.name, price_pence: pence(a.price) })),
      cancellation: f.cancellation,
    };
    const r = await fetch(f.id ? `/api/services/${f.id}` : "/api/services", { method: f.id ? "PATCH" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) return router.push("/login?redirect=/services/new");
    if (!r.ok) {
      setBusy(false);
      return setError(d.error || "Couldn't save your listing.");
    }
    router.push(`/services/${f.id ?? d.id}?saved=1`);
  }

  const firstPrice = pence(f.packages.find((p) => p.on)?.price ?? "");

  return (
    <form onSubmit={save} className="space-y-6">
      <section className={card}>
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">1. What you offer</h2>
        <fieldset>
          <legend className={lbl}>Category *</legend>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(CATEGORIES) as ServiceCategory[]).map((c) => (
              <label key={c} className={chip(f.category === c)}>
                <input type="radio" name="category" className="sr-only" checked={f.category === c} onChange={() => setF((x) => ({ ...x, category: c, specialty: "", mode: c === "dj" ? "onsite" : x.mode }))} />
                {CATEGORIES[c].label}
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <label htmlFor="sv-spec" className={lbl}>Speciality *</label>
          <select id="sv-spec" value={f.specialty} onChange={(e) => set("specialty", e.target.value)} className={input}>
            <option value="">Choose…</option>
            {CATEGORIES[f.category].specialties.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="sv-title" className={lbl}>Title *</label>
          <input id="sv-title" value={f.title} onChange={(e) => set("title", e.target.value)} maxLength={90} placeholder={f.category === "dj" ? "I will DJ your wedding or party with pro sound and lights" : f.category === "engineer" ? "I will mix and master your track to radio-ready quality" : "I will record professional session guitar for your song"} className={input} />
        </div>
        <div>
          <label htmlFor="sv-desc" className={lbl}>Description *</label>
          <textarea id="sv-desc" value={f.description} onChange={(e) => set("description", e.target.value)} rows={6} maxLength={4000} placeholder="Your experience, credits, sound, how you work and what buyers get." className={input} />
        </div>
        <fieldset>
          <legend className={lbl}>Genres (up to 6)</legend>
          <div className="flex flex-wrap gap-2">
            {SERVICE_GENRES.map((g) => {
              const on = f.genres.includes(g);
              return (
                <label key={g} className={chip(on)}>
                  <input type="checkbox" className="sr-only" checked={on} onChange={() => set("genres", on ? f.genres.filter((x) => x !== g) : f.genres.length < 6 ? [...f.genres, g] : f.genres)} />
                  {g}
                </label>
              );
            })}
          </div>
        </fieldset>
        <div>
          <span className={lbl}>Cover image</span>
          <input ref={fileRef} type="file" accept="image/*" className="sr-only" aria-label="Cover image" onChange={(e) => cover(e.target.files?.[0])} />
          <div className="flex items-center gap-3">
            {f.cover_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={f.cover_url} alt="" className="w-28 aspect-[16/10] object-cover rounded-lg" />
            )}
            <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-gray-300 dark:border-zinc-700 text-sm font-bold text-gray-700 dark:text-gray-200 hover:border-emerald-500">
              <ImagePlus className="w-4 h-4" aria-hidden="true" /> {uploading ? "Uploading…" : f.cover_url ? "Change" : "Upload"}
            </button>
          </div>
        </div>
      </section>

      <section className={card}>
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">2. How you work</h2>
        <fieldset>
          <legend className={lbl}>Where *</legend>
          <div className="flex flex-wrap gap-2">
            {([["remote", "Remote (online)"], ["onsite", "On-site (in person)"], ["both", "Both"]] as const).map(([m, t]) => (
              <label key={m} className={chip(f.mode === m)}>
                <input type="radio" name="mode" className="sr-only" checked={f.mode === m} onChange={() => set("mode", m)} />
                {t}
              </label>
            ))}
          </div>
          <p className="text-xs text-gray-500 mt-1.5">Remote: buyers send files and you deliver files. On-site: buyers book a date and you turn up (DJs, live sound, gig musicians).</p>
        </fieldset>
        {onsite && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="sv-city" className={lbl}>City *</label>
              <input id="sv-city" value={f.city} onChange={(e) => set("city", e.target.value)} maxLength={80} placeholder="e.g. London" className={input} />
            </div>
            <div>
              <label htmlFor="sv-km" className={lbl}>Travel up to (km)</label>
              <input id="sv-km" inputMode="numeric" value={f.travel_km} onChange={(e) => set("travel_km", e.target.value.replace(/\D/g, ""))} className={input} />
            </div>
          </div>
        )}
        <div>
          <label htmlFor="sv-eq" className={lbl}>Equipment</label>
          <textarea id="sv-eq" value={f.equipment} onChange={(e) => set("equipment", e.target.value)} rows={2} maxLength={1000} placeholder="e.g. 2x Pioneer CDJ-3000, DJM-900, 2x QSC K12 speakers, lights / Neve preamps, Pro Tools" className={input} />
        </div>
        <fieldset>
          <legend className={lbl}>Cancellation policy {onsite ? "*" : "(on-site bookings)"}</legend>
          <div className="space-y-2">
            {(Object.keys(CANCELLATION) as Cancellation[]).map((c) => (
              <label key={c} className={`flex items-start gap-3 p-3 rounded-xl border-2 cursor-pointer ${f.cancellation === c ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-900/20" : "border-gray-200 dark:border-zinc-700"}`}>
                <input type="radio" name="cancel" checked={f.cancellation === c} onChange={() => set("cancellation", c)} className="mt-1 accent-emerald-600" />
                <span><span className="block font-bold text-sm text-gray-900 dark:text-white">{CANCELLATION[c].label}</span><span className="text-xs text-gray-600 dark:text-gray-400">{CANCELLATION[c].text}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
      </section>

      <section className={card}>
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">3. Packages</h2>
        <p className="text-sm text-gray-600 dark:text-gray-400 -mt-2">Offer up to three. Most buyers pick the middle one. GRID&apos;s fee is {Math.round(SELLER_FEE_RATE * 100)}% (5% with Premium); buyers see your price with GRID&apos;s {Math.round(BUYER_FEE_RATE * 100)}% service fee included. <HelpLink id="seller-paid" label="When do I get paid?" /></p>
        <div className="grid gap-4 lg:grid-cols-3">
          {f.packages.map((p, i) => {
            const upd = (patch: Partial<Pkg>) => set("packages", f.packages.map((x, j) => (j === i ? { ...x, ...patch } : x)));
            return (
              <div key={p.tier} className={`rounded-xl border-2 p-4 space-y-3 ${p.on ? "border-emerald-500" : "border-gray-200 dark:border-zinc-700 opacity-70"}`}>
                <label className="flex items-center gap-2 font-bold text-gray-900 dark:text-white">
                  <input type="checkbox" checked={p.on} onChange={(e) => upd({ on: e.target.checked })} className="w-5 h-5 accent-emerald-600" /> {TIERS[i].label}
                </label>
                {p.on && (
                  <>
                    <input aria-label={`${TIERS[i].label} name`} value={p.name} onChange={(e) => upd({ name: e.target.value })} maxLength={40} className={input} placeholder="Package name" />
                    <div>
                      <label className="text-xs font-semibold text-gray-600 dark:text-gray-400" htmlFor={`pp-${p.tier}`}>Price (£) *</label>
                      <input id={`pp-${p.tier}`} inputMode="decimal" value={p.price} onChange={(e) => upd({ price: e.target.value.replace(/[^0-9.]/g, "") })} className={input} placeholder="e.g. 150" />
                      {pence(p.price) >= 500 && <p className="text-xs text-gray-500 mt-1">You receive {gbp(Math.round(pence(p.price) * (1 - SELLER_FEE_RATE)))} · buyers see {gbp(withBuyerFee(pence(p.price)))} (fee included)</p>}
                    </div>
                    {remote && (
                      <div className="grid grid-cols-2 gap-2">
                        <div><label className="text-xs font-semibold text-gray-600 dark:text-gray-400" htmlFor={`pd-${p.tier}`}>Delivery (days)</label><input id={`pd-${p.tier}`} inputMode="numeric" value={p.delivery_days} onChange={(e) => upd({ delivery_days: e.target.value.replace(/\D/g, "") })} className={input} /></div>
                        <div><label className="text-xs font-semibold text-gray-600 dark:text-gray-400" htmlFor={`pr-${p.tier}`}>Revisions</label><input id={`pr-${p.tier}`} inputMode="numeric" value={p.revisions} onChange={(e) => upd({ revisions: e.target.value.replace(/\D/g, "") })} className={input} /></div>
                      </div>
                    )}
                    {onsite && (
                      <div><label className="text-xs font-semibold text-gray-600 dark:text-gray-400" htmlFor={`ph-${p.tier}`}>Hours on site</label><input id={`ph-${p.tier}`} inputMode="numeric" value={p.hours} onChange={(e) => upd({ hours: e.target.value.replace(/\D/g, "") })} className={input} /></div>
                    )}
                    <div>
                      <label className="text-xs font-semibold text-gray-600 dark:text-gray-400" htmlFor={`pi-${p.tier}`}>What&apos;s included (one per line)</label>
                      <textarea id={`pi-${p.tier}`} value={p.includes} onChange={(e) => upd({ includes: e.target.value })} rows={4} className={input} placeholder={"Up to 24 stems\nVocal tuning\nWAV + MP3 masters"} />
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
        <div>
          <p className={lbl}>Add-ons (optional extras buyers can tick)</p>
          {f.addons.map((a, i) => (
            <div key={i} className="grid grid-cols-[1fr_110px_auto] gap-2 mb-2">
              <input aria-label="Add-on name" value={a.name} onChange={(e) => set("addons", f.addons.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} maxLength={60} placeholder="e.g. 24-hour rush delivery" className={input} />
              <input aria-label="Add-on price in pounds" inputMode="decimal" value={a.price} onChange={(e) => set("addons", f.addons.map((x, j) => (j === i ? { ...x, price: e.target.value.replace(/[^0-9.]/g, "") } : x)))} placeholder="£" className={input} />
              <button type="button" aria-label="Remove add-on" onClick={() => set("addons", f.addons.filter((_, j) => j !== i))} className="p-3 text-red-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
          {f.addons.length < 6 && <button type="button" onClick={() => set("addons", [...f.addons, { name: "", price: "" }])} className="inline-flex items-center gap-1 text-sm font-bold text-emerald-700 dark:text-emerald-400"><Plus className="w-4 h-4" aria-hidden="true" /> Add an extra</button>}
        </div>
      </section>

      <section className={card}>
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">4. Portfolio and FAQ</h2>
        <div>
          <p className={lbl}>Links to your work (YouTube, SoundCloud, Spotify, your site)</p>
          {f.portfolio.map((u, i) => (
            <div key={i} className="flex gap-2 mb-2">
              <input aria-label={`Portfolio link ${i + 1}`} value={u} onChange={(e) => set("portfolio", f.portfolio.map((x, j) => (j === i ? e.target.value : x)))} placeholder="https://…" inputMode="url" className={input} />
              <button type="button" aria-label="Remove link" onClick={() => set("portfolio", f.portfolio.filter((_, j) => j !== i))} className="p-3 text-red-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
          {f.portfolio.length < 8 && <button type="button" onClick={() => set("portfolio", [...f.portfolio, ""])} className="inline-flex items-center gap-1 text-sm font-bold text-emerald-700 dark:text-emerald-400"><Plus className="w-4 h-4" aria-hidden="true" /> Add a link</button>}
        </div>
        <div>
          <p className={lbl}>Frequently asked questions</p>
          {f.faq.map((x, i) => (
            <div key={i} className="grid gap-2 mb-3 sm:grid-cols-[1fr_1.5fr_auto]">
              <input aria-label="Question" value={x.q} onChange={(e) => set("faq", f.faq.map((y, j) => (j === i ? { ...y, q: e.target.value } : y)))} maxLength={150} placeholder="Question" className={input} />
              <input aria-label="Answer" value={x.a} onChange={(e) => set("faq", f.faq.map((y, j) => (j === i ? { ...y, a: e.target.value } : y)))} maxLength={600} placeholder="Answer" className={input} />
              <button type="button" aria-label="Remove question" onClick={() => set("faq", f.faq.filter((_, j) => j !== i))} className="p-3 text-red-600"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
          {f.faq.length < 8 && <button type="button" onClick={() => set("faq", [...f.faq, { q: "", a: "" }])} className="inline-flex items-center gap-1 text-sm font-bold text-emerald-700 dark:text-emerald-400"><Plus className="w-4 h-4" aria-hidden="true" /> Add a question</button>}
        </div>
      </section>

      {error && <p role="alert" className="rounded-xl bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 p-3 text-sm">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy || uploading} className="px-8 py-3.5 rounded-full font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60">
          {busy ? "Saving…" : f.id ? "Save changes" : "Publish service"}
        </button>
        <Link href={f.id ? `/services/${f.id}` : "/services"} className="text-sm font-semibold text-gray-600 dark:text-gray-400 hover:underline">Cancel</Link>
        {firstPrice >= 500 && <span className="text-sm text-gray-500">Buyers see &ldquo;From {gbp(Math.min(...f.packages.filter((p) => p.on && pence(p.price) >= 500).map((p) => withBuyerFee(pence(p.price)))))}&rdquo; incl. fees</span>}
      </div>
    </form>
  );
}
