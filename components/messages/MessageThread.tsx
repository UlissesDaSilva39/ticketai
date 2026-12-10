"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Briefcase, Disc3, FileSignature, PartyPopper, Plus, Send, ShieldCheck, Shirt, ShoppingBag, Sparkles, Ticket, X } from "lucide-react";
import { CelebrateCard, CelebrateDialog, MomentBanner } from "./Celebrate";
import { parseCelebration, type Moment } from "@/lib/messages/celebrate";
import BookingCard from "./BookingCard";
import BookingForm from "./BookingForm";
import ChatItemCard from "./ChatItemCard";
import { DEAL_READY } from "./DealPanel";
import { itemLinks, mentionsOffPlatformPayment, quoteLinks, shareLink } from "@/lib/messages/commerce";
import { gbp, ITEM_KINDS, type ShopItem } from "@/lib/posts/shop";

type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  read_at: string | null;
  created_at: string;
};

type Props = {
  conversationId: string;
  currentUserId: string;
  otherName: string;
  otherId?: string;
  otherUsername?: string | null;
  initialMessages: Message[];
  initialDraft?: string;
};

/** One-tap offer buttons above the message box: which of your items each one lists. */
const OFFERS = [
  { id: "beat", label: "Sell a beat", Icon: Disc3, kinds: ["listing"], title: "Sell a beat or pack" },
  { id: "licence", label: "License a track", Icon: FileSignature, kinds: ["licence"], title: "License a track" },
  { id: "merch", label: "Merch", Icon: Shirt, kinds: ["merch", "gear"], title: "Sell merch or gear" },
  { id: "tickets", label: "Tickets", Icon: Ticket, kinds: ["event"], title: "Send tickets" },
] as const;
type OfferId = (typeof OFFERS)[number]["id"];

function timeShort(iso: string) {
  const d = new Date(iso);
  return d.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/London",
  });
}

// "Today" / "Yesterday" / "Mon 3 Nov" divider between days.
function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86_400_000);
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  if (same(d, today)) return "Today";
  if (same(d, yesterday)) return "Yesterday";
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

export default function MessageThread({
  conversationId,
  currentUserId,
  otherName,
  otherId,
  otherUsername = null,
  initialMessages,
  initialDraft = "",
}: Props) {
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [text, setText] = useState(initialDraft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const router = useRouter();
  const supa = useRef<ReturnType<typeof createClient> | null>(null);
  // GRID items linked in this chat (product cards), the + menu, and the pay-on-GRID tip.
  const [items, setItems] = useState<Record<string, ShopItem | null>>({});
  const asked = useRef(new Set<string>());
  const [menu, setMenu] = useState<null | "menu" | "share" | OfferId>(null);
  const [moment, setMoment] = useState<Moment | null>(null);
  const [celebrating, setCelebrating] = useState(false);
  const [mine, setMine] = useState<Record<string, ShopItem[]> | null>(null);
  const [demo, setDemo] = useState<{ pence: number; href: string } | null>(null);
  const [theirServices, setTheirServices] = useState<ShopItem[]>([]);
  const [booking, setBooking] = useState<null | { mode: "offer" | "request"; services: ShopItem[] }>(null);
  const [noServices, setNoServices] = useState(false);
  const [tipHidden, setTipHidden] = useState(false);
  const tipKey = `grid:pay-tip:${conversationId}`;

  // Something to celebrate with this person? (a new track, a gig, a birthday…)
  useEffect(() => {
    if (!otherId) return;
    let live = true;
    fetch(`/api/messages/moments?userId=${otherId}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : { moments: [] })).then((j) => live && setMoment(j.moments?.[0] ?? null)).catch(() => undefined);
    return () => { live = false; };
  }, [otherId]);

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        setTipHidden(localStorage.getItem(tipKey) === "1");
      } catch {}
    }, 0);
    const ready = (e: Event) => {
      const d = (e as CustomEvent<{ demo: { pence: number; href: string } | null; services?: ShopItem[] }>).detail;
      setDemo(d.demo ?? null);
      setTheirServices(d.services ?? []);
    };
    window.addEventListener(DEAL_READY, ready);
    return () => {
      clearTimeout(t);
      window.removeEventListener(DEAL_READY, ready);
    };
  }, [tipKey]);

  useEffect(() => {
    const refs = messages.flatMap((m) => itemLinks(m.body)).filter((r) => !asked.current.has(`${r.kind}:${r.id}`));
    if (!refs.length) return;
    refs.forEach((r) => asked.current.add(`${r.kind}:${r.id}`));
    fetch("/api/messages/items", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refs }) })
      .then((r) => (r.ok ? r.json() : { items: {} }))
      .then((d) => setItems((x) => ({ ...x, ...Object.fromEntries(refs.map((r) => [`${r.kind}:${r.id}`, (d.items ?? {})[`${r.kind}:${r.id}`] ?? null])) })))
      .catch(() => undefined);
  }, [messages]);

  async function openShare(which: "share" | OfferId = "share") {
    setMenu(which);
    if (mine) return;
    const d = await fetch("/api/posts/sellable", { cache: "no-store" }).then((r) => (r.ok ? r.json() : { items: {} })).catch(() => ({ items: {} }));
    setMine(d.items ?? {});
  }
  async function startOffer() {
    let items = mine;
    if (!items) {
      const d = await fetch("/api/posts/sellable", { cache: "no-store" }).then((r) => (r.ok ? r.json() : { items: {} })).catch(() => ({ items: {} }));
      items = d.items ?? {};
      setMine(items);
    }
    const services = items?.service ?? [];
    if (!services.length) return setNoServices(true);
    setMenu(null);
    setBooking({ mode: "offer", services });
  }
  function offer(i: ShopItem) {
    setMenu(null);
    void sendBody(`${i.title}: ${shareLink(window.location.origin, { kind: i.kind, id: i.id })}`);
  }
  function share(i: ShopItem) {
    const link = shareLink(window.location.origin, { kind: i.kind, id: i.id });
    setText((t) => (t.trim() ? `${t.trim()}\n${link}` : `${i.title}: ${link}`));
    setMenu(null);
  }
  const tipAt = tipHidden ? -1 : messages.findIndex((m) => mentionsOffPlatformPayment(m.body));

  // Scroll to bottom on new messages
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length]);

  // Subscribe to realtime inserts
  useEffect(() => {
    if (!supa.current) supa.current = createClient();
    const client = supa.current;

    const channel = client
      .channel("messages-" + conversationId)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: "conversation_id=eq." + conversationId,
        },
        (payload) => {
          const incoming = payload.new as Message;
          setMessages((prev) =>
            prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
          );
        }
      )
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [conversationId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    await sendBody(body, true);
  }

  /** Send a message now (used by the box and by the one-tap offer buttons). */
  async function sendBody(body: string, fromBox = false) {

    setBusy(true);
    setError(null);

    // Optimistic
    const optimisticId = "temp-" + Date.now();
    const optimistic: Message = {
      id: optimisticId,
      conversation_id: conversationId,
      sender_id: currentUserId,
      body,
      read_at: null,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimistic]);
    if (fromBox) setText("");

    try {
      const res = await fetch("/api/messages/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId, body }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }

      if (!res.ok) {
        setError(data.error || "Failed to send");
        setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
        if (fromBox) setText(body);
        return;
      }

      // Replace optimistic with server row
      if (data.message) {
        setMessages((prev) =>
          prev.map((m) => (m.id === optimisticId ? (data.message as Message) : m))
        );
      }
      // Refresh the conversation list (last message preview and order).
      router.refresh();
    } catch {
      setError("Network error");
      setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      if (fromBox) setText(body);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-white dark:bg-zinc-900">
      {moment && <MomentBanner moment={moment} onCelebrate={() => setCelebrating(true)} />}
      <div className="min-h-0 flex-1 overflow-y-auto p-4" ref={scrollRef} data-testid="message-list">
        {messages.length === 0 ? (
          <div className="text-center text-sm text-gray-400 mt-8">
            No messages yet. Say hi to {otherName}.
          </div>
        ) : (
          <ul className="space-y-3">
            {messages.map((m, i) => {
              const mine = m.sender_id === currentUserId;
              const newDay = i === 0 || new Date(messages[i - 1].created_at).toDateString() !== new Date(m.created_at).toDateString();
              return (
                <li key={m.id} data-testid="message-item" data-mine={mine ? "1" : "0"}>
                  {newDay && (
                    <div className="my-3 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                      <span className="h-px flex-1 bg-gray-200 dark:bg-zinc-800" />
                      {dayLabel(m.created_at)}
                      <span className="h-px flex-1 bg-gray-200 dark:bg-zinc-800" />
                    </div>
                  )}
                  {(() => { const c = parseCelebration(m.body); return c ? (
                  <div className={"flex flex-col " + (mine ? "items-end" : "items-start")}>
                    <CelebrateCard c={c} mine={mine} otherUsername={otherUsername} />
                    <span className="text-[10px] mt-1 text-gray-500 dark:text-gray-400">{timeShort(m.created_at)}</span>
                  </div>
                  ) : (
                  <div className={"flex " + (mine ? "justify-end" : "justify-start")}>
                    <div
                      className={
                        "max-w-[75%] rounded-2xl px-3.5 py-2 text-sm whitespace-pre-line break-words " +
                        (mine
                          ? "bg-emerald-600 text-white rounded-br-md"
                          : "bg-gray-100 dark:bg-zinc-800 text-gray-900 dark:text-gray-100 rounded-bl-md")
                      }
                    >
                      {shownText(m.body, items)}
                      {quoteLinks(m.body).map((q) => <BookingCard key={q} quoteId={q} />)}
                      {itemLinks(m.body).map((r) => `${r.kind}:${r.id}`).filter((k) => k in items).map((k) => <ChatItemCard key={k} item={items[k]} currentUserId={currentUserId} />)}
                      <div className={"text-[10px] mt-1 " + (mine ? "text-emerald-100" : "text-gray-500 dark:text-gray-400")}>
                        {timeShort(m.created_at)}
                      </div>
                    </div>
                  </div>
                  ); })()}
                  {i === tipAt && (
                    <div role="note" className="mx-auto mt-2 max-w-[90%] rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-100 dark:border-emerald-900 px-3 py-2 text-xs text-emerald-900 dark:text-emerald-200 flex items-start gap-2" data-testid="pay-tip">
                      <ShieldCheck className="w-4 h-4 flex-none mt-0.5" aria-hidden="true" />
                      <span className="flex-1"><b>Tip:</b> pay through GRID. Services are paid only when you approve the work, purchases go through secure checkout, and GRID can help if something goes wrong.</span>
                      <button type="button" aria-label="Hide tip" onClick={() => { setTipHidden(true); try { localStorage.setItem(tipKey, "1"); } catch {} }} className="text-emerald-700 hover:text-emerald-900"><X className="w-3.5 h-3.5" aria-hidden="true" /></button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {error && (
        <div className="px-4 py-2 text-xs text-red-700 bg-red-50 border-t border-red-100">
          {error}
        </div>
      )}

      <div className="border-t border-gray-200 dark:border-zinc-800 px-3 pt-2 flex gap-2 overflow-x-auto" role="toolbar" aria-label="Quick offers" data-testid="offer-chips">
        <button type="button" onClick={startOffer} className={chip} data-testid="offer-chip-book"><Briefcase className="w-3.5 h-3.5" aria-hidden="true" />Book my service</button>
        {OFFERS.map((o) => <button key={o.id} type="button" onClick={() => (menu === o.id ? setMenu(null) : openShare(o.id))} aria-expanded={menu === o.id} className={chip} data-testid={`offer-chip-${o.id}`}><o.Icon className="w-3.5 h-3.5" aria-hidden="true" />{o.label}</button>)}
        {otherId && <button type="button" onClick={() => setCelebrating(true)} className={chip} data-testid="offer-chip-celebrate"><PartyPopper className="w-3.5 h-3.5" aria-hidden="true" />Celebrate</button>}
      </div>
      {noServices && menu === null && <p className="px-4 pt-1 text-xs text-gray-600 dark:text-gray-400" data-testid="no-services">To send a booking offer, <Link href="/services/new" className="font-bold text-emerald-700 hover:underline">list a service</Link> first (2 minutes).</p>}
      <form
        onSubmit={submit}
        className="relative p-3 flex gap-2 items-end"
      >
        <button type="button" onClick={() => setMenu(menu ? null : "menu")} aria-label="Send something from GRID" aria-expanded={!!menu} className="inline-flex items-center justify-center h-10 w-10 flex-none rounded-full border border-gray-300 dark:border-zinc-700 text-emerald-700 dark:text-emerald-400 hover:border-emerald-500" data-testid="plus-menu">
          <Plus className="h-5 w-5" aria-hidden="true" />
        </button>
        {menu && (
          <div className="absolute bottom-[64px] left-3 z-20 w-80 max-w-[calc(100%-1.5rem)] max-h-80 overflow-y-auto rounded-xl border border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 shadow-lg p-2 text-sm" role="menu">
            {menu === "menu" ? (
              <>
                <button type="button" role="menuitem" onClick={() => openShare()} className="w-full flex items-start gap-2 rounded-lg p-2 text-left hover:bg-emerald-50 dark:hover:bg-zinc-800">
                  <ShoppingBag className="w-4 h-4 text-emerald-600 mt-0.5" aria-hidden="true" /><span><b className="block text-gray-900 dark:text-white">Share something you sell</b><span className="text-xs text-gray-500">Beat, licence, service, merch, gear or tickets</span></span>
                </button>
                <button type="button" role="menuitem" onClick={startOffer} className="w-full flex items-start gap-2 rounded-lg p-2 text-left hover:bg-emerald-50 dark:hover:bg-zinc-800">
                  <Briefcase className="w-4 h-4 text-emerald-600 mt-0.5" aria-hidden="true" /><span><b className="block text-gray-900 dark:text-white">Send a booking offer</b><span className="text-xs text-gray-500">Your service at your price; payment held by GRID</span></span>
                </button>
                {noServices && <p className="px-2 pb-2 text-xs text-gray-600 dark:text-gray-400">To send an offer, <Link href="/services/new" className="font-bold text-emerald-700 hover:underline">list a service</Link> first (2 minutes).</p>}
                {theirServices.length > 0 && (
                  <button type="button" role="menuitem" onClick={() => { setMenu(null); setBooking({ mode: "request", services: theirServices }); }} className="w-full flex items-start gap-2 rounded-lg p-2 text-left hover:bg-emerald-50 dark:hover:bg-zinc-800">
                    <Briefcase className="w-4 h-4 text-emerald-600 mt-0.5" aria-hidden="true" /><span><b className="block text-gray-900 dark:text-white">Request a booking from {otherName.split(" ")[0]}</b><span className="text-xs text-gray-500">Ask for a price; you pay only if you accept</span></span>
                  </button>
                )}
                {demo && (
                  <Link href={demo.href} role="menuitem" className="w-full flex items-start gap-2 rounded-lg p-2 text-left hover:bg-emerald-50 dark:hover:bg-zinc-800">
                    <Sparkles className="w-4 h-4 text-emerald-600 mt-0.5" aria-hidden="true" /><span><b className="block text-gray-900 dark:text-white">Send a paid demo · {gbp(demo.pence)}</b><span className="text-xs text-gray-500">{otherName.split(" ")[0]} replies within 7 days, or you&apos;re refunded</span></span>
                  </Link>
                )}
              </>
            ) : mine === null ? (
              <p className="p-2 text-gray-500">Loading your items…</p>
            ) : menu !== "share" ? (
              <OfferList which={menu} mine={mine} otherName={otherName} onSend={offer} />
            ) : (
              <>
                <p className="px-2 pt-1 pb-2 text-xs font-bold uppercase tracking-wide text-gray-500">Share something you sell</p>
                {ITEM_KINDS.flatMap((k) => (mine[k.id] ?? []).map((i) => (
                  <button key={`${k.id}-${i.id}`} type="button" onClick={() => share(i)} className="w-full flex items-center gap-2 rounded-lg p-2 text-left hover:bg-emerald-50 dark:hover:bg-zinc-800">
                    <span className="min-w-0 flex-1"><b className="block truncate text-gray-900 dark:text-white">{i.title}</b><span className="text-xs text-gray-500">{k.label}</span></span>
                    {i.pricePence !== null && <b className="text-xs">{gbp(i.pricePence)}</b>}
                  </button>
                )))}
                {ITEM_KINDS.every((k) => !(mine[k.id] ?? []).length) && (
                  <p className="p-2 text-gray-600 dark:text-gray-400">You&apos;re not selling anything yet. <Link href="/services/new" className="font-bold text-emerald-700 hover:underline">Offer a service</Link> or <Link href="/seller" className="font-bold text-emerald-700 hover:underline">sell beats or merch</Link>.</p>
                )}
              </>
            )}
          </div>
        )}
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // Enter sends; Shift+Enter adds a new line.
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          placeholder="Write a message…"
          aria-label="Write a message"
          rows={Math.min(5, Math.max(1, text.split("\n").length))}
          maxLength={4000}
          disabled={busy}
          className="flex-1 resize-none rounded-2xl bg-[#f4f2ee] dark:bg-zinc-800 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50"
          data-testid="message-input"
        />
        <button
          type="submit"
          disabled={busy || !text.trim()}
          className="inline-flex items-center justify-center h-10 w-10 rounded-full bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40 transition"
          data-testid="message-send"
          aria-label="Send"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
      {booking && <BookingForm mode={booking.mode} services={booking.services} conversationId={conversationId} otherName={otherName} onClose={() => setBooking(null)} onSent={(m) => { setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m])); router.refresh(); }} />}
      {celebrating && otherId && (
        <CelebrateDialog moment={moment} otherId={otherId} otherName={otherName} conversationId={conversationId} onClose={() => setCelebrating(false)}
          onSent={(m) => { setCelebrating(false); setMoment(null); if (m) setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m])); router.refresh(); }} />
      )}
    </div>
  );
}

/** The text of a message, without raw links that are already shown as a card (booking offers, items). */
function shownText(body: string, items: Record<string, ShopItem | null>) {
  let lines = quoteLinks(body).length ? body.split("\n").filter((line) => !/[?&]quote=/.test(line)) : body.split("\n");
  const carded = itemLinks(body).filter((r) => items[`${r.kind}:${r.id}`]).map((r) => r.id);
  if (carded.length) lines = lines.map((line) => line.replace(/https?:\/\/\S+/g, (u) => (carded.some((id) => u.toLowerCase().includes(id)) ? "" : u)).replace(/[:\s]+$/, "")).filter((l, i, all) => l.trim() || (i > 0 && i < all.length - 1));
  return lines.join("\n");
}

const chip = "whitespace-nowrap rounded-full border border-emerald-600 text-emerald-700 dark:text-emerald-400 text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1 hover:bg-emerald-50 dark:hover:bg-emerald-900/20";

/** The items behind a one-tap offer button ("Sell a beat", "Merch"…), each sent with one tap. */
function OfferList({ which, mine, otherName, onSend }: { which: OfferId; mine: Record<string, ShopItem[]>; otherName: string; onSend: (i: ShopItem) => void }) {
  const o = OFFERS.find((x) => x.id === which)!;
  const list = o.kinds.flatMap((k) => mine[k] ?? []);
  const newHref = ITEM_KINDS.find((k) => k.id === o.kinds[0])?.newHref ?? "/seller";
  return (
    <div data-testid="offer-list">
      <p className="px-2 pt-1 pb-2 text-xs font-bold uppercase tracking-wide text-gray-500">{o.title} · to {otherName.split(" ")[0]}</p>
      {list.length === 0 ? (
        <p className="p-2 text-gray-600 dark:text-gray-400">Nothing to send yet. <Link href={newHref} className="font-bold text-emerald-700 hover:underline">{o.id === "tickets" ? "Create an event" : o.id === "licence" ? "List a track for licensing" : "Start selling"}</Link> and it shows up here.</p>
      ) : list.map((i) => (
        <div key={`${i.kind}-${i.id}`} className="flex items-center gap-2 rounded-lg p-2 hover:bg-emerald-50 dark:hover:bg-zinc-800" data-testid="offer-item">
          {i.cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={i.cover} alt="" className="h-9 w-9 rounded-lg object-cover flex-none" />
          ) : <span className="h-9 w-9 rounded-lg bg-gradient-to-br from-emerald-400 to-emerald-800 grid place-items-center flex-none"><o.Icon className="w-4 h-4 text-white" aria-hidden="true" /></span>}
          <span className="min-w-0 flex-1"><b className="block truncate text-gray-900 dark:text-white">{i.title}</b><span className="text-xs text-gray-500">{i.label}</span></span>
          {i.pricePence !== null && <b className="text-xs">{i.priceFrom ? "from " : ""}{gbp(i.pricePence)}</b>}
          <button type="button" onClick={() => onSend(i)} className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold px-2.5 py-1" data-testid="offer-send">Send</button>
        </div>
      ))}
      {list.length > 0 && <p className="px-2 pt-2 text-[11px] text-gray-500">{otherName.split(" ")[0]} can pay in one tap from the chat.</p>}
    </div>
  );
}

