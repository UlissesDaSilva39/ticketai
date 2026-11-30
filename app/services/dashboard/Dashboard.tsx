"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { BarChart3, CalendarDays, Eye, Inbox, MessageSquareQuote, Pause, Pencil, Play, Plus, ShoppingBag, Star, Store, Trash2 } from "lucide-react";
import { CATEGORIES, ORDER_STATUS, gbp, type Package, type ServiceCategory } from "@/lib/services/catalog";

type Mine = { id: string; category: ServiceCategory; specialty: string; title: string; status: string; packages: Package[]; views: number; rating_avg: number; rating_count: number; orders_completed: number };
type OrderRow = { id: string; title: string; status: string; kind: string; total_pence: number; price_pence: number; seller_fee_pence: number; seller_earn_pence: number; released: boolean; event_date: string | null; due_at: string | null; created_at: string; other: string };
type Quote = { id: string; listingTitle: string; other: string; brief: string; event_date: string | null; hours: number | null; price_pence: number | null; delivery_days: number | null; seller_note: string | null; status: string; created_at: string };
type Tab = "orders" | "purchases" | "quotes" | "calendar" | "listings" | "stats";
type Stats = { views: number; orders: number; conversion: number; earnedThisMonth: number; earnedTotal: number; inEscrow: number; rating: number | null; reviews: number; repeatBuyers: number; responseHours: number | null; listings: { id: string; title: string; views: number; orders: number; conversion: number; rating: number; reviews: number }[] };

const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800";
const btn = "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-200 hover:border-emerald-500";
const input = "w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-gray-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500";
const TONE = { amber: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300", emerald: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300", gray: "bg-gray-100 text-gray-700 dark:bg-zinc-800 dark:text-gray-300", red: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300", blue: "bg-sky-100 text-sky-800 dark:bg-sky-900/30 dark:text-sky-300" };
const ACTIVE = ["in_progress", "delivered", "revision", "booked", "awaiting_balance", "performed", "disputed"];

export default function Dashboard() {
  const router = useRouter();
  const sp = useSearchParams();
  const [tab, setTab] = useState<Tab>((["orders", "purchases", "quotes", "calendar", "listings", "stats"].includes(sp.get("tab") ?? "") ? sp.get("tab") : "orders") as Tab);
  const [listings, setListings] = useState<Mine[] | null>(null);
  const [orders, setOrders] = useState<{ selling: OrderRow[]; buying: OrderRow[] } | null>(null);
  const [quotes, setQuotes] = useState<{ received: Quote[]; sent: Quote[] } | null>(null);
  const [days, setDays] = useState<{ day: string; status: string; order_id: string | null }[] | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);

  const load = useCallback(async () => {
    const [l, o, q, d, st] = await Promise.all([
      fetch("/api/services/mine", { cache: "no-store" }),
      fetch("/api/services/orders", { cache: "no-store" }),
      fetch("/api/services/quotes", { cache: "no-store" }),
      fetch("/api/services/availability", { cache: "no-store" }),
      fetch("/api/services/stats", { cache: "no-store" }),
    ]);
    if (l.status === 401) return router.replace("/login?redirect=/services/dashboard");
    setListings((await l.json().catch(() => ({}))).listings ?? []);
    setOrders(await o.json().catch(() => ({ selling: [], buying: [] })));
    setQuotes(await q.json().catch(() => ({ received: [], sent: [] })));
    setDays((await d.json().catch(() => ({}))).days ?? []);
    setStats(await st.json().catch(() => null));
  }, [router]);
  useEffect(() => {
    load();
  }, [load]);

  async function listingAct(id: string, how: "pause" | "resume" | "delete") {
    if (how === "delete" && !confirm("Delete this listing? Past orders and reviews are kept.")) return;
    await fetch(`/api/services/${id}`, how === "delete" ? { method: "DELETE" } : { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: how === "pause" ? "paused" : "active" }) });
    load();
  }

  const selling = orders?.selling ?? [];
  const inEscrow = selling.filter((o) => ACTIVE.includes(o.status)).reduce((s, o) => s + (o.price_pence - o.seller_fee_pence), 0);
  const earned = selling.filter((o) => o.released).reduce((s, o) => s + o.seller_earn_pence, 0);
  const pendingQuotes = (quotes?.received ?? []).filter((q) => q.status === "requested").length;
  const TABS: { id: Tab; label: string; Icon: typeof Inbox; badge?: number }[] = [
    { id: "orders", label: "Orders", Icon: Inbox, badge: selling.filter((o) => ACTIVE.includes(o.status)).length },
    { id: "purchases", label: "Purchases", Icon: ShoppingBag },
    { id: "quotes", label: "Quotes", Icon: MessageSquareQuote, badge: pendingQuotes },
    { id: "calendar", label: "Calendar", Icon: CalendarDays },
    { id: "listings", label: "My services", Icon: Store },
    { id: "stats", label: "Stats", Icon: BarChart3 },
  ];

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-zinc-950 py-8 sm:py-12 px-4">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Link href="/services" className="text-xs font-semibold text-gray-500 hover:text-emerald-600">← GRID Services</Link>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white mt-2">Seller dashboard</h1>
          </div>
          <Link href="/services/new" className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full font-bold text-white bg-emerald-600 hover:bg-emerald-700"><Plus className="w-4 h-4" aria-hidden="true" /> New service</Link>
        </header>

        <div className="grid gap-3 sm:grid-cols-3">
          {[
            ["Held for you (in progress)", gbp(inEscrow), "Released when buyers approve"],
            ["Earned from services", gbp(earned), "In your GRID balance"],
            ["Active orders", String(selling.filter((o) => ACTIVE.includes(o.status)).length), `${pendingQuotes} quote request${pendingQuotes === 1 ? "" : "s"} waiting`],
          ].map(([k, v, s]) => (
            <div key={k} className={`${card} p-4`}>
              <p className="text-xs text-gray-500">{k}</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-white">{v}</p>
              <p className="text-xs text-gray-500">{s}</p>
            </div>
          ))}
        </div>
        <p className="text-sm text-gray-600 dark:text-gray-400 -mt-2">Withdraw your earnings from <Link href="/earnings" className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline">Earnings</Link>.</p>

        <div role="tablist" aria-label="Dashboard" className="flex gap-1 overflow-x-auto border-b border-gray-200 dark:border-zinc-800">
          {TABS.map(({ id, label, Icon, badge }) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-bold whitespace-nowrap border-b-2 -mb-px ${tab === id ? "border-emerald-600 text-emerald-700 dark:text-emerald-400" : "border-transparent text-gray-500 hover:text-gray-900 dark:hover:text-white"}`}>
              <Icon className="w-4 h-4" aria-hidden="true" /> {label}
              {!!badge && <span className="min-w-5 px-1.5 rounded-full bg-emerald-600 text-white text-[11px]">{badge}</span>}
            </button>
          ))}
        </div>

        {(tab === "orders" || tab === "purchases") && <OrderList rows={tab === "orders" ? orders?.selling ?? null : orders?.buying ?? null} seller={tab === "orders"} />}
        {tab === "quotes" && <Quotes data={quotes} reload={load} />}
        {tab === "calendar" && <Calendar days={days} reload={load} />}
        {tab === "stats" && <StatsView s={stats} />}
        {tab === "listings" && (
          listings === null ? <div className="h-32 rounded-2xl bg-white dark:bg-zinc-900 animate-pulse" /> : listings.length === 0 ? (
            <div className={`${card} p-8 text-center`}>
              <p className="font-semibold text-gray-900 dark:text-white">You haven&apos;t listed a service yet.</p>
              <p className="text-sm text-gray-500 mt-1">Session players, engineers and DJs earn on GRID with payment held up front.</p>
            </div>
          ) : (
            <ul className="space-y-3">
              {listings.map((l) => (
                <li key={l.id} className={`${card} p-4 flex flex-wrap items-center gap-4`}>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">{CATEGORIES[l.category].label} · {l.specialty} {l.status === "paused" && <span className="ml-1 px-1.5 py-0.5 rounded bg-gray-100 dark:bg-zinc-800 text-gray-600 dark:text-gray-300">Paused</span>}</p>
                    <Link href={`/services/${l.id}`} className="font-bold text-gray-900 dark:text-white hover:underline">{l.title}</Link>
                    <p className="text-xs text-gray-500 mt-1 flex flex-wrap gap-3">
                      <span>From {gbp(Math.min(...l.packages.map((p) => p.price_pence)))}</span>
                      <span className="inline-flex items-center gap-1"><Eye className="w-3.5 h-3.5" aria-hidden="true" /> {l.views} views</span>
                      <span className="inline-flex items-center gap-1"><Star className="w-3.5 h-3.5" aria-hidden="true" /> {l.rating_count ? `${Number(l.rating_avg).toFixed(1)} (${l.rating_count})` : "No reviews yet"}</span>
                      <span>{l.orders_completed} completed</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Link href={`/services/${l.id}/edit`} className={btn}><Pencil className="w-3.5 h-3.5" aria-hidden="true" /> Edit</Link>
                    {l.status === "active" ? <button type="button" onClick={() => listingAct(l.id, "pause")} className={btn}><Pause className="w-3.5 h-3.5" aria-hidden="true" /> Pause</button> : <button type="button" onClick={() => listingAct(l.id, "resume")} className={btn}><Play className="w-3.5 h-3.5" aria-hidden="true" /> Resume</button>}
                    <button type="button" onClick={() => listingAct(l.id, "delete")} className={`${btn} hover:!border-red-500 hover:text-red-600`}><Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> Delete</button>
                  </div>
                </li>
              ))}
            </ul>
          )
        )}
      </div>
    </div>
  );
}

function OrderList({ rows, seller }: { rows: OrderRow[] | null; seller: boolean }) {
  if (rows === null) return <div className="h-32 rounded-2xl bg-white dark:bg-zinc-900 animate-pulse" />;
  if (!rows.length) return <div className={`${card} p-8 text-center text-gray-600 dark:text-gray-400`}>{seller ? "No orders yet. Share your service link to get your first booking." : <>No purchases yet. <Link href="/services" className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline">Find a service</Link>.</>}</div>;
  return (
    <ul className="space-y-3">
      {rows.map((o) => {
        const st = ORDER_STATUS[o.status] ?? { label: o.status, tone: "gray" as const };
        return (
          <li key={o.id}>
            <Link href={`/services/orders/${o.id}`} className={`${card} p-4 flex flex-wrap items-center gap-3 hover:border-emerald-400`}>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-gray-900 dark:text-white truncate">{o.title}</p>
                <p className="text-xs text-gray-500">{seller ? "Buyer" : "Seller"}: {o.other} · {o.kind === "onsite" && o.event_date ? `Event ${new Date(`${o.event_date}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : o.due_at ? `Due ${new Date(o.due_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : new Date(o.created_at).toLocaleDateString("en-GB")}</p>
              </div>
              <span className="font-bold text-gray-900 dark:text-white">{gbp(seller ? o.price_pence - o.seller_fee_pence : o.total_pence)}</span>
              <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${TONE[st.tone]}`}>{st.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Quotes({ data, reload }: { data: { received: Quote[]; sent: Quote[] } | null; reload: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [price, setPrice] = useState("");
  const [daysN, setDaysN] = useState("");
  const [note, setNote] = useState("");
  const [venue, setVenue] = useState("");
  const [msg, setMsg] = useState("");
  if (!data) return <div className="h-32 rounded-2xl bg-white dark:bg-zinc-900 animate-pulse" />;

  async function act(id: string, body: Record<string, unknown>) {
    setMsg("");
    const r = await fetch(`/api/services/quotes/${id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (d.url) return void (window.location.href = d.url);
    if (!r.ok) return setMsg(d.error || "Something went wrong.");
    setOpen(null);
    reload();
  }

  const row = (q: Quote, received: boolean) => (
    <li key={q.id} className={`${card} p-4 space-y-2`}>
      <div className="flex flex-wrap justify-between gap-2">
        <p className="font-bold text-gray-900 dark:text-white">{q.listingTitle}</p>
        <span className="text-xs font-bold uppercase text-gray-500">{q.status}</span>
      </div>
      <p className="text-xs text-gray-500">{received ? "From" : "To"} {q.other} · {new Date(q.created_at).toLocaleDateString("en-GB")}{q.event_date ? ` · Event ${q.event_date}` : ""}{q.hours ? ` · ${q.hours} h` : ""}</p>
      <p className="text-sm text-gray-800 dark:text-gray-200 whitespace-pre-line">{q.brief}</p>
      {q.price_pence && <p className="text-sm"><strong>Offer: {gbp(q.price_pence)}</strong>{q.delivery_days ? ` · ${q.delivery_days}-day delivery` : ""}{q.seller_note ? ` · “${q.seller_note}”` : ""}</p>}
      {received && q.status === "requested" && (open === q.id ? (
        <div className="grid gap-2 sm:grid-cols-[120px_120px_1fr_auto] items-end">
          <div><label className="text-xs font-semibold" htmlFor={`qp-${q.id}`}>Price (£)</label><input id={`qp-${q.id}`} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^0-9.]/g, ""))} className={input} /></div>
          <div><label className="text-xs font-semibold" htmlFor={`qd-${q.id}`}>Delivery days</label><input id={`qd-${q.id}`} inputMode="numeric" value={daysN} onChange={(e) => setDaysN(e.target.value.replace(/\D/g, ""))} className={input} /></div>
          <div><label className="text-xs font-semibold" htmlFor={`qn-${q.id}`}>Note</label><input id={`qn-${q.id}`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} className={input} /></div>
          <button type="button" onClick={() => act(q.id, { action: "offer", pricePence: Math.round(parseFloat(price || "0") * 100), deliveryDays: Number(daysN) || null, note })} className="px-4 py-2 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700">Send offer</button>
        </div>
      ) : (
        <div className="flex gap-2">
          <button type="button" onClick={() => { setOpen(q.id); setPrice(""); setDaysN(""); setNote(""); }} className="px-4 py-2 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700">Make an offer</button>
          <button type="button" onClick={() => act(q.id, { action: "decline" })} className={btn}>Decline</button>
        </div>
      ))}
      {!received && q.status === "offered" && (
        <div className="flex flex-wrap gap-2 items-end">
          {q.event_date && <div className="flex-1 min-w-48"><label className="text-xs font-semibold" htmlFor={`qv-${q.id}`}>Venue or address *</label><input id={`qv-${q.id}`} value={venue} onChange={(e) => setVenue(e.target.value)} maxLength={200} className={input} /></div>}
          <button type="button" onClick={() => act(q.id, { action: "accept", venue })} className="px-4 py-2 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700">Accept &amp; pay securely</button>
        </div>
      )}
    </li>
  );

  return (
    <div className="space-y-6">
      {msg && <p role="alert" className="rounded-xl bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 p-3 text-sm">{msg}</p>}
      <section><h2 className="font-bold text-gray-900 dark:text-white mb-2">Requests for you</h2>{data.received.length ? <ul className="space-y-3">{data.received.map((q) => row(q, true))}</ul> : <p className="text-sm text-gray-500">No quote requests yet.</p>}</section>
      <section><h2 className="font-bold text-gray-900 dark:text-white mb-2">Quotes you asked for</h2>{data.sent.length ? <ul className="space-y-3">{data.sent.map((q) => row(q, false))}</ul> : <p className="text-sm text-gray-500">You haven&apos;t asked for any quotes.</p>}</section>
    </div>
  );
}

function Calendar({ days, reload }: { days: { day: string; status: string; order_id: string | null }[] | null; reload: () => void }) {
  const [month, setMonth] = useState(0);
  if (!days) return <div className="h-64 rounded-2xl bg-white dark:bg-zinc-900 animate-pulse" />;
  const byDay = new Map(days.map((d) => [d.day, d]));
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() + month, 1);
  const total = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7;
  const today = now.toISOString().slice(0, 10);
  const iso = (d: number) => `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

  async function toggle(day: string) {
    const cur = byDay.get(day);
    if (cur?.status === "booked") return;
    await fetch("/api/services/availability", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ day, blocked: !cur }) });
    reload();
  }

  return (
    <div className={`${card} p-5`}>
      <div className="flex items-center justify-between">
        <button type="button" disabled={month === 0} onClick={() => setMonth((m) => m - 1)} className={btn} aria-label="Previous month">←</button>
        <p className="font-bold text-gray-900 dark:text-white">{first.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</p>
        <button type="button" disabled={month >= 23} onClick={() => setMonth((m) => m + 1)} className={btn} aria-label="Next month">→</button>
      </div>
      <p className="text-xs text-gray-500 mt-2">Tap a day to block or free it. Booked days are set by paid orders. Buyers can&apos;t book blocked or booked days.</p>
      <div className="grid grid-cols-7 gap-1 mt-4 text-center text-xs font-semibold text-gray-500">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d}>{d}</span>)}</div>
      <div className="grid grid-cols-7 gap-1 mt-1">
        {Array.from({ length: lead }).map((_, i) => <span key={`l${i}`} />)}
        {Array.from({ length: total }).map((_, i) => {
          const d = iso(i + 1);
          const s = byDay.get(d)?.status;
          const past = d < today;
          return (
            <button key={d} type="button" disabled={past || s === "booked"} onClick={() => toggle(d)} aria-label={`${d}: ${s ?? "available"}`} className={`aspect-square rounded-lg text-sm font-semibold ${past ? "text-gray-300 dark:text-zinc-700" : s === "booked" ? "bg-emerald-600 text-white" : s === "blocked" ? "bg-gray-300 dark:bg-zinc-700 text-gray-700 dark:text-gray-200 line-through" : "bg-gray-50 dark:bg-zinc-800 text-gray-800 dark:text-gray-200 hover:bg-emerald-50 dark:hover:bg-emerald-900/30"}`}>
              {i + 1}
            </button>
          );
        })}
      </div>
      <div className="flex gap-4 mt-3 text-xs text-gray-500"><span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded bg-emerald-600" /> Booked</span><span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded bg-gray-300 dark:bg-zinc-700" /> Blocked</span></div>
    </div>
  );
}

function StatsView({ s }: { s: Stats | null }) {
  if (!s || !("views" in s)) return <div className="h-40 rounded-2xl bg-white dark:bg-zinc-900 animate-pulse" />;
  const tiles: [string, string, string][] = [
    ["Listing views", s.views.toLocaleString("en-GB"), "All your services"],
    ["Orders", String(s.orders), `${s.conversion}% of views became orders`],
    ["Earned this month", gbp(s.earnedThisMonth), `${gbp(s.earnedTotal)} all time`],
    ["Held for you", gbp(s.inEscrow), "Released when buyers approve"],
    ["Rating", s.rating ? `${s.rating.toFixed(1)} ★` : "—", `${s.reviews} review${s.reviews === 1 ? "" : "s"}`],
    ["Reply time", s.responseHours != null ? `${Math.max(1, Math.round(s.responseHours))} h` : "—", s.responseHours != null && s.responseHours < 24 ? "Fast Responder badge" : "Reply to quotes within 24 h to earn a badge"],
  ];
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {tiles.map(([k, v, sub]) => (
          <div key={k} className={`${card} p-4`}>
            <p className="text-xs text-gray-500">{k}</p>
            <p className="text-2xl font-bold text-gray-900 dark:text-white">{v}</p>
            <p className="text-xs text-gray-500">{sub}</p>
          </div>
        ))}
      </div>
      <p className="text-sm text-gray-600 dark:text-gray-400">{s.repeatBuyers} repeat buyer{s.repeatBuyers === 1 ? "" : "s"}. Tips: answer quotes quickly, add portfolio links, and <Link href="/boost" className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline">Boost</Link> your best listing to appear first.</p>
      {s.listings.length > 0 && (
        <div className={`${card} overflow-x-auto`}>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-gray-500"><th className="p-3">Service</th><th className="p-3">Views</th><th className="p-3">Orders</th><th className="p-3">Conversion</th><th className="p-3">Rating</th></tr></thead>
            <tbody>
              {s.listings.map((l) => (
                <tr key={l.id} className="border-t border-gray-100 dark:border-zinc-800">
                  <td className="p-3"><Link href={`/services/${l.id}`} className="font-semibold text-gray-900 dark:text-white hover:underline">{l.title}</Link></td>
                  <td className="p-3">{l.views}</td>
                  <td className="p-3">{l.orders}</td>
                  <td className="p-3">{l.conversion}%</td>
                  <td className="p-3">{l.reviews ? `${l.rating.toFixed(1)} (${l.reviews})` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
