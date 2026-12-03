import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { entitlement } from "@/lib/entitlements/server";
import SellGearForm from "./SellGearForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sell your gear | GRID Marketplace" };

export default async function SellGearPage() {
  const { data: { user } } = await (await createServerSupabase()).auth.getUser();
  if (!user) redirect("/login?redirect=/marketplace/gear/sell");
  const rate = await entitlement(user.id, "gear_fee_rate");
  return (
    <div className="bg-gray-50 dark:bg-zinc-950 min-h-screen pb-12">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-6">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Sell your gear</h1>
        <p className="text-sm text-gray-500 mt-1">Instruments, DJ, studio, live sound and stage gear. Buyers pay through GRID, and you&apos;re paid once they have it.</p>
        <div className="mt-5"><SellGearForm feeRate={rate} /></div>
      </div>
    </div>
  );
}
