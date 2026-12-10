import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { getNotificationSettings, saveNotificationSettings } from "@/lib/trust/settings";
import { resolvePrefs } from "@/lib/trust/categories";

export const dynamic = "force-dynamic";

async function me() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

export async function GET() {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  return NextResponse.json(await getNotificationSettings(user.id));
}

// { prefs: { orders: { app, email }, ... }, emailBackup }
export async function PUT(req: NextRequest) {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Nothing to save" }, { status: 400 });
  try {
    const prefs = await saveNotificationSettings(user.id, resolvePrefs(body.prefs), body.emailBackup !== false);
    return NextResponse.json({ prefs, emailBackup: body.emailBackup !== false, saved: true });
  } catch {
    return NextResponse.json({ error: "Couldn't save. Please try again." }, { status: 500 });
  }
}
