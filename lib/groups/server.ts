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
export const notReady = (where: string, e?: { message?: string } | null) => {
  if (e) console.error(`[groups ${where}]`, e.message);
  return fail("Groups are being set up. Please try again soon.", 500);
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
