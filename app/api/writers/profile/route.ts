import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isWriterRole } from "@/lib/writers/core";

export const dynamic = "force-dynamic";

async function me() { const s = await createServerSupabase(); const { data: { user } } = await s.auth.getUser(); return user; }

// GET /api/writers/profile : my writer profile (null until set up).
export async function GET() {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { data, error } = await createAdminClient().from("writer_profiles").select("*").eq("user_id", user.id).maybeSingle();
  if (error) return NextResponse.json({ ready: false, profile: null });
  return NextResponse.json({ ready: true, profile: data ? { roles: data.roles, genres: data.genres, bio: data.bio, openToCowrite: data.open_to_cowrite, hireRate: data.hire_rate } : null });
}

// PUT /api/writers/profile { roles[], genres[], bio, openToCowrite, hireRate } : shown in Find co-writers.
export async function PUT(req: NextRequest) {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const roles = [...new Set((Array.isArray(b.roles) ? b.roles : []).filter(isWriterRole))].slice(0, 6);
  const genres = [...new Set((Array.isArray(b.genres) ? b.genres : String(b.genres ?? "").split(",")).map((g: unknown) => String(g).trim()).filter((g: string) => g && g.length <= 30))].slice(0, 5);
  if (!roles.length) return NextResponse.json({ error: "Pick at least one role." }, { status: 400 });
  const bio = String(b.bio ?? "").trim().slice(0, 500) || null;
  const hireRate = String(b.hireRate ?? "").trim().slice(0, 80) || null;
  const { error } = await createAdminClient().from("writer_profiles").upsert({ user_id: user.id, roles, genres, bio, open_to_cowrite: b.openToCowrite !== false, hire_rate: hireRate, updated_at: new Date().toISOString() });
  if (error) return NextResponse.json({ error: "Writer profiles are being set up. Try again soon." }, { status: 503 });
  return NextResponse.json({ ok: true });
}
