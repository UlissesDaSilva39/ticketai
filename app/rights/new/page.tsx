import Link from "next/link";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { currentUser } from "@/lib/rights/server";
import RightsForm from "@/components/rights/RightsForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Register | GRID Rights" };

export default async function NewRightsPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const kind = (await searchParams).kind === "recording" ? "recording" : "work";
  const user = await currentUser();
  if (!user) redirect(`/login?redirect=/rights/new?kind=${kind}`);
  const admin = createAdminClient();
  const [{ data: me }, { data: works }] = await Promise.all([
    admin.from("profiles").select("full_name, username").eq("id", user.id).maybeSingle(),
    kind === "recording" ? admin.from("rights_works").select("id, title").eq("owner_id", user.id).order("title").limit(500) : Promise.resolve({ data: [] }),
  ]);
  const name = me?.full_name && !me.full_name.includes("@") ? me.full_name : me?.username ?? "";
  return (
    <div className="bg-gray-50 dark:bg-gray-950 min-h-screen">
      <div className="mx-auto max-w-3xl px-6 py-8">
        <Link href="/rights" className="text-sm text-gray-500 hover:underline">&larr; Rights</Link>
        <h1 className="text-3xl font-bold uppercase mt-2 mb-1" style={{ fontFamily: "var(--font-antonio)" }}>{kind === "work" ? "Register a song" : "Register a recording"}</h1>
        <p className="text-sm text-gray-600 dark:text-gray-400 mb-5">{kind === "work" ? "A song is the words and melody. Its writers share it, whoever records it." : "A recording is one specific version (the master). Whoever paid for or made it usually owns it."}</p>
        <RightsForm kind={kind} myName={name} myUsername={me?.username ?? null} works={(works ?? []) as { id: string; title: string }[]} />
      </div>
    </div>
  );
}
