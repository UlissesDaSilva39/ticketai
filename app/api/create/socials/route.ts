import { NextRequest, NextResponse } from "next/server";
import { me } from "../_auth";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
const RULES = { instagram: /^[A-Za-z0-9._]{1,30}$/, tiktok: /^[A-Za-z0-9._]{1,24}$/, x: /^[A-Za-z0-9_]{1,15}$/ } as const;

// PUT { instagram, tiktok, x, allowTagging } : your handles, and whether collaborators may tag you (off by default).
export async function PUT(req: NextRequest) {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const row: Record<string, unknown> = { user_id: user.id, allow_tagging: b.allowTagging === true, updated_at: new Date().toISOString() };
  for (const k of Object.keys(RULES) as (keyof typeof RULES)[]) {
    const v = String(b[k] ?? "").trim().replace(/^@/, "");
    if (v && !RULES[k].test(v)) return NextResponse.json({ error: `That ${k === "x" ? "X" : k === "tiktok" ? "TikTok" : "Instagram"} handle doesn't look right.` }, { status: 400 });
    row[k] = v || null;
  }
  const { error } = await createAdminClient().from("creator_socials").upsert(row, { onConflict: "user_id" });
  if (error) return NextResponse.json({ error: "Couldn't save." }, { status: 500 });
  return NextResponse.json({ ok: true, socials: row });
}
