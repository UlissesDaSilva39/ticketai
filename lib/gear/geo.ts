// Server-only: UK postcode area → map point, using the free postcodes.io
// service (Office for National Statistics data). Results are cached in memory.
const BASE = () => process.env.POSTCODES_API_BASE || "https://api.postcodes.io";
const cache = new Map<string, { lat: number; lng: number; place: string | null } | null>();

export async function locateArea(area: string): Promise<{ lat: number; lng: number; place: string | null } | null> {
  if (cache.has(area)) return cache.get(area)!;
  try {
    const res = await fetch(`${BASE()}/outcodes/${encodeURIComponent(area)}`, { cache: "no-store", signal: AbortSignal.timeout(4000) });
    if (!res.ok) {
      if (res.status === 404) cache.set(area, null);
      return null;
    }
    const r = (await res.json()).result;
    const v = r && typeof r.latitude === "number" ? { lat: r.latitude, lng: r.longitude, place: (r.admin_district?.[0] as string) ?? null } : null;
    cache.set(area, v);
    return v;
  } catch {
    return null;
  }
}
