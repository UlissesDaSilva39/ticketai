// Strict server-side checks for service listings. Everything a seller sends is
// cleaned and limited here; nothing is trusted from the browser.
import { CATEGORIES, MAX_PRICE_PENCE, MIN_PRICE_PENCE, SERVICE_GENRES, isCancellation, isCategory, withBuyerFee, type Addon, type Package, type Tier } from "./catalog";
import { misleadingPriceClaim } from "@/lib/pricing/claims";

const text = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max) : "";
const int = (v: unknown, min: number, max: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};
export const httpsUrl = (v: unknown) => {
  const s = text(v, 500);
  try {
    const u = new URL(s);
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
};

export type ListingInput = {
  category: string;
  specialty: string;
  title: string;
  description: string;
  genres: string[];
  mode: "remote" | "onsite" | "both";
  city: string | null;
  travel_km: number | null;
  equipment: string | null;
  cover_url: string | null;
  portfolio: string[];
  faq: { q: string; a: string }[];
  packages: Package[];
  addons: Addon[];
  cancellation: string;
};

export function validateListing(b: Record<string, unknown>): { ok: true; row: ListingInput } | { ok: false; error: string } {
  if (!isCategory(b.category)) return { ok: false, error: "Choose a category." };
  const specialty = text(b.specialty, 40);
  if (!CATEGORIES[b.category].specialties.includes(specialty)) return { ok: false, error: "Choose a speciality." };
  const title = text(b.title, 90);
  if (title.length < 8) return { ok: false, error: "Give your service a title (at least 8 characters)." };
  const description = text(b.description, 4000);
  if (description.length < 30) return { ok: false, error: "Describe your service (at least 30 characters)." };
  const mode = b.mode === "remote" || b.mode === "onsite" || b.mode === "both" ? b.mode : null;
  if (!mode) return { ok: false, error: "Choose remote, on-site or both." };
  const city = text(b.city, 80) || null;
  if (mode !== "remote" && !city) return { ok: false, error: "Add the city you work from for on-site bookings." };
  const genres = (Array.isArray(b.genres) ? b.genres : []).map((g) => text(g, 30)).filter((g) => SERVICE_GENRES.includes(g)).slice(0, 6);
  const portfolio = (Array.isArray(b.portfolio) ? b.portfolio : []).map(httpsUrl).filter((u): u is string => !!u).slice(0, 8);
  const faq = (Array.isArray(b.faq) ? b.faq : [])
    .map((f) => ({ q: text((f as { q?: unknown })?.q, 150), a: text((f as { a?: unknown })?.a, 600) }))
    .filter((f) => f.q && f.a)
    .slice(0, 8);

  const raw = Array.isArray(b.packages) ? b.packages : [];
  const seen = new Set<Tier>();
  const packages: Package[] = [];
  for (const p of raw.slice(0, 3)) {
    const r = p as Record<string, unknown>;
    const tier = r.tier === "basic" || r.tier === "standard" || r.tier === "premium" ? (r.tier as Tier) : null;
    if (!tier || seen.has(tier)) continue;
    const price = int(r.price_pence, MIN_PRICE_PENCE, MAX_PRICE_PENCE);
    if (price === null) return { ok: false, error: `Each package needs a price between £${MIN_PRICE_PENCE / 100} and £${MAX_PRICE_PENCE / 100}.` };
    seen.add(tier);
    packages.push({
      tier,
      name: text(r.name, 40) || tier[0].toUpperCase() + tier.slice(1),
      price_pence: price,
      delivery_days: int(r.delivery_days, 1, 90) ?? 7,
      revisions: int(r.revisions, 0, 10) ?? 1,
      hours: int(r.hours, 1, 24) ?? 2,
      includes: (Array.isArray(r.includes) ? r.includes : []).map((x) => text(x, 80)).filter(Boolean).slice(0, 8),
    });
  }
  if (!packages.length) return { ok: false, error: "Add at least one package with a price." };
  packages.sort((a, z) => ["basic", "standard", "premium"].indexOf(a.tier) - ["basic", "standard", "premium"].indexOf(z.tier));

  const addons: Addon[] = (Array.isArray(b.addons) ? b.addons : [])
    .map((a, i) => {
      const r = a as Record<string, unknown>;
      const name = text(r.name, 60);
      const price = int(r.price_pence, 100, 100_000);
      return name && price !== null ? { id: `a${i + 1}`, name, price_pence: price } : null;
    })
    .filter((a): a is Addon => !!a)
    .slice(0, 6);

  // No advertised price lower than the cheapest package a buyer can book (fee included).
  const claim = misleadingPriceClaim([title, description], Math.min(...packages.map((p) => withBuyerFee(p.price_pence))));
  if (claim) return { ok: false, error: claim };

  return {
    ok: true,
    row: {
      category: b.category,
      specialty,
      title,
      description,
      genres,
      mode,
      city,
      travel_km: mode === "remote" ? null : int(b.travel_km, 0, 2000) ?? 25,
      equipment: text(b.equipment, 1000) || null,
      cover_url: b.cover_url ? httpsUrl(b.cover_url) : null,
      portfolio,
      faq,
      packages,
      addons,
      cancellation: isCancellation(b.cancellation) ? b.cancellation : "moderate",
    },
  };
}
