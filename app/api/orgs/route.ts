import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { entitlement } from "@/lib/entitlements/server";
import { rateLimitShared } from "@/lib/rate-limit-shared";
import { ORG_KINDS, slugify } from "@/lib/orgs/core";
import { currentUser, logOrg } from "@/lib/orgs/server";

export const dynamic = "force-dynamic";

// POST /api/orgs { name, kind, city } : create an organisation; you become its owner.
export async function POST(req: NextRequest) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  if (!(await rateLimitShared(`orgs:${user.id}`, 10, 24 * 60 * 60 * 1000)).ok) return NextResponse.json({ error: "Try again tomorrow." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const name = typeof b.name === "string" ? b.name.trim().replace(/\s+/g, " ").slice(0, 80) : "";
  if (name.length < 2) return NextResponse.json({ error: "Give your organisation a name." }, { status: 400 });
  const kind = ORG_KINDS.find((k) => k.id === b.kind)?.id ?? "other";
  const city = typeof b.city === "string" ? b.city.trim().slice(0, 80) || null : null;
  const admin = createAdminClient();
  const [max, { count }] = await Promise.all([
    entitlement(user.id, "orgs_owned").then(Number),
    admin.from("org_members").select("org_id", { count: "exact", head: true }).eq("user_id", user.id).eq("role", "owner").eq("status", "active"),
  ]);
  if ((count ?? 0) >= max) return NextResponse.json({ error: `Your plan lets you own ${max} organisation${max === 1 ? "" : "s"}. Upgrade for more.`, upgrade: "/pro" }, { status: 402 });
  let slug = slugify(name);
  for (let i = 0; i < 5; i++) {
    const { data: clash } = await admin.from("orgs").select("id").eq("slug", slug).maybeSingle();
    if (!clash) break;
    slug = `${slugify(name).slice(0, 34)}-${Math.random().toString(36).slice(2, 6)}`;
  }
  const { data: org, error } = await admin.from("orgs").insert({ name, slug, kind, city, created_by: user.id }).select("id, slug").single();
  if (error || !org) return NextResponse.json({ error: "GRID Business isn't switched on yet." }, { status: 503 });
  await admin.from("org_members").insert({ org_id: org.id, user_id: user.id, role: "owner", status: "active", joined_at: new Date().toISOString() });
  await logOrg(org.id, user.id, "org.create", null, { name });
  return NextResponse.json({ id: org.id, slug: org.slug });
}
