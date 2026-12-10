import Link from "next/link";
import { AlertTriangle, Download, Package, Ticket, Wrench } from "lucide-react";
import { kindLabel, type HubOrder } from "@/lib/orders/hub";

const TONE = {
  emerald: "bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300",
  amber: "bg-amber-50 text-amber-900 dark:bg-amber-900/30 dark:text-amber-200",
  blue: "bg-blue-50 text-blue-800 dark:bg-blue-900/30 dark:text-blue-200",
  red: "bg-red-50 text-red-800 dark:bg-red-900/30 dark:text-red-300",
  gray: "bg-gray-100 text-gray-700 dark:bg-zinc-800 dark:text-gray-300",
};
const ICON = { ticket: Ticket, gear: Package, digital: Download, service: Wrench };
export const gbp = (p: number | null) => (p === null ? "" : `£${(p / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

export default function OrderRow({ o, side }: { o: HubOrder; side: "buying" | "selling" }) {
  const Icon = ICON[o.kind];
  const external = o.href.startsWith("/api/");
  return (
    <li className="flex items-start gap-3 py-4">
      <span className="w-10 h-10 shrink-0 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 grid place-items-center" aria-hidden="true"><Icon className="w-5 h-5" /></span>
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="font-bold text-gray-900 dark:text-white truncate max-w-full">{o.title}</p>
          <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">{kindLabel(o.kind)}</span>
        </div>
        <p className="text-sm text-gray-600 dark:text-gray-400">{[o.detail, o.other ? `${side === "buying" ? "from" : "to"} ${o.other}` : null, new Date(o.date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })].filter(Boolean).join(" · ")}</p>
        <p className="mt-1 flex flex-wrap items-center gap-2">
          <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${TONE[o.tone]}`}>{o.status}</span>
          {o.problem && <span className="inline-flex items-center gap-1 text-xs font-bold text-red-700 dark:text-red-400"><AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />{o.problem.open ? "Problem under review" : "Problem resolved"}</span>}
          {side === "buying" && o.kind === "digital" && o.tone !== "gray" && <Link href={`/problems/new?kind=digital&id=${o.id}`} className="text-xs font-semibold text-gray-500 hover:text-red-700 hover:underline">Report a problem</Link>}
        </p>
      </div>
      <div className="text-right shrink-0">
        <p className="font-bold text-gray-900 dark:text-white tabular-nums">{gbp(o.amountPence)}</p>
        {external ? <a href={o.href} className="mt-1 inline-block text-sm font-semibold text-emerald-700 dark:text-emerald-400 hover:underline">Download</a> : <Link href={o.href} className="mt-1 inline-block text-sm font-semibold text-emerald-700 dark:text-emerald-400 hover:underline">{o.kind === "ticket" ? "View ticket" : "Open order"}</Link>}
      </div>
    </li>
  );
}
