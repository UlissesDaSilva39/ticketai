import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { createServerSupabase } from "@/lib/supabase/server";
import { loadEpk } from "@/lib/epk/server";
import EpkView from "@/components/epk/EpkView";

// "My EPK": the member's press kit built from their real GRID data, with tools to
// make it stronger and get booked. The public version is at /epk/<username>.

export const metadata: Metadata = { title: "My EPK" };
export const dynamic = "force-dynamic";

export default async function MyEpkPage() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?redirect=/epk");
  const { data: p } = await supabase.from("profiles").select("username").eq("id", user.id).maybeSingle();
  if (!p?.username) redirect("/profile/edit");
  const e = await loadEpk(p.username, user.id);
  if (!e) redirect("/profile/edit");
  return <div className="bg-[#f4f2ee] dark:bg-black min-h-[calc(100vh-56px)]"><EpkView e={e} signedIn /></div>;
}
