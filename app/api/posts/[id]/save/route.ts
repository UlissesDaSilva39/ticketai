import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f-]{36}$/i;

// POST /api/posts/<id>/save { saved: boolean }  — save or unsave a post for later.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Post not found." }, { status: 404 });
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please log in to save posts." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const save = b.saved !== false;

  const { error } = save
    ? await supabase.from("saved_posts").upsert({ user_id: user.id, post_id: id }, { onConflict: "user_id,post_id", ignoreDuplicates: true })
    : await supabase.from("saved_posts").delete().eq("user_id", user.id).eq("post_id", id);
  if (error) {
    console.error("[post save]", error.code, error.message);
    const notReady = error.code === "42P01" || error.code === "PGRST205";
    return NextResponse.json({ error: notReady ? "Saving posts is being set up. Please try again soon." : "Couldn't save. Please try again." }, { status: 500 });
  }
  return NextResponse.json({ saved: save });
}
