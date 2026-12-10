import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { createServerSupabase } from "@/lib/supabase/server";
import { loadEpk } from "@/lib/epk/server";
import EpkView from "@/components/epk/EpkView";
import MyPromotions from "@/components/promote/MyPromotions";
import { myPromotions } from "@/lib/promote/server";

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
  const [e, promos] = await Promise.all([loadEpk(p.username, user.id), myPromotions(user.id).catch(() => [])]);
  if (!e) redirect("/profile/edit");
  return (
    <div className="bg-[#f4f2ee] dark:bg-black min-h-[calc(100vh-56px)]">
      <div className="mx-auto max-w-[1180px] px-4 sm:px-6 pt-6"><MyPromotions items={promos} /></div>
      <EpkView e={e} signedIn />
    </div>
  );
}
