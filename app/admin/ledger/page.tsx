import Link from "next/link";
import { Download } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { kindName, LEDGER_KINDS, ledgerTotals, monthRange } from "@/lib/ledger/catalog";

export const dynamic = "force-dynamic";
export const metadata = { title: "Money ledger | GRID admin" };

const gbp = (p: number) => `${p < 0 ? "−" : ""}£${(Math.abs(p) / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
type Entry = { id: number; occurred_at: string; kind: string; member_id: string | null; payer_id: string | null; gross_pence: number; fee_pence: number; net_pence: number; source_table: string; source_id: string; note: string | null };

// /admin is admins-only (proxy.ts).
export default async function LedgerPage({ searchParams }: { searchParams: Promise<{ month?: string; kind?: string }> }) {
  const sp = await searchParams;
  const m = monthRange(sp.month);
  const kind = sp.kind && LEDGER_KINDS[sp.kind] ? sp.kind : "";
  const admin = createAdminClient();
  const { data, error } = await admin.from("money_ledger").select("*").gte("occurred_at", m.start).lt("occurred_at", m.end).order("id", { ascending: false }).limit(20000);
  const rows = (data ?? []) as Entry[];
  const t = ledgerTotals(rows);
  const list = (kind ? rows.filter((r) => r.kind === kind) : rows).slice(0, 300);
  const ids = [...new Set(list.map((r) => r.member_id).filter(Boolean) as string[])];
  const { data: people } = ids.length ? await admin.from("profiles").select("id, full_name, username").in("id", ids) : { data: [] };
  const who = new Map((people ?? []).map((p) => [p.id as string, (p.full_name && !String(p.full_name).includes("@") ? p.full_name : p.username) as string]));
  const prev = monthRange(new Date(Date.UTC(Number(m.key.slice(0, 4)), Number(m.key.slice(5)) - 2, 1)).toISOString().slice(0, 7)).key;
  const next = monthRange(new Date(Date.UTC(Number(m.key.slice(0, 4)), Number(m.key.slice(5)), 1)).toISOString().slice(0, 7)).key;
  const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-5";
  const kpis = [
    { label: "Money in (after refunds)", v: t.moneyIn, note: "What buyers and fans paid" },
    { label: "GRID fees", v: t.fees, note: "GRID's share" },
    { label: "Earned by members", v: t.earned, note: "Sellers, organisers, artists" },
    { label: "Withdrawals paid", v: t.payouts, note: "Sent to members' banks" },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 py-10">
      <Link href="/admin" className="text-sm text-gray-500 hover:underline">← Admin</Link>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Money ledger</h1>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">Every money movement, recorded automatically and permanently. Entries can&apos;t be changed or deleted.</p>
        </div>
        <a href={`/api/admin/ledger/export?month=${m.key}`} download className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white"><Download className="w-4 h-4" aria-hidden="true" />Download {m.label} (CSV)</a>
      </div>
      <nav className="mt-4 flex items-center gap-3 text-sm" aria-label="Month">
        <Link href={`/admin/ledger?month=${prev}`} className="font-semibold text-emerald-700 hover:underline">← Previous</Link>
        <span className="font-bold text-gray-900 dark:text-white">{m.label}</span>
        <Link href={`/admin/ledger?month=${next}`} className="font-semibold text-emerald-700 hover:underline">Next →</Link>
      </nav>
      {error ? <p className="mt-6 text-sm text-gray-600">The ledger isn&apos;t switched on yet: run the 20261220000000_money_ledger.sql migration.</p> : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 mt-4">
            {kpis.map((k) => <div key={k.label} className={card}><p className="text-xs font-semibold text-gray-500">{k.label}</p><p className="mt-1 text-2xl font-bold tabular-nums text-gray-900 dark:text-white">{gbp(k.v)}</p><p className="text-xs text-gray-500">{k.note}</p></div>)}
          </div>
          <section className={`${card} mt-3`} aria-labelledby="bk-h">
            <h2 id="bk-h" className="font-bold text-gray-900 dark:text-white">By type</h2>
            {t.byKind.length === 0 ? <p className="text-sm text-gray-500 mt-2">No money moved this month.</p> : (
              <div className="overflow-x-auto"><table className="mt-2 w-full text-sm">
                <thead><tr className="text-left text-gray-500 border-b border-gray-100 dark:border-zinc-800"><th className="py-2 font-semibold">Type</th><th className="py-2 font-semibold text-right">Entries</th><th className="py-2 font-semibold text-right">Paid by buyers</th><th className="py-2 font-semibold text-right">GRID fee</th><th className="py-2 font-semibold text-right">To members</th></tr></thead>
                <tbody>{t.byKind.map((k) => (
                  <tr key={k.kind} className="border-b border-gray-50 dark:border-zinc-800/60"><td className="py-2"><Link href={`/admin/ledger?month=${m.key}&kind=${k.kind}`} className="hover:underline">{kindName(k.kind)}</Link></td><td className="py-2 text-right tabular-nums">{k.n}</td><td className="py-2 text-right tabular-nums">{gbp(k.gross)}</td><td className="py-2 text-right tabular-nums">{gbp(k.fee)}</td><td className="py-2 text-right tabular-nums">{gbp(k.net)}</td></tr>
                ))}</tbody>
              </table></div>
            )}
            <p className="mt-2 text-[11px] text-gray-500">Gear and service payments are held until the order completes; the &ldquo;released&rdquo; and &ldquo;completed&rdquo; lines show when that happened. Ticket amounts are what the buyer paid, including the booking fee.</p>
          </section>
          <section className={`${card} mt-3`} aria-labelledby="en-h">
            <div className="flex flex-wrap items-center justify-between gap-2"><h2 id="en-h" className="font-bold text-gray-900 dark:text-white">Entries {kind ? `· ${kindName(kind)}` : ""}</h2>{kind && <Link href={`/admin/ledger?month=${m.key}`} className="text-sm font-semibold text-emerald-700 hover:underline">Show all types</Link>}</div>
            {list.length === 0 ? <p className="text-sm text-gray-500 mt-2">Nothing here.</p> : (
              <div className="overflow-x-auto"><table className="mt-2 w-full text-sm">
                <thead><tr className="text-left text-gray-500 border-b border-gray-100 dark:border-zinc-800"><th className="py-2 pr-3 font-semibold">#</th><th className="py-2 pr-3 font-semibold">When</th><th className="py-2 pr-3 font-semibold">Type</th><th className="py-2 pr-3 font-semibold">Member</th><th className="py-2 pr-3 font-semibold text-right">Paid</th><th className="py-2 pr-3 font-semibold text-right">Fee</th><th className="py-2 font-semibold text-right">Member</th></tr></thead>
                <tbody>{list.map((r) => (
                  <tr key={r.id} className="border-b border-gray-50 dark:border-zinc-800/60 align-top" title={r.note ?? undefined}>
                    <td className="py-2 pr-3 tabular-nums text-gray-500">{r.id}</td>
                    <td className="py-2 pr-3 whitespace-nowrap text-gray-600 dark:text-gray-400">{new Date(r.occurred_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</td>
                    <td className="py-2 pr-3">{kindName(r.kind)}{r.note && <span className="block text-[11px] text-gray-500">{r.note}</span>}</td>
                    <td className="py-2 pr-3">{r.member_id ? who.get(r.member_id) ?? r.member_id.slice(0, 8) : "–"}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{r.gross_pence ? gbp(r.gross_pence) : ""}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{r.fee_pence ? gbp(r.fee_pence) : ""}</td>
                    <td className={`py-2 text-right tabular-nums ${r.net_pence < 0 ? "text-red-700 dark:text-red-400" : ""}`}>{r.net_pence ? gbp(r.net_pence) : ""}</td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
            {(kind ? rows.filter((r) => r.kind === kind).length : rows.length) > 300 && <p className="mt-2 text-xs text-gray-500">Showing the latest 300. Download the CSV for the full month.</p>}
          </section>
        </>
      )}
    </div>
  );
}
