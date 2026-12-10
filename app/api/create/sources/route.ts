import { NextResponse } from "next/server";
import { me } from "../_auth";
import { sources } from "@/lib/create/server";

export const dynamic = "force-dynamic";

// GET /api/create/sources : songs, parts, listings and milestones this creator can make content from.
export async function GET() {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  return NextResponse.json(await sources(user.id));
}
