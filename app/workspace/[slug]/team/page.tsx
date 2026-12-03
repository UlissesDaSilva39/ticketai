import { notFound, redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { entitlement } from "@/lib/entitlements/server";
import type { Role } from "@/lib/orgs/core";
import { currentUser, orgFor, ownerIds } from "@/lib/orgs/server";
import { TeamManager } from "@/components/business/OrgClient";
import OrgShell from "../OrgShell";

export const dynamic = "force-dynamic";
export const metadata = { title: "Team | GRID Business" };
const ORDER: Record<string, number> = { owner: 0, admin: 1, member: 2, viewer: 3 };

export default async function TeamPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await currentUser();
  if (!user) redirect(`/login?redirect=/workspace/${slug}/team`);
  const m = await orgFor(slug, user.id);
  if (!m) notFound();
  const admin = createAdminClient();
  const { data: rows } = await admin.from("org_members").select("user_id, role, status").eq("org_id", m.org.id);
  const ids = (rows ?? []).map((r) => r.user_id as string);
  const { data: people } = ids.length ? await admin.from("profiles").select("id, full_name, username").in("id", ids) : { data: [] };
  const p = new Map((people ?? []).map((x) => [x.id as string, x]));
  const members = (rows ?? []).map((r) => {
    const x = p.get(r.user_id as string);
    return { user_id: r.user_id as string, role: r.role as Role, status: r.status as string, username: (x?.username as string) ?? null, name: x?.full_name && !String(x.full_name).includes("@") ? (x.full_name as string) : ((x?.username as string) ?? "GRID member") };
  }).sort((a, b) => ORDER[a.role] - ORDER[b.role] || Number(a.status === "invited") - Number(b.status === "invited") || a.name.localeCompare(b.name));
  const owners = await ownerIds(m.org.id);
  const seats = Math.max(3, ...(await Promise.all(owners.map((o) => entitlement(o, "team_seats").then(Number).catch(() => 3)))));
  return (
    <OrgShell org={m.org} role={m.role} tab="team">
      <TeamManager orgId={m.org.id} me={user.id} myRole={m.role} members={members} seats={seats} />
    </OrgShell>
  );
}
