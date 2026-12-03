import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { isKind } from "@/lib/rights/core";
import { currentUser, loadAsset } from "@/lib/rights/server";
import RightsForm from "@/components/rights/RightsForm";

export const dynamic = "force-dynamic";

export default async function EditRightsPage({ params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  if (!isKind(kind)) notFound();
  const user = await currentUser();
  if (!user) redirect(`/login?redirect=/rights/${kind}/${id}/edit`);
  const d = await loadAsset(kind, id, user.id);
  if (!d || !d.owner) notFound();
  if (!["draft", "rejected"].includes(d.asset.status)) redirect(`/rights/${kind}/${id}`);
  const admin = createAdminClient();
  const memberIds = d.shares.map((s) => s.member_id).filter(Boolean);
  const [{ data: me }, { data: people }, { data: works }] = await Promise.all([
    admin.from("profiles").select("full_name, username").eq("id", user.id).maybeSingle(),
    memberIds.length ? admin.from("profiles").select("id, username").in("id", memberIds) : Promise.resolve({ data: [] }),
    kind === "recording" ? admin.from("rights_works").select("id, title").eq("owner_id", user.id).order("title").limit(500) : Promise.resolve({ data: [] }),
  ]);
  const uname = new Map((people ?? []).map((p) => [p.id as string, p.username as string]));
  return (
    <div className="bg-gray-50 dark:bg-gray-950 min-h-screen">
      <div className="mx-auto max-w-3xl px-6 py-8">
        <Link href={`/rights/${kind}/${id}`} className="text-sm text-gray-500 hover:underline">&larr; Back</Link>
        <h1 className="text-3xl font-bold uppercase mt-2 mb-5" style={{ fontFamily: "var(--font-antonio)" }}>Edit</h1>
        <RightsForm kind={kind} myName={me?.full_name ?? ""} myUsername={me?.username ?? null} works={(works ?? []) as { id: string; title: string }[]}
          initial={{ ...d.asset, shares: d.shares.map((s) => ({ ...s, username: s.member_id ? uname.get(s.member_id) ?? null : null })) }} />
      </div>
    </div>
  );
}
