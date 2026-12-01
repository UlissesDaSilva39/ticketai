// Server-only helpers for GRID Groups.
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerSupabase } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/auth/require-admin";
import { sellersById } from "@/lib/services/server";
import type { Group, Viewer } from "./catalog";

export const GROUP_FIELDS = "id, slug, name, description, rules, category, city, visibility, owner_id, official, member_count, post_count, last_post_at, created_at";
export const SLUG = /^[a-z0-9-]{3,80}$/;
export const UUID = /^[0-9a-f-]{36}$/i;

export async function currentUser() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

export const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
type DbError = { message?: string; code?: string; details?: string | null; hint?: string | null } | null | undefined;

/** Turns a database error into a plain-English reason (and logs the technical detail for us). */
export function dbReason(e: DbError): { text: string; code: string } {
  const code = e?.code ?? "unknown";
  const text =
    code === "42P01" || code === "PGRST205" || code === "PGRST204"
      ? "Groups are being set up. Please try again soon."
      : code === "42501"
        ? "GRID doesn't have permission to save groups yet. Our team needs to finish the database setup."
        : code === "23505"
          ? "A group with this address already exists. Try a slightly different name."
          : code === "23503"
            ? "Your account couldn't be linked to the group. Please log out, log in again and retry."
            : code === "23514" || code === "22001"
              ? "Some details are too long or not allowed. Shorten the name, description or city and try again."
              : "We couldn't save your group. Please try again in a minute.";
  return { text, code };
}

export const notReady = (where: string, e?: DbError) => {
  const { text, code } = dbReason(e);
  if (e) console.error(`[groups ${where}]`, code, e.message, e.details ?? "", e.hint ?? "");
  return NextResponse.json({ error: `${text} (code ${code})`, code }, { status: 500 });
};

/** Members' public cards (name, avatar, username). */
export const peopleById = sellersById;

export async function loadGroup(slug: string): Promise<Group | null> {
  if (!SLUG.test(slug)) return null;
  const { data } = await createAdminClient().from("grid_groups").select(GROUP_FIELDS).eq("slug", slug).maybeSingle();
  return (data as Group | null) ?? null;
}

export async function viewerFor(group: Group, userId: string | null | undefined): Promise<Viewer> {
  if (!userId) return { signedIn: false, status: "none", role: null, siteAdmin: false };
  const [{ data: m }, siteAdmin] = await Promise.all([
    createAdminClient().from("grid_group_members").select("role, status").eq("group_id", group.id).eq("user_id", userId).maybeSingle(),
    isAdmin(userId),
  ]);
  return { signedIn: true, status: (m?.status as Viewer["status"]) ?? "none", role: (m?.role as Viewer["role"]) ?? null, siteAdmin };
}

/** Keeps the member and post counters honest (recounted, never incremented blindly). */
export async function recount(groupId: string) {
  const admin = createAdminClient();
  const [{ count: members }, { count: posts }] = await Promise.all([
    admin.from("grid_group_members").select("user_id", { count: "exact", head: true }).eq("group_id", groupId).eq("status", "active"),
    admin.from("grid_group_posts").select("id", { count: "exact", head: true }).eq("group_id", groupId),
  ]);
  await admin.from("grid_groups").update({ member_count: members ?? 0, post_count: posts ?? 0 }).eq("id", groupId);
}

/** Owners and admins of a group (to notify about join requests). */
export async function moderatorIds(groupId: string): Promise<string[]> {
  const { data } = await createAdminClient().from("grid_group_members").select("user_id, role").eq("group_id", groupId).eq("status", "active").in("role", ["owner", "admin"]);
  return (data ?? []).map((r) => r.user_id as string);
}

/** Only plain http(s) links, no scripts. */
export function cleanLink(v: unknown): string | null {
  if (typeof v !== "string" || !v.trim()) return null;
  try {
    const u = new URL(v.trim());
    return (u.protocol === "https:" || u.protocol === "http:") && u.href.length <= 500 ? u.href : null;
  } catch {
    return null;
  }
}

export const cleanText = (v: unknown, max: number) => String(v ?? "").replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
