import { NextRequest, NextResponse } from "next/server";
import { me } from "../_auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { DAILY_SHARES, PLACES, isTemplate } from "@/lib/create/core";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f-]{36}$/i;
const KINDS = ["song", "part", "listing", "milestone", "profile"];
const TO = ["grid", "instagram", "tiktok", "x", "share", "download"];

// GET: recent drafts and shares.
export async function GET() {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { data } = await createAdminClient().from("share_drafts").select("id, template, source_kind, source_id, clip_start, clip_len, captions, shared_to, post_id, updated_at").eq("user_id", user.id).order("updated_at", { ascending: false }).limit(12);
  return NextResponse.json({ drafts: data ?? [] });
}

// POST { id?, template, sourceKind, sourceId, clipStart, clipLen, captions, sharedTo?, postId? } : save a draft, or record where it went.
// New pieces of content are limited to 10 a day.
export async function POST(req: NextRequest) {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const admin = createAdminClient();
  const caps = Object.fromEntries(PLACES.map((p) => [p.id, String(b.captions?.[p.id] ?? "").slice(0, p.max)]));
  const to = (Array.isArray(b.sharedTo) ? b.sharedTo : []).filter((t: unknown) => TO.includes(String(t)));
  // Only what was sent is changed (recording a share keeps the captions and the clip).
  const fields: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
    ...(b.clipStart !== undefined ? { clip_start: Math.max(0, Math.min(36000, Number(b.clipStart) || 0)) } : {}),
    ...(b.clipLen !== undefined ? { clip_len: Math.max(5, Math.min(30, Math.round(Number(b.clipLen) || 20))) } : {}),
    ...(b.captions && typeof b.captions === "object" ? { captions: caps } : {}),
    ...(UUID.test(String(b.postId ?? "")) ? { post_id: b.postId } : {}),
  };
  if (b.id) {
    if (!UUID.test(String(b.id))) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const { data: cur } = await admin.from("share_drafts").select("shared_to").eq("id", b.id).eq("user_id", user.id).maybeSingle();
    if (!cur) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const shared = [...new Set([...((cur.shared_to as string[]) ?? []), ...to])];
    await admin.from("share_drafts").update({ ...fields, shared_to: shared }).eq("id", b.id).eq("user_id", user.id);
    return NextResponse.json({ id: b.id });
  }
  if (!isTemplate(b.template) || !KINDS.includes(b.sourceKind) || typeof b.sourceId !== "string") return NextResponse.json({ error: "Pick a moment and the music." }, { status: 400 });
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const { count } = await admin.from("share_drafts").select("id", { count: "exact", head: true }).eq("user_id", user.id).gte("created_at", since);
  if ((count ?? 0) >= DAILY_SHARES) return NextResponse.json({ error: `You can create up to ${DAILY_SHARES} pieces of content a day. Try again tomorrow.` }, { status: 429 });
  const { data, error } = await admin.from("share_drafts").insert({ user_id: user.id, template: b.template, source_kind: b.sourceKind, source_id: String(b.sourceId).slice(0, 80), shared_to: to, clip_start: 0, clip_len: 20, captions: caps, ...fields }).select("id").single();
  if (error || !data) return NextResponse.json({ error: "Couldn't save." }, { status: 500 });
  return NextResponse.json({ id: data.id });
}
