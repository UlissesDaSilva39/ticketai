import { NextRequest, NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdmin } from "@/lib/auth/require-admin";
import { rateLimitShared } from "@/lib/rate-limit-shared";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };
const UUID = /^[0-9a-f-]{36}$/i;
const MAX_TEXT = 2000;
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

async function load(id: string) {
  if (!UUID.test(id)) return null;
  const { data } = await createAdminClient().from("posts").select("id, author_id, body, image_url, video_url, audio_url, event_id").eq("id", id).maybeSingle();
  return data;
}

/**
 * A photo/video sent with an edit: null (remove), the post's current file (unchanged),
 * or a new file this user just uploaded to GRID (post-media/<their id>/...). Anything else is refused.
 */
function editedMedia(value: unknown, current: string | null, userId: string): string | null | false {
  if (value === null || value === "") return null;
  if (typeof value !== "string" || value.length > 500) return false;
  if (value === current) return value;
  const own = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/post-media/${userId}/`;
  return value.startsWith(own) && !value.includes("..") ? value : false;
}

// PATCH /api/posts/<id> { body, image_url?, video_url? }  — the author edits the text, photo/video or album cover of their post.
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail("Please log in.", 401);
  const post = await load(id);
  if (!post) return fail("Post not found.", 404);
  if (post.author_id !== user.id) return fail("You can only edit your own posts.", 403);
  if (!(await rateLimitShared(`post-edit:${user.id}`, 30, 60 * 60 * 1000)).ok) return fail("Too many edits. Try again later.", 429);

  const b = await req.json().catch(() => ({}));
  const body = String(b.body ?? "").replace(/\r\n/g, "\n").trim();
  if (body.length > MAX_TEXT) return fail(`Posts can be up to ${MAX_TEXT} characters.`);

  // Photo / video / album cover: only changed when sent.
  const changes: { body: string | null; image_url?: string | null; video_url?: string | null } = { body: body || null };
  let image = post.image_url as string | null, video = post.video_url as string | null;
  if ("image_url" in b || "video_url" in b) {
    const img = editedMedia(b.image_url, post.image_url, user.id);
    const vid = editedMedia(b.video_url, post.video_url, user.id);
    if (img === false || vid === false) return fail("Photos and videos must be uploaded through GRID.");
    if (img && vid) return fail("A post can have one photo or one video.");
    if (vid && post.audio_url) return fail("Track posts can only have a photo as the album cover.");
    image = img;
    video = vid;
    changes.image_url = img;
    changes.video_url = vid;
  }
  // A post must keep something: text, media or an event.
  if (!body && !image && !video && !post.audio_url && !post.event_id) return fail("Write something, or delete the post instead.");

  const admin = createAdminClient();
  const editedAt = new Date().toISOString();
  let { error } = await admin.from("posts").update({ ...changes, edited_at: editedAt }).eq("id", id).eq("author_id", user.id);
  // Before the edited_at column is added, still save the edit.
  if (error && /edited_at/.test(error.message)) ({ error } = await admin.from("posts").update(changes).eq("id", id).eq("author_id", user.id));
  if (error) {
    console.error("[post edit]", error.message);
    return fail("Couldn't save your changes. Please try again.", 500);
  }
  return NextResponse.json({ ok: true, body: body || null, edited_at: editedAt, image_url: image, video_url: video });
}

// DELETE /api/posts/<id>  — the author (or a GRID admin) deletes a post, with its likes and replies.
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail("Please log in.", 401);
  const post = await load(id);
  if (!post) return fail("Post not found.", 404);
  if (post.author_id !== user.id && !(await isAdmin(user.id))) return fail("You can only delete your own posts.", 403);

  const { error } = await createAdminClient().from("posts").delete().eq("id", id);
  if (error) {
    console.error("[post delete]", error.message);
    return fail("Couldn't delete the post. Please try again.", 500);
  }
  return NextResponse.json({ ok: true });
}
