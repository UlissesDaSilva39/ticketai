// Server-only: reading group posts and replies with author cards.
import { createAdminClient } from "@/lib/supabase/admin";
import { peopleById } from "./server";
import type { SellerCard } from "@/lib/services/server";

export type GroupPost = {
  id: string;
  kind: string;
  body: string;
  link_url: string | null;
  pinned: boolean;
  reply_count: number;
  created_at: string;
  author: SellerCard | null;
  canDelete: boolean;
};

const POST_COLS = "id, author_id, kind, body, link_url, pinned, reply_count, created_at";

/** Pinned posts first (first page only), then newest. `before` pages through older posts. */
export async function listPosts(groupId: string, opts: { viewerId: string | null; mod: boolean; limit: number; before?: string; kind?: string }) {
  const admin = createAdminClient();
  let pinned: Record<string, unknown>[] = [];
  if (!opts.before && !opts.kind) {
    const { data } = await admin.from("grid_group_posts").select(POST_COLS).eq("group_id", groupId).eq("pinned", true).order("created_at", { ascending: false }).limit(5);
    pinned = data ?? [];
  }
  let q = admin.from("grid_group_posts").select(POST_COLS).eq("group_id", groupId).order("created_at", { ascending: false }).limit(opts.limit + 1);
  if (!opts.kind) q = q.eq("pinned", false);
  else q = q.eq("kind", opts.kind);
  if (opts.before) q = q.lt("created_at", opts.before);
  const { data } = await q;
  const rows = data ?? [];
  const more = rows.length > opts.limit;
  const all = [...pinned, ...rows.slice(0, opts.limit)];
  const people = await peopleById(all.map((r) => r.author_id as string));
  return {
    more,
    posts: all.map(
      (r): GroupPost => ({
        id: r.id as string,
        kind: r.kind as string,
        body: r.body as string,
        link_url: (r.link_url as string | null) ?? null,
        pinned: !!r.pinned,
        reply_count: Number(r.reply_count ?? 0),
        created_at: r.created_at as string,
        author: people.get(r.author_id as string) ?? null,
        canDelete: opts.mod || (!!opts.viewerId && r.author_id === opts.viewerId),
      })
    ),
  };
}
