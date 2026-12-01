import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimitShared } from "@/lib/rate-limit-shared";
import { getTier } from "@/lib/pro";
import { promotedIds } from "@/lib/promote/server";
import { GROUP_LIMITS, RESERVED_SLUGS, isGroupCategory, slugifyGroup, type Group } from "@/lib/groups/catalog";
import { GROUP_FIELDS, cleanText, currentUser, fail, notReady } from "@/lib/groups/server";

export const dynamic = "force-dynamic";

// GET /api/groups?q=&category=  → discover list (+ "mine" when signed in)
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const admin = createAdminClient();
  let q = admin.from("grid_groups").select(GROUP_FIELDS).order("member_count", { ascending: false }).limit(200);
  const category = sp.get("category");
  if (isGroupCategory(category)) q = q.eq("category", category);
  const { data, error } = await q;
  if (error) {
    // Tables not created yet: still say who is signed in, so members aren't sent to the login page.
    const u = await currentUser().catch(() => null);
    return NextResponse.json({ groups: [], setupPending: true, signedIn: !!u });
  }

  const words = (sp.get("q") ?? "").toLowerCase().slice(0, 60).split(/\s+/).filter(Boolean);
  let groups = (data ?? []) as Group[];
  if (words.length) groups = groups.filter((g) => words.every((w) => `${g.name} ${g.description} ${g.city ?? ""}`.toLowerCase().includes(w)));

  // Promoted groups first, then GRID's official groups, then the most active.
  const boosted = new Set(await promotedIds("group").catch(() => [] as string[]));
  const score = (g: Group) => (boosted.has(g.id) ? 2 : 0) + (g.official ? 1 : 0);
  groups.sort((a, b) => score(b) - score(a) || b.member_count - a.member_count || +new Date(b.last_post_at ?? 0) - +new Date(a.last_post_at ?? 0));

  const user = await currentUser();
  let status: Record<string, string> = {};
  if (user) {
    const { data: m } = await admin.from("grid_group_members").select("group_id, status, role").eq("user_id", user.id);
    status = Object.fromEntries((m ?? []).filter((r) => r.status !== "banned").map((r) => [r.group_id, r.status === "pending" ? "pending" : r.role === "member" ? "member" : r.role]));
  }

  return NextResponse.json({
    groups: groups.map((g) => ({ ...g, rules: undefined, promoted: boosted.has(g.id), my: status[g.id] ?? null })),
    signedIn: !!user,
  });
}

// POST /api/groups { name, description, category, city, visibility, rules }
export async function POST(req: NextRequest) {
  const user = await currentUser();
  if (!user) return fail("Please log in to create a group.", 401);
  if (!(await rateLimitShared(`group-new:${user.id}`, 5, 60 * 60 * 1000)).ok) return fail("Too many attempts. Try again later.", 429);

  const b = await req.json().catch(() => ({}));
  const name = cleanText(b.name, 80).replace(/\s+/g, " ");
  const description = cleanText(b.description, 500);
  const rules = cleanText(b.rules, 2000);
  const city = cleanText(b.city, 60) || null;
  if (name.length < 3) return fail("Give your group a name (at least 3 characters).");
  if (description.length < 20) return fail("Describe your group in a sentence or two (at least 20 characters).");
  if (!isGroupCategory(b.category)) return fail("Choose who the group is for.");
  const visibility = b.visibility === "private" ? "private" : "public";

  const admin = createAdminClient();
  const tier = await getTier(user.id).catch(() => "free" as const);
  const limit = GROUP_LIMITS[tier] ?? GROUP_LIMITS.free;
  const { count, error: countErr } = await admin.from("grid_groups").select("id", { count: "exact", head: true }).eq("owner_id", user.id);
  if (countErr) return notReady("count", countErr);
  if ((count ?? 0) >= limit) {
    return NextResponse.json(
      { error: tier === "premium" ? `You can run up to ${limit} groups.` : `Your plan lets you run ${limit} group${limit === 1 ? "" : "s"}. Upgrade to run more.`, upgrade: tier !== "premium" },
      { status: 403 }
    );
  }

  const base = slugifyGroup(name) || "group";
  let slug = base.length >= 3 && !RESERVED_SLUGS.has(base) ? base : `${base}-group`;
  for (let i = 2; i < 50; i++) {
    const { data } = await admin.from("grid_groups").select("id").eq("slug", slug).maybeSingle();
    if (!data) break;
    slug = `${base}-${i}`;
  }

  const insert = (s: string) =>
    admin.from("grid_groups").insert({ slug: s, name, description, rules, category: b.category, city, visibility, owner_id: user.id, member_count: 1 }).select("id, slug").single();
  let { data, error } = await insert(slug);
  // Someone took this address a moment ago: try once more with a short random ending.
  if (error?.code === "23505") ({ data, error } = await insert(`${base.slice(0, 70)}-${Math.random().toString(36).slice(2, 6)}`));
  if (error || !data) return notReady("create", error);
  const { error: memberErr } = await admin.from("grid_group_members").insert({ group_id: data.id, user_id: user.id, role: "owner", status: "active" });
  if (memberErr) {
    // Never leave a group without its owner: undo and report the real reason.
    await admin.from("grid_groups").delete().eq("id", data.id);
    return notReady("create-owner", memberErr);
  }
  return NextResponse.json(data);
}
