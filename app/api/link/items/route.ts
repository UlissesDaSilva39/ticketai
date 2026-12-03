import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { linkOwner } from "@/lib/link/auth";
import { MAX_LINKS, safeUrl } from "@/lib/link/core";
import { clean } from "@/lib/support/input";

export const dynamic = "force-dynamic";

// POST /api/link/items { title, url }: add a link to your GRID Link.
export async function POST(req: NextRequest) {
  const gate = await linkOwner();
  if ("response" in gate) return gate.response;
  const b = await req.json().catch(() => ({}));
  const title = clean(b.title, 80);
  const url = safeUrl(clean(b.url, 500));
  if (!title) return NextResponse.json({ error: "Give the link a title." }, { status: 400 });
  if (!url) return NextResponse.json({ error: "That doesn't look like a web address (https://…)." }, { status: 400 });
  const admin = createAdminClient();
  const { count } = await admin.from("link_items").select("id", { count: "exact", head: true }).eq("user_id", gate.user.id);
  if ((count ?? 0) >= MAX_LINKS) return NextResponse.json({ error: `You can have up to ${MAX_LINKS} links.` }, { status: 400 });
  const { data, error } = await admin.from("link_items").insert({ user_id: gate.user.id, title, url, position: count ?? 0 }).select("id, title, url, position, active").single();
  if (error) return NextResponse.json({ error: "Couldn't add the link." }, { status: 500 });
  return NextResponse.json({ ok: true, item: data });
}

// PUT /api/link/items { order: [id, id, …] }: reorder your links.
export async function PUT(req: NextRequest) {
  const gate = await linkOwner();
  if ("response" in gate) return gate.response;
  const b = await req.json().catch(() => ({}));
  const order: string[] = Array.isArray(b.order) ? b.order.filter((x: unknown) => typeof x === "string").slice(0, MAX_LINKS * 2) : [];
  const admin = createAdminClient();
  await Promise.all(order.map((id, position) => admin.from("link_items").update({ position }).eq("id", id).eq("user_id", gate.user.id)));
  return NextResponse.json({ ok: true });
}
