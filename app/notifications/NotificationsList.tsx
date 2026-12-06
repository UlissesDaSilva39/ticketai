"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { markAllAsRead, markAsRead } from "./actions";
import { refreshMe } from "@/lib/hooks/useMe";
import { CalendarCheck, Eye, Heart, Radio, ShoppingBag, UserPlus } from "lucide-react";
import { gbp, type ShopItem } from "@/lib/posts/shop";

export type NotificationRow = {
  id: string;
  type: string | null;
  title: string;
  body: string | null;
  href: string | null;
  read_at: string | null;
  created_at: string;
};

const TABS = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "messages", label: "Messages" },
  { id: "money", label: "Bookings & money" },
  { id: "activity", label: "Activity" },
] as const;
type Tab = (typeof TABS)[number]["id"];

const ICONS: Record<string, string> = { message: "💬", messages: "💬", referral: "🎉", booking: "📅", service_order: "📅", follow: "➕", friend_accepted: "🤝", like: "♥", comment: "💭", event: "🎫", event_reminder: "🎫", live: "🔴", payment: "💷", marketplace_sale: "💷", marketplace: "🛍️", licence: "📜", withdrawal: "🏦", coins: "🪙", group: "👥", pro: "⭐", writers: "✍️", remix: "🎛️" };

const MESSAGE_TYPES = new Set(["message", "messages"]);
// Bookings, sales and payouts: the "Bookings & money" tab.
const MONEY_TYPES = new Set(["booking", "service_order", "payment", "marketplace_sale", "marketplace", "licence", "withdrawal", "coins"]);

type Action = { label: string; href: string; main?: boolean };
/** One-tap next step for each kind of notification (only internal links). */
function actionsFor(n: NotificationRow): Action[] {
  const href = safeHref(n.href);
  const t = n.type ?? "";
  if (MESSAGE_TYPES.has(t)) return href ? [{ label: "Reply", href, main: true }] : [];
  if (t === "booking" || t === "service_order") return href ? [{ label: "Review booking", href, main: true }] : [];
  if (t === "marketplace_sale" || t === "payment" || t === "licence" || t === "coins" || t === "withdrawal") return [{ label: "View earnings", href: "/earnings" }];
  if (t === "live") return href ? [{ label: "Join live", href, main: true }] : [];
  if (t === "event" || t === "event_reminder") return href ? [{ label: "Get tickets", href, main: true }] : [];
  if (t === "follow" || t === "friend_accepted") return href ? [{ label: "View profile", href, main: true }] : [];
  if (t === "like" || t === "comment") {
    const out: Action[] = [{ label: "Boost this post", href: "/boost", main: true }];
    if (href) out.push({ label: "View post", href });
    return out;
  }
  if (t === "pro") return [{ label: "See plans", href: "/pro", main: true }];
  if (t === "writers") return href ? [{ label: "Open song", href, main: true }] : [];
  if (t === "remix") return href ? [{ label: "Open", href, main: true }] : [];
  return [];
}

type Promo = { session: { id: string; title: string; live: boolean; label: string } | null; item: ShopItem | null };
type Summary = { followers: number | null; hypes: number | null; views: number | null };

function ago(iso: string) {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d}d`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

// Only follow internal links from notifications.
const safeHref = (h: string | null) => (h && h.startsWith("/") && !h.startsWith("//") ? h : null);

export default function NotificationsList({ initial }: { initial: NotificationRow[] }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [tab, setTab] = useState<Tab>("all");
  const [busy, setBusy] = useState(false);
  const [promo, setPromo] = useState<Promo>({ session: null, item: null });
  const [summary, setSummary] = useState<Summary | null>(null);
  const [offers, setOffers] = useState(0);

  useEffect(() => {
    let live = true;
    const get = (u: string) => fetch(u, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    void get("/api/messages/for-you").then((d) => live && d && setPromo({ session: d.session ?? null, item: d.item ?? null }));
    void get("/api/notifications/summary").then((d) => live && d && setSummary(d));
    void get("/api/messages/deals").then((d) => live && setOffers(d?.waiting?.length ?? 0));
    return () => { live = false; };
  }, []);

  const unreadCount = items.filter((n) => !n.read_at).length;
  const shown = useMemo(() => {
    if (tab === "unread") return items.filter((n) => !n.read_at);
    if (tab === "messages") return items.filter((n) => MESSAGE_TYPES.has(n.type ?? ""));
    if (tab === "money") return items.filter((n) => MONEY_TYPES.has(n.type ?? ""));
    if (tab === "activity") return items.filter((n) => !MESSAGE_TYPES.has(n.type ?? "") && !MONEY_TYPES.has(n.type ?? ""));
    return items;
  }, [items, tab]);

  async function open(n: NotificationRow) {
    if (!n.read_at) {
      setItems((cur) => cur.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)));
      void markAsRead(n.id).then(() => refreshMe()).catch(() => undefined);
    }
    const href = safeHref(n.href);
    if (href) router.push(href);
  }

  async function readAll() {
    setBusy(true);
    const now = new Date().toISOString();
    setItems((cur) => cur.map((x) => (x.read_at ? x : { ...x, read_at: now })));
    try {
      await markAllAsRead();
      refreshMe();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <WeekStrip summary={summary} offers={offers} />
      <div>
        <div className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm overflow-hidden">
          <div className="flex items-center justify-between gap-3 p-4 border-b border-gray-200 dark:border-zinc-800">
            <h1 className="text-xl font-semibold text-gray-900 dark:text-white">Notifications</h1>
            <div className="flex items-center gap-3">
              {unreadCount > 0 && (
                <button type="button" onClick={readAll} disabled={busy} className="text-sm font-semibold text-emerald-700 dark:text-emerald-400 hover:underline disabled:opacity-50">
                  Mark all as read
                </button>
              )}
              <Link href="/settings/notifications" className="text-sm text-gray-500 hover:text-gray-900 dark:hover:text-white">
                Settings
              </Link>
            </div>
          </div>

          <div className="flex gap-2 px-4 py-3 border-b border-gray-100 dark:border-zinc-800 overflow-x-auto" role="tablist">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ${
                  tab === t.id ? "bg-emerald-700 text-white" : "border border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-zinc-800"
                }`}
              >
                {t.label}
                {t.id === "unread" && unreadCount > 0 ? ` (${unreadCount})` : ""}
              </button>
            ))}
          </div>

          {shown.length === 0 ? (
            <div className="p-10 text-center">
              <p className="font-semibold text-gray-900 dark:text-white">{tab === "unread" ? "You're all caught up" : "No notifications yet"}</p>
              <p className="mt-1 text-sm text-gray-500">Messages, applications and invites will show up here.</p>
            </div>
          ) : (
            <ul>
              {shown.map((n, i) => (
                <PromoSlot key={n.id} index={i} last={shown.length - 1} promo={tab === "all" ? promo : null}>
                <li className={`border-b last:border-b-0 border-gray-100 dark:border-zinc-800 ${n.read_at ? "" : "bg-emerald-50/60 dark:bg-emerald-900/10"}`}>
                  <button
                    type="button"
                    onClick={() => open(n)}
                    className="w-full text-left flex items-start gap-3 p-4 hover:bg-gray-50/70 dark:hover:bg-zinc-800/60"
                  >
                    <span aria-hidden="true" className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-full bg-gray-100 dark:bg-zinc-800 text-lg">
                      {ICONS[n.type ?? ""] ?? "🔔"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm ${n.read_at ? "text-gray-700 dark:text-gray-300" : "font-semibold text-gray-900 dark:text-white"}`}>{n.title}</span>
                      {n.body && <span className="mt-0.5 block text-sm text-gray-500 line-clamp-2">{n.body}</span>}
                      <span className="mt-1 block text-xs text-gray-400">{ago(n.created_at)}</span>
                    </span>
                    {!n.read_at && <span aria-label="Unread" className="mt-2 h-2.5 w-2.5 flex-shrink-0 rounded-full bg-emerald-600" />}
                  </button>
                  {actionsFor(n).length > 0 && (
                    <span className="flex flex-wrap gap-2 pl-[68px] pr-4 pb-3 -mt-2" data-testid="notif-actions">
                      {actionsFor(n).map((a) => (
                        <Link key={a.label} href={a.href} onClick={() => { if (!n.read_at) { setItems((cur) => cur.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x))); void markAsRead(n.id).then(() => refreshMe()).catch(() => undefined); } }} className={a.main ? MAIN_BTN : SUB_BTN}>{a.label}</Link>
                      ))}
                    </span>
                  )}
                </li>
                </PromoSlot>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

const MAIN_BTN = "rounded-full bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1 text-xs font-bold";
const SUB_BTN = "rounded-full border border-emerald-600 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 px-3 py-1 text-xs font-bold";
const TAG = "text-[10px] font-bold uppercase tracking-wide bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 rounded px-1.5 py-0.5";

/** The notification, then a clearly-labelled GRID promotion after the 3rd (Session) and 6th (Shop) rows, or after the last row when there are fewer. */
function PromoSlot({ index, last, promo, children }: { index: number; last: number; promo: Promo | null; children: React.ReactNode }) {
  const s = promo?.session;
  const it = promo?.item;
  return (
    <>
      {children}
      {index === Math.min(2, last) && s && (
        <li className="border-b border-gray-100 dark:border-zinc-800 p-4 bg-gradient-to-r from-red-50 to-white dark:from-red-900/10 dark:to-zinc-900 flex items-start gap-3" data-testid="promo-session">
          <span aria-hidden="true" className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-full bg-red-600 text-white"><Radio className="w-5 h-5" /></span>
          <span className="min-w-0 flex-1 text-sm">
            <span className={TAG}>Promoted</span>{" "}
            <span className="text-[10px] font-bold text-red-600">● {s.live ? "LIVE NOW" : "GRID SESSIONS"}</span>
            <b className="block mt-1 text-gray-900 dark:text-white">{s.title}</b>
            <span className="block text-gray-500">{s.label}</span>
            <span className="mt-2 flex flex-wrap gap-2"><Link href={`/live/${s.id}`} className={MAIN_BTN}>{s.live ? "Join now" : "See session"}</Link><Link href="/sessions" className={SUB_BTN}>More sessions</Link></span>
          </span>
        </li>
      )}
      {index === Math.min(5, last) && it && (
        <li className="border-b border-gray-100 dark:border-zinc-800 p-4 flex items-start gap-3" data-testid="promo-shop">
          {it.cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={it.cover} alt="" className="h-12 w-12 flex-shrink-0 rounded-lg object-cover" />
          ) : (
            <span aria-hidden="true" className="h-12 w-12 flex-shrink-0 rounded-lg bg-gradient-to-br from-emerald-500 to-emerald-800 grid place-items-center text-white"><ShoppingBag className="w-5 h-5" /></span>
          )}
          <span className="min-w-0 flex-1 text-sm">
            <span className={TAG}>From the Shop</span>
            <b className="block mt-1 text-gray-900 dark:text-white">{it.title}{it.pricePence !== null && ` · ${it.priceFrom ? "from " : ""}${gbp(it.pricePence)}`}</b>
            <span className="block text-gray-500">{[it.label, it.detail, it.safe].filter(Boolean).join(" · ")}</span>
            <span className="mt-2 flex flex-wrap gap-2">
              {it.action.href.startsWith("/") && <Link href={it.action.href} className={MAIN_BTN}>{it.action.label}</Link>}
              {it.secondary?.href.startsWith("/") && <Link href={it.secondary.href} className={SUB_BTN}>{it.secondary.label}</Link>}
            </span>
          </span>
        </li>
      )}
    </>
  );
}

const COLS: Record<number, string> = { 1: "grid-cols-1", 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "sm:grid-cols-4" };

/** "This week": new followers, hypes, profile views and booking offers waiting. */
function WeekStrip({ summary, offers }: { summary: Summary | null; offers: number }) {
  if (!summary) return null;
  const cells = [
    { Icon: UserPlus, n: summary.followers, label: "new followers", href: "/connections" },
    { Icon: Heart, n: summary.hypes, label: "hypes on your posts", href: "/profile" },
    { Icon: Eye, n: summary.views, label: "profile views", href: "/pro" },
    { Icon: CalendarCheck, n: offers > 0 ? offers : null, label: offers === 1 ? "booking offer" : "booking offers", href: "/messages" },
  ].filter((c): c is { Icon: typeof UserPlus; n: number; label: string; href: string } => c.n !== null);
  if (!cells.length) return null;
  return (
    <div className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm p-4" data-testid="week-strip">
      <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Your week on GRID</p>
      <div className={`mt-3 grid grid-cols-2 ${COLS[cells.length] ?? "sm:grid-cols-4"} gap-2 text-center`}>
        {cells.map(({ Icon, n, label, href }) => (
          <Link key={label} href={href} className="rounded-lg bg-emerald-50 dark:bg-emerald-900/20 py-2 px-1 hover:bg-emerald-100 dark:hover:bg-emerald-900/40">
            <Icon className="w-4 h-4 mx-auto text-emerald-600" aria-hidden="true" />
            <b className="block text-lg text-gray-900 dark:text-white">{n > 999 ? "999+" : n}</b>
            <span className="text-[11px] text-gray-600 dark:text-gray-400">{label}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
