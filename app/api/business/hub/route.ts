import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { currentUser } from "@/lib/orgs/server";
import { can, kindLabel, roleLabel, type Role } from "@/lib/orgs/core";
import { tileStat } from "@/lib/orgs/spend";
import { limitsFor, settingsFor } from "@/lib/orgs/admin-server";
import { hiddenUserIds } from "@/lib/privacy/blocks";

export const dynamic = "force-dynamic";

const ARTIST_ROLES = ["artist", "dj", "vocalist", "musician", "band"];
const clean = (v: string | null) => (v ?? "").replace(/[^\p{L}\p{N} &'-]/gu, "").trim().slice(0, 40);

type P = { id: string; full_name: string | null; username: string | null; avatar_url: string | null; role: string | null; city: string | null; genre: string | null; music_roles: string[] | null };

/** Real GRID artists for Talent Discovery, filtered by genre and city. */
async function artists(me: string | null, genre: string, city: string) {
  const admin = createAdminClient();
  const cols = "id, full_name, username, avatar_url, role, city, genre, music_roles";
  const settled = await Promise.all([
    admin.from("profiles").select(cols).in("role", ARTIST_ROLES).limit(150),
    admin.from("profiles").select(cols).contains("music_roles", ["artist"]).limit(150),
    admin.from("profiles").select(cols).contains("music_roles", ["dj"]).limit(150),
  ]);
  const hidden = new Set(me ? await hiddenUserIds(me).catch(() => [] as string[]) : []);
  const seen = new Map<string, P>();
  for (const r of settled) for (const p of (r.data ?? []) as P[]) if (p.username && p.id !== me && !hidden.has(p.id)) seen.set(p.id, p);
  const g = genre.toLowerCase(), c = city.toLowerCase();
  return [...seen.values()]
    .filter((p) => (!g || (p.genre ?? "").toLowerCase().includes(g)) && (!c || (p.city ?? "").toLowerCase().includes(c)))
    .sort((a, b) => Number(!!b.avatar_url) - Number(!!a.avatar_url) || Number(!!b.genre) - Number(!!a.genre) || (a.full_name ?? a.username ?? "").localeCompare(b.full_name ?? b.username ?? ""))
    .slice(0, 20)
    .map((p) => ({
      id: p.id, username: p.username, avatar: p.avatar_url,
      name: p.full_name && !p.full_name.includes("@") ? p.full_name : p.username,
      roles: [...new Set([...(p.music_roles ?? []), ...(p.role && ARTIST_ROLES.includes(p.role) ? [p.role] : [])])].filter((x) => ARTIST_ROLES.includes(x)).slice(0, 3),
      genre: p.genre, city: p.city,
    }));
}

async function quietCount(q: PromiseLike<{ count: number | null; error: unknown }>) {
  const r = await q;
  return r.error ? null : r.count ?? 0;
}

// GET /api/business/hub?genre=&city= : the Business page — your organisations, your apps' to-dos, and real artists.
export async function GET(req: NextRequest) {
  const genre = clean(req.nextUrl.searchParams.get("genre"));
  const city = clean(req.nextUrl.searchParams.get("city"));
  const user = await currentUser();
  const list = await artists(user?.id ?? null, genre, city);
  if (!user) return NextResponse.json({ signedIn: false, orgs: [], stats: null, artists: list });

  const admin = createAdminClient();
  const head = { count: "exact" as const, head: true };
  const now = new Date().toISOString();
  const { data: mine } = await admin.from("org_members").select("org_id, role, status").eq("user_id", user.id).eq("status", "active").limit(50);
  const ids = (mine ?? []).map((m) => m.org_id as string);
  const { data: orgRows } = ids.length ? await admin.from("orgs").select("id, name, slug, kind, city").in("id", ids) : { data: [] };
  const roleOf = new Map((mine ?? []).map((m) => [m.org_id as string, m.role as Role]));
  const adminOf = ids.filter((i) => can(roleOf.get(i), "manage_team"));
  const { data: waiting } = adminOf.length ? await admin.from("org_spend_requests").select("org_id, requester_id").in("org_id", adminOf).eq("status", "waiting").limit(500) : { data: [] };
  const limits = new Map<string, number | null>();
  await Promise.all(ids.slice(0, 10).map(async (id) => { const st = await settingsFor(id); limits.set(id, (await limitsFor(id, st))(user.id, roleOf.get(id) ?? "viewer")); }));
  const orgs = (orgRows ?? []).map((o) => ({
    id: o.id as string, name: o.name as string, slug: o.slug as string, kind: kindLabel(o.kind as string), city: (o.city as string | null) ?? null,
    role: roleLabel(roleOf.get(o.id as string) ?? "viewer"), isAdmin: adminOf.includes(o.id as string),
    waiting: (waiting ?? []).filter((w) => w.org_id === o.id && w.requester_id !== user.id).length,
    limitPence: limits.get(o.id as string) ?? null,
  })).sort((a, b) => Number(b.isAdmin) - Number(a.isAdmin) || b.waiting - a.waiting || a.name.localeCompare(b.name));

  const [sell, services, hire, ads, groups] = await Promise.all([
    quietCount(admin.from("marketplace_orders").select("id", head).eq("seller_id", user.id).eq("status", "paid").is("shipped_at", null).is("released_at", null).is("refunded_at", null)),
    quietCount(admin.from("service_orders").select("id", head).eq("seller_id", user.id).eq("status", "booked")),
    quietCount(admin.from("opportunities").select("id", head).eq("created_by", user.id)),
    quietCount(admin.from("boosts").select("id", head).eq("owner_id", user.id).eq("status", "active").gt("ends_at", now)),
    quietCount(admin.from("grid_groups").select("id", head).eq("owner_id", user.id)),
  ]);
  const stats = {
    sell: tileStat("sell", sell), services: tileStat("services", services), hire: tileStat("hire", hire),
    ads: tileStat("ads", ads), groups: tileStat("groups", groups),
  };
  return NextResponse.json({ signedIn: true, orgs, stats, artists: list }, { headers: { "Cache-Control": "private, no-store" } });
}
