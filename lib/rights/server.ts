// Server-only: who can see a rights record, and loading it with its splits,
// evidence and history.
import { createServerSupabase } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdmin } from "@/lib/auth/require-admin";
import { TABLE, type AssetKind } from "./core";

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function currentUser() {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  return user;
}

/** The asset plus how the viewer relates to it, or null if they may not see it. */
export async function loadAsset(kind: AssetKind, id: string, userId: string) {
  if (!UUID.test(id)) return null;
  const admin = createAdminClient();
  const { data: asset } = await admin.from(TABLE[kind]).select("*").eq("id", id).maybeSingle();
  if (!asset) return null;
  const [{ data: shares }, { data: evidence }, adminViewer] = await Promise.all([
    admin.from("rights_shares").select("*").eq("asset_type", kind).eq("asset_id", id).order("share_pct", { ascending: false }),
    admin.from("rights_evidence").select("id, kind, description, url, file_path, added_by, created_at").eq("asset_type", kind).eq("asset_id", id).order("created_at"),
    isAdmin(userId),
  ]);
  const owner = asset.owner_id === userId;
  const listed = (shares ?? []).some((s) => s.member_id === userId);
  if (!owner && !listed && !adminViewer) return null;
  return { asset, shares: shares ?? [], evidence: evidence ?? [], owner, listed, admin: adminViewer };
}

export async function loadHistory(kind: AssetKind, id: string) {
  const admin = createAdminClient();
  const { data } = await admin.from("rights_history").select("id, actor_id, action, before, after, created_at").eq("asset_type", kind).eq("asset_id", id).order("id", { ascending: false }).limit(200);
  const ids = [...new Set((data ?? []).map((h) => h.actor_id).filter(Boolean) as string[])];
  const { data: people } = ids.length ? await admin.from("profiles").select("id, full_name, username").in("id", ids) : { data: [] };
  const who = new Map((people ?? []).map((p) => [p.id as string, (p.full_name && !String(p.full_name).includes("@") ? p.full_name : p.username) as string]));
  return (data ?? []).map((h) => ({ ...h, actor: h.actor_id ? who.get(h.actor_id) ?? "GRID member" : "GRID" }));
}

/** Plain-English line for a history entry. */
export function describeChange(h: { action: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null }) {
  const a = h.after ?? {}, b = h.before ?? {};
  switch (h.action) {
    case "insert:works": case "insert:recordings": return `Registered “${a.title}”`;
    case "insert:shares": return `Added ${a.party_name}: ${a.share_pct}% (${a.role})`;
    case "delete:shares": return `Removed ${b.party_name}: ${b.share_pct}%`;
    case "update:shares": return `Changed ${a.party_name}: ${b.share_pct}% → ${a.share_pct}%`;
    case "insert:evidence": return `Added evidence: ${a.description || a.kind}`;
    case "delete:evidence": return `Removed evidence: ${b.description || b.kind}`;
    default: {
      const changes: string[] = [];
      if (a.status !== b.status) changes.push(`status ${b.status} → ${a.status}`);
      if (a.disputed !== b.disputed) changes.push(a.disputed ? "marked as disputed" : "dispute resolved");
      for (const k of ["title", "iswc", "isrc", "artist_name", "label", "release_date"]) if (a[k] !== b[k]) changes.push(`${k.replace("_", " ")} changed`);
      if (a.decision_note && a.decision_note !== b.decision_note) changes.push(`note: “${a.decision_note}”`);
      return changes.length ? `Updated: ${changes.join(", ")}` : "Updated";
    }
  }
}
