import Link from "next/link";
import { HandCoins } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { offerActions, offerStatus, type OfferRow } from "@/lib/gear/offers";
import { sellerName } from "@/lib/gear/server";
import OfferButtons from "./OfferButtons";

const gbp = (p: number) => `£${(p / 100).toLocaleString("en-GB", { minimumFractionDigits: p % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const LABEL: Record<string, string> = { pending: "Waiting for the seller", countered: "Seller countered", accepted: "Agreed: waiting for payment", declined: "Declined", withdrawn: "Withdrawn", expired: "Expired", paid: "Paid" };
type Row = OfferRow & { id: string; listing_id: string; buyer_id: string; seller_id: string; message: string | null; created_at: string };

/** Offers you received (as a seller) and made (as a buyer). */
export default async function OffersPanel({ userId }: { userId: string }) {
  const admin = createAdminClient();
  const cols = "id, listing_id, buyer_id, seller_id, status, amount_pence, counter_pence, agreed_pence, expires_at, message, created_at";
  const [rec, made] = await Promise.all([
    admin.from("marketplace_offers").select(cols).eq("seller_id", userId).order("created_at", { ascending: false }).limit(50),
    admin.from("marketplace_offers").select(cols).eq("buyer_id", userId).order("created_at", { ascending: false }).limit(50),
  ]);
  const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm";
  const chip = (on: boolean) => `px-4 py-2 rounded-full text-sm font-semibold border ${on ? "bg-emerald-600 border-emerald-600 text-white" : "bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-400"}`;
  const all = [...((rec.data ?? []) as Row[]), ...((made.data ?? []) as Row[])];
  const ids = [...new Set(all.map((o) => o.listing_id))];
  const people = [...new Set(all.flatMap((o) => [o.buyer_id, o.seller_id]))];
  const [{ data: listings }, { data: ppl }] = await Promise.all([
    ids.length ? admin.from("marketplace_listings").select("id, title, price_pence, cover_url").in("id", ids) : Promise.resolve({ data: [] }),
    people.length ? admin.from("profiles").select("id, full_name, username").in("id", people) : Promise.resolve({ data: [] }),
  ]);
  const L = new Map((listings ?? []).map((l) => [l.id, l]));
  const P = new Map((ppl ?? []).map((p) => [p.id, sellerName(p)]));
  const list = (rows: Row[], role: "buyer" | "seller") =>
    rows.length === 0 ? (
      <p className="text-sm text-gray-500">{role === "seller" ? "No offers on your gear yet. Turn on “Accept offers” when you list." : "You haven't made any offers yet."}</p>
    ) : (
      <ul className="space-y-3">
        {rows.map((o) => {
          const l = L.get(o.listing_id);
          const st = offerStatus(o);
          return (
            <li key={o.id} className="rounded-xl border border-gray-200 dark:border-zinc-800 p-3">
              <div className="flex flex-wrap justify-between gap-2">
                <Link href={`/marketplace/gear/${o.listing_id}`} className="font-bold text-gray-900 dark:text-white hover:text-emerald-700">{l?.title ?? "Gear"}</Link>
                <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${st === "accepted" || st === "paid" ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300" : "bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-gray-300"}`}>{LABEL[st] ?? st}</span>
              </div>
              <p className="text-sm text-gray-700 dark:text-gray-300 mt-1">
                {role === "seller" ? `${P.get(o.buyer_id)} offered` : "You offered"} <b>{gbp(o.amount_pence)}</b>{l ? ` (asking ${gbp(l.price_pence)})` : ""}
                {o.counter_pence ? <> · counter {gbp(o.counter_pence)}</> : null}
                {o.agreed_pence && (st === "accepted" || st === "paid") ? <> · agreed <b>{gbp(o.agreed_pence)}</b></> : null}
              </p>
              {o.message && <p className="text-xs text-gray-500 mt-0.5">“{o.message}”</p>}
              {["pending", "countered", "accepted"].includes(st) && <p className="text-xs text-gray-500">{st === "accepted" ? "Pay by" : "Reply by"} {new Date(o.expires_at).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>}
              <OfferButtons id={o.id} listingId={o.listing_id} role={role} can={offerActions(o, role) as unknown as Record<string, boolean>} amount={o.amount_pence} asking={l?.price_pence ?? 0} />
            </li>
          );
        })}
      </ul>
    );
  return (
    <div className="bg-gray-50 dark:bg-zinc-950 min-h-screen pb-12">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-6 space-y-5">
        <section className={`${card} p-6`}>
          <h1 className="font-bold text-gray-900 dark:text-white text-2xl flex items-center gap-2"><HandCoins className="w-6 h-6 text-emerald-600" aria-hidden="true" /> Offers</h1>
          <p className="text-sm text-gray-500 mt-1">Offers last 48 hours. Once agreed, the buyer has 48 hours to pay the agreed price.</p>
          <nav className="mt-4 flex gap-2" aria-label="Orders">
            <Link href="/marketplace/orders" className={chip(false)}>Buying</Link>
            <Link href="/marketplace/orders?tab=selling" className={chip(false)}>Selling</Link>
            <Link href="/marketplace/orders?tab=offers" aria-current="page" className={chip(true)}>Offers</Link>
          </nav>
        </section>
        {rec.error ? (
          <p className={`${card} p-8 text-center text-gray-600 dark:text-gray-400`}>Offers are being set up. Please check back soon.</p>
        ) : (
          <>
            <section className={`${card} p-5 space-y-3`} aria-label="Offers on your gear"><h2 className="font-bold text-gray-900 dark:text-white">Offers on your gear</h2>{list((rec.data ?? []) as Row[], "seller")}</section>
            <section className={`${card} p-5 space-y-3`} aria-label="Offers you made"><h2 className="font-bold text-gray-900 dark:text-white">Offers you made</h2>{list((made.data ?? []) as Row[], "buyer")}</section>
          </>
        )}
      </div>
    </div>
  );
}
