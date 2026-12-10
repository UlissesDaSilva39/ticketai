import { NextRequest, NextResponse } from "next/server";
import { me } from "../_auth";
import { clipAudio } from "@/lib/create/server";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f-]{36}$/i;

// POST /api/create/audio { kind: "song" | "part" | "listing", id } : a 10-minute link to the audio for a clip.
// Co-written music needs every writer's OK for teasers.
export async function POST(req: NextRequest) {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  if (!["song", "part", "listing"].includes(b.kind) || !UUID.test(String(b.id ?? ""))) return NextResponse.json({ error: "Pick the music." }, { status: 400 });
  const r = await clipAudio(user.id, b.kind, b.id);
  if (r.error) return NextResponse.json({ url: null, error: r.error }, { status: r.error === "Not found" ? 404 : 403 });
  return NextResponse.json({ url: r.url });
}
