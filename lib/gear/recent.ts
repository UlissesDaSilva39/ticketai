// "Recently viewed" gear, kept only in this browser (never sent to GRID).
export type RecentGear = { id: string; title: string; pricePence: number; photo: string | null; dept: string };
const KEY = "grid:gear:recent";
export const MAX_RECENT = 8;

export function readRecent(): RecentGear[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => x && typeof x.id === "string" && typeof x.title === "string").slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

export function addRecent(item: RecentGear) {
  try {
    const list = [item, ...readRecent().filter((x) => x.id !== item.id)].slice(0, MAX_RECENT);
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* private mode: skip */
  }
}

export function clearRecent() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}
