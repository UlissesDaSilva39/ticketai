"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ImagePlus, X } from "lucide-react";
import { uploadMedia } from "@/components/grid/media";
import { CONDITIONS, DEPARTMENTS, MAX_PHOTOS, departmentById, gearMoney } from "@/lib/gear/catalog";

const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm p-5 space-y-4";
const field = "mt-1 w-full rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500";
const label = "block text-sm font-semibold text-gray-800 dark:text-gray-200";
const gbp = (p: number) => `£${(p / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const toPence = (v: string) => (v.trim() === "" ? null : Math.round(Number(v.replace(/[£,\s]/g, "")) * 100));

export default function SellGearForm({ feeRate }: { feeRate: number }) {
  const router = useRouter();
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [f, setF] = useState({ title: "", department: "", category: "", brand: "", model: "", year: "", condition: "", includes: "", description: "", price: "", quantity: "1", accepts_offers: false, min_offer: "", delivery: true, shipping: "", collection: false, postcode: "", location: "", seller_type: "private", returns_days: "", confirm_own: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const dept = departmentById(f.department);

  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    setError("");
    try {
      for (const file of [...files].slice(0, MAX_PHOTOS - photos.length)) {
        if (!file.type.startsWith("image/")) continue;
        const up = await uploadMedia(file);
        setPhotos((p) => [...p, up.url].slice(0, MAX_PHOTOS));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const price = toPence(f.price) ?? 0;
  const ship = f.delivery ? toPence(f.shipping) ?? 0 : 0;
  const money = gearMoney(price, 0, feeRate);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const body = {
      title: f.title, department: f.department, category: f.category, brand: f.brand, model: f.model, year: f.year, condition: f.condition, includes: f.includes, description: f.description,
      price_pence: toPence(f.price), quantity: Number(f.quantity) || 1, accepts_offers: f.accepts_offers, min_offer_pence: f.accepts_offers ? toPence(f.min_offer) : null,
      delivery: f.delivery, shipping_pence: f.delivery ? ship : null, collection: f.collection, postcode: f.postcode, location: f.location, seller_type: f.seller_type,
      returns_days: f.returns_days, photos, confirm_own: f.confirm_own,
    };
    const res = await fetch("/api/marketplace/gear", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const d = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res?.ok) return setError(d?.error || "Couldn't publish. Please try again.");
    router.push(`/marketplace/gear/${d.id}?listed=1`);
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <section className={card} aria-labelledby="s-photos">
        <h2 id="s-photos" className="font-bold text-gray-900 dark:text-white">Photos <span className="font-normal text-gray-500 text-sm">({photos.length}/{MAX_PHOTOS})</span></h2>
        <p className="text-sm text-gray-500 -mt-3">Photos of the actual item, in good light: front, back, serial number and any marks.</p>
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
          {photos.map((p, i) => (
            <div key={p} className="relative aspect-square rounded-xl overflow-hidden bg-gray-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p} alt={`Photo ${i + 1}`} className="w-full h-full object-cover" />
              {i === 0 && <span className="absolute bottom-1 left-1 px-1.5 rounded bg-black/70 text-white text-[10px] font-bold">Main</span>}
              <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => setPhotos((xs) => xs.filter((x) => x !== p))} className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 text-white grid place-items-center"><X className="w-3.5 h-3.5" /></button>
            </div>
          ))}
          {photos.length < MAX_PHOTOS && (
            <label className="aspect-square rounded-xl border-2 border-dashed border-gray-300 dark:border-zinc-700 grid place-items-center text-center text-xs text-gray-500 cursor-pointer hover:border-emerald-500">
              <span><ImagePlus className="w-6 h-6 mx-auto text-emerald-600" aria-hidden="true" />{uploading ? "Uploading…" : "Add photos"}</span>
              <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => void addPhotos(e.target.files)} aria-label="Add photos" />
            </label>
          )}
        </div>
      </section>

      <section className={card} aria-labelledby="s-what">
        <h2 id="s-what" className="font-bold text-gray-900 dark:text-white">What is it?</h2>
        <label className={label}>Title<input required value={f.title} onChange={(e) => set("title", e.target.value)} maxLength={120} placeholder="e.g. Pioneer DJ CDJ-3000" className={field} /></label>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className={label}>Section<select required value={f.department} onChange={(e) => { set("department", e.target.value); set("category", ""); }} className={field}><option value="">Choose…</option>{DEPARTMENTS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}</select></label>
          <label className={label}>Type<select required value={f.category} onChange={(e) => set("category", e.target.value)} disabled={!dept} className={field}><option value="">Choose…</option>{dept?.categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
          <label className={label}>Brand<input value={f.brand} onChange={(e) => set("brand", e.target.value)} maxLength={60} placeholder="e.g. Pioneer DJ" className={field} /></label>
          <label className={label}>Model<input value={f.model} onChange={(e) => set("model", e.target.value)} maxLength={80} placeholder="e.g. CDJ-3000" className={field} /></label>
          <label className={label}>Year <span className="font-normal text-gray-500">(optional)</span><input inputMode="numeric" value={f.year} onChange={(e) => set("year", e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="e.g. 2023" className={field} /></label>
          <label className={label}>What&apos;s included <span className="font-normal text-gray-500">(optional)</span><input value={f.includes} onChange={(e) => set("includes", e.target.value)} maxLength={300} placeholder="e.g. Power cable, original box" className={field} /></label>
        </div>
        <fieldset>
          <legend className={label}>Condition</legend>
          <div className="mt-1 grid sm:grid-cols-2 gap-2">
            {CONDITIONS.map((c) => (
              <label key={c.id} className={`rounded-xl border-2 p-2.5 cursor-pointer text-sm ${f.condition === c.id ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-900/20" : "border-gray-200 dark:border-zinc-700"}`}>
                <input type="radio" name="condition" value={c.id} checked={f.condition === c.id} onChange={() => set("condition", c.id)} className="sr-only" />
                <span className="block font-bold text-gray-900 dark:text-white">{c.label}</span><span className="text-xs text-gray-600 dark:text-gray-400">{c.detail}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className={label}>Description<textarea value={f.description} onChange={(e) => set("description", e.target.value)} rows={5} maxLength={2000} placeholder="Honest details: how it's been used, any marks or faults, mods, why you're selling." className={field} /></label>
      </section>

      <section className={card} aria-labelledby="s-price">
        <h2 id="s-price" className="font-bold text-gray-900 dark:text-white">Price</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className={label}>Price (£)<input required inputMode="decimal" value={f.price} onChange={(e) => set("price", e.target.value)} placeholder="e.g. 1750" className={field} /></label>
          <label className={label}>How many?<input inputMode="numeric" value={f.quantity} onChange={(e) => set("quantity", e.target.value.replace(/\D/g, "").slice(0, 3))} className={field} /></label>
        </div>
        <label className="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200"><input type="checkbox" checked={f.accepts_offers} onChange={(e) => set("accepts_offers", e.target.checked)} className="w-4 h-4 accent-emerald-600" />Accept offers</label>
        {f.accepts_offers && <label className={label}>Lowest offer you&apos;ll consider (£) <span className="font-normal text-gray-500">(optional, private)</span><input inputMode="decimal" value={f.min_offer} onChange={(e) => set("min_offer", e.target.value)} className={field} /></label>}
        {price > 0 && (
          <dl className="rounded-xl bg-gray-50 dark:bg-zinc-800 p-3 text-sm space-y-1" aria-label="What you'll receive">
            <div className="flex justify-between"><dt>Buyer pays</dt><dd className="font-semibold">{gbp(price)}{ship ? ` + ${gbp(ship)} delivery` : ""}</dd></div>
            <div className="flex justify-between text-gray-600 dark:text-gray-400"><dt>GRID fee ({Math.round(feeRate * 1000) / 10}%{feeRate < 0.06 ? ", Premium" : ""})</dt><dd>−{gbp(money.fee)}</dd></div>
            <div className="flex justify-between font-bold text-emerald-700 dark:text-emerald-400"><dt>You receive</dt><dd>{gbp(money.sellerGets + ship)}</dd></div>
            {feeRate >= 0.06 && <p className="text-xs text-gray-500">Premium members pay half: 3%. <Link href="/pro" className="underline">See Premium</Link></p>}
          </dl>
        )}
      </section>

      <section className={card} aria-labelledby="s-get">
        <h2 id="s-get" className="font-bold text-gray-900 dark:text-white">Delivery and collection</h2>
        <label className="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200"><input type="checkbox" checked={f.delivery} onChange={(e) => set("delivery", e.target.checked)} className="w-4 h-4 accent-emerald-600" />I&apos;ll send it with tracked delivery (UK)</label>
        {f.delivery && <label className={label}>Delivery cost (£, 0 = free)<input inputMode="decimal" value={f.shipping} onChange={(e) => set("shipping", e.target.value)} placeholder="e.g. 25" className={field} /></label>}
        <label className="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200"><input type="checkbox" checked={f.collection} onChange={(e) => set("collection", e.target.checked)} className="w-4 h-4 accent-emerald-600" />Buyers can collect it</label>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className={label}>Postcode {f.collection ? "" : <span className="font-normal text-gray-500">(optional)</span>}<input value={f.postcode} onChange={(e) => set("postcode", e.target.value)} maxLength={8} placeholder="e.g. E8 1AB" className={field} /><span className="block text-xs font-normal text-gray-500">Only the first part (E8) is shown.</span></label>
          <label className={label}>Town or area <span className="font-normal text-gray-500">(optional)</span><input value={f.location} onChange={(e) => set("location", e.target.value)} maxLength={80} placeholder="e.g. Hackney, London" className={field} /></label>
        </div>
      </section>

      <section className={card} aria-labelledby="s-you">
        <h2 id="s-you" className="font-bold text-gray-900 dark:text-white">About you</h2>
        <fieldset className="space-y-2 text-sm">
          <legend className="sr-only">I&apos;m selling as</legend>
          <label className="flex items-start gap-2"><input type="radio" name="st" checked={f.seller_type === "private"} onChange={() => set("seller_type", "private")} className="mt-0.5 accent-emerald-600" /><span><b>A private person</b><span className="block text-xs text-gray-500">Selling my own gear now and then. It must be as described.</span></span></label>
          <label className="flex items-start gap-2"><input type="radio" name="st" checked={f.seller_type === "business"} onChange={() => set("seller_type", "business")} className="mt-0.5 accent-emerald-600" /><span><b>A business</b> (shop, rental company, studio selling stock)<span className="block text-xs text-gray-500">UK law: buyers can cancel within at least 14 days of receiving it. You&apos;ll show as a Shop.</span></span></label>
        </fieldset>
        <label className={label}>Returns window (days) <span className="font-normal text-gray-500">{f.seller_type === "business" ? "(at least 14)" : "(optional)"}</span><input inputMode="numeric" value={f.returns_days} onChange={(e) => set("returns_days", e.target.value.replace(/\D/g, "").slice(0, 2))} placeholder={f.seller_type === "business" ? "14" : "No returns"} className={field} /></label>
        <label className="flex items-start gap-2 text-sm text-gray-800 dark:text-gray-200"><input type="checkbox" checked={f.confirm_own} onChange={(e) => set("confirm_own", e.target.checked)} className="mt-0.5 w-4 h-4 accent-emerald-600" /><span>This gear is mine to sell, it isn&apos;t stolen or fake, and the photos are of the actual item. I agree to the <Link href="/terms#sellers" className="underline">selling terms</Link>.</span></label>
      </section>

      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
      <button type="submit" disabled={busy || uploading || !f.confirm_own} className="w-full py-3 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50">{busy ? "Publishing…" : "Publish listing"}</button>
    </form>
  );
}
