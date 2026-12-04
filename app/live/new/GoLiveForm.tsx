"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, CircleCheck, Radio } from "lucide-react";
import { HOST_SHARE, LIVE_CATEGORIES, formatGbp, parseStreamLink, type LiveCategory } from "@/lib/live/catalog";
import { SESSION_FORMATS, type SessionFormat } from "@/lib/live/sessions";
import { DEFAULT_REPLAY_DAYS, HOST_SHARES, gbp, poundsToPence } from "@/lib/live/session-money";

type Listing = { kind: "marketplace" | "licence"; id: string; title: string; sub: string; pence: number };
type LinkRow = { title: string; url: string; price: string };

const input =
  "w-full px-4 py-3 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500";
const label = "block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1.5";
const card = "bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 p-5 sm:p-6";

// The same form sets up a GRID LIVE or, with `session`, a GRID Session (format, Q&A, feed post).
export default function GoLiveForm({ listings, sessionMode: session }: { listings: Listing[]; sessionMode?: { format: SessionFormat; canSellTickets?: boolean } }) {
  const router = useRouter();
  const [format, setFormat] = useState<SessionFormat>(session?.format ?? "masterclass");
  const [qa, setQa] = useState(true);
  const [toFeed, setToFeed] = useState(true);
  const [postText, setPostText] = useState("");
  const what = session ? "session" : "live";
  // Part 2: paid extras (all optional, off by default).
  const [ticketOn, setTicketOn] = useState(false);
  const [ticket, setTicket] = useState("12");
  const [backstageFree, setBackstageFree] = useState(true);
  const [replay, setReplay] = useState(true);
  const [priorityOn, setPriorityOn] = useState(false);
  const [priorityPrice, setPriorityPrice] = useState("3");
  const [slotsOn, setSlotsOn] = useState(false);
  const [slotPrice, setSlotPrice] = useState("8");
  const [slotCount, setSlotCount] = useState("10");
  const keep = (kind: keyof typeof HOST_SHARES, pounds: string) => {
    const p = poundsToPence(pounds);
    return p && !Number.isNaN(p) ? gbp(Math.floor(p * HOST_SHARES[kind])) : null;
  };
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<LiveCategory>("performance");
  const [link, setLink] = useState("");
  const [when, setWhen] = useState<"now" | "later">("now");
  const [scheduledFor, setScheduledFor] = useState("");
  const [goal, setGoal] = useState("");
  const [goalLabel, setGoalLabel] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set(listings.slice(0, 3).map((l) => l.id)));
  const [links, setLinks] = useState<LinkRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const source = link ? parseStreamLink(link) : null;
  const goalCoins = Math.round(Number(goal) || 0);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (title.trim().length < 3) return setError(`Give your ${what} a title.`);
    if (!source) return setError("Paste your YouTube Live or Twitch channel link.");
    if (when === "later" && !scheduledFor) return setError("Pick when you'll go live.");
    if (goal && goalCoins < 100) return setError("Goals start at 100 coins.");
    setBusy(true);
    try {
      const res = await fetch("/api/live", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          category,
          link,
          goLiveNow: when === "now",
          scheduledFor: when === "later" ? new Date(scheduledFor).toISOString() : null,
          goalCoins: goal ? goalCoins : null,
          goalLabel,
          ...(session ? { format, qaEnabled: qa, postToFeed: toFeed, postText } : {}),
          ...(session && ticketOn ? { ticketPounds: ticket, backstageFree, replay, replayDays: replay ? DEFAULT_REPLAY_DAYS : null } : {}),
          ...(session && priorityOn ? { priorityPounds: priorityPrice } : {}),
          ...(session && slotsOn ? { slotPounds: slotPrice, slotCount } : {}),
          products: [
            ...listings.filter((l) => picked.has(l.id)).map((l) => ({ kind: l.kind, refId: l.id })),
            ...links.filter((l) => l.title.trim() && l.url.trim()).map((l) => ({ kind: "link", title: l.title, url: l.url, pricePence: l.price ? Math.round(parseFloat(l.price) * 100) : null })),
          ],
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || `Couldn't set up your ${what}.`);
      router.push(`/live/${d.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Couldn't set up your ${what}.`);
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-zinc-950 py-8 sm:py-12 px-4">
      <form onSubmit={submit} className="max-w-2xl mx-auto space-y-6">
        <div>
          <Link href={session ? "/sessions" : "/live"} className="text-xs font-semibold text-gray-500 hover:text-emerald-600 mb-4 inline-block">← {session ? "GRID Sessions" : "GRID LIVE"}</Link>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white flex items-center gap-3"><span className="w-10 h-10 rounded-xl bg-emerald-600 text-white grid place-items-center" aria-hidden="true"><Radio className="w-5 h-5" /></span> {session ? "Host a session" : "Go live"}</h1>
          <p className="text-gray-600 dark:text-gray-400 mt-1">{session ? `Stream on YouTube Live or Twitch; GRID adds Q&A, reminders, tips and a Hire button around it. You keep ${Math.round(HOST_SHARE * 100)}% of every tip.` : `Stream on YouTube Live or Twitch; GRID adds chat, gifts, a goal and your shop around it. You keep ${Math.round(HOST_SHARE * 100)}% of every gift.`}</p>
        </div>

        <section className={card + " space-y-4"}>
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">1. Your {what}</h2>
          <div>
            <label htmlFor="title" className={label}>Title *</label>
            <input id="title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder={session ? "e.g. Vocal mixing masterclass: clean, loud and radio-ready" : "e.g. Friday night tech house set from the studio"} className={input} />
          </div>
          {session ? (
          <fieldset>
            <legend className={label}>Format *</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {SESSION_FORMATS.map((f) => (
                <label key={f.id} className={`cursor-pointer p-3 rounded-xl border-2 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-emerald-500 ${format === f.id ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-900/20" : "border-gray-200 dark:border-zinc-700"}`}>
                  <input type="radio" name="format" className="sr-only" checked={format === f.id} onChange={() => setFormat(f.id)} />
                  <span className="block text-sm font-bold text-gray-900 dark:text-white">{f.label}</span>
                  <span className="block text-xs text-gray-500">{f.blurb}</span>
                </label>
              ))}
            </div>
          </fieldset>
          ) : (
          <fieldset>
            <legend className={label}>Type *</legend>
            <div className="flex flex-wrap gap-2">
              {LIVE_CATEGORIES.map((c) => (
                <label key={c.id} className={`cursor-pointer px-3.5 py-2 rounded-full text-sm font-semibold border has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-emerald-500 ${category === c.id ? "bg-emerald-600 border-emerald-600 text-white" : "border-gray-300 dark:border-zinc-700 text-gray-700 dark:text-gray-300"}`}>
                  <input type="radio" name="category" className="sr-only" checked={category === c.id} onChange={() => setCategory(c.id)} />
                  {c.label}
                </label>
              ))}
            </div>
          </fieldset>
          )}
          <div>
            <label htmlFor="desc" className={label}>Description</label>
            <textarea id="desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} rows={3} placeholder={session ? "What will people learn? Who is it for?" : "What will fans hear? Any new tracks?"} className={input} />
          </div>
          {session && (
            <div className="space-y-3">
              <label className="flex items-start gap-3 cursor-pointer">
                <input type="checkbox" checked={qa} onChange={(e) => setQa(e.target.checked)} className="mt-0.5 w-5 h-5 accent-emerald-600" />
                <span><span className="block text-sm font-semibold text-gray-900 dark:text-white">Questions (Q&amp;A)</span><span className="block text-xs text-gray-500">Viewers ask and vote questions up; you mark them answered.</span></span>
              </label>
              <label className="flex items-start gap-3 cursor-pointer">
                <input type="checkbox" checked={toFeed} onChange={(e) => setToFeed(e.target.checked)} className="mt-0.5 w-5 h-5 accent-emerald-600" />
                <span><span className="block text-sm font-semibold text-gray-900 dark:text-white">Post it to my feed</span><span className="block text-xs text-gray-500">A post with a Remind me button. Everyone who taps it is told when you start.</span></span>
              </label>
              {toFeed && (
                <div>
                  <label htmlFor="post-text" className={label}>Your post (optional)</label>
                  <textarea id="post-text" value={postText} onChange={(e) => setPostText(e.target.value)} maxLength={2000} rows={2} placeholder="e.g. Live tomorrow: how I mix vocals for radio. Bring your questions 🎚️" className={input} />
                </div>
              )}
            </div>
          )}
        </section>

        <section className={card + " space-y-4"}>
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">2. Where you&apos;re streaming</h2>
          <div>
            <label htmlFor="link" className={label}>YouTube Live or Twitch link *</label>
            <input id="link" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://www.youtube.com/live/… or https://www.twitch.tv/yourname" className={input} />
            <p className={`text-xs mt-1 flex items-center gap-1 ${link && !source ? "text-red-600" : source ? "text-emerald-700 dark:text-emerald-400 font-semibold" : "text-gray-500"}`}>
              {source && <CircleCheck className="w-3.5 h-3.5" aria-hidden="true" />}
              {source ? `${source.provider === "youtube" ? "YouTube" : "Twitch"} stream found` : link ? "That doesn't look like a YouTube or Twitch link yet." : "Start your stream in the YouTube or Twitch app (or OBS), then paste its link here."}
            </p>
          </div>
          <fieldset className="flex flex-wrap gap-3">
            <legend className="sr-only">When</legend>
            {(["now", "later"] as const).map((w) => (
              <label key={w} className={`cursor-pointer px-4 py-2 rounded-xl border-2 text-sm font-semibold inline-flex items-center gap-2 ${when === w ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-800 dark:text-emerald-300" : "border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300"}`}>
                <input type="radio" name="when" className="sr-only" checked={when === w} onChange={() => setWhen(w)} />
                {w === "now" ? <Radio className="w-4 h-4" aria-hidden="true" /> : <CalendarClock className="w-4 h-4" aria-hidden="true" />}
                {w === "now" ? "Go live now" : "Schedule for later"}
              </label>
            ))}
          </fieldset>
          {when === "later" && (
            <div>
              <label htmlFor="sched" className={label}>Start time *</label>
              <input id="sched" type="datetime-local" value={scheduledFor} onChange={(e) => setScheduledFor(e.target.value)} className={input} />
              <p className="text-xs text-gray-500 mt-1">{session ? "People can tap Remind me and ask questions before you start. They and your followers are notified when you press Start." : "Fans can open the page and chat before you start. Your followers are notified when you press Start."}</p>
            </div>
          )}
        </section>

        {session && (
          <section className={card + " space-y-4"}>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">Make money (optional)</h2>
            <p className="text-sm text-gray-600 dark:text-gray-400 -mt-2">Every paid extra is off unless you switch it on. Payments by Stripe; your share goes to your GRID balance.</p>

            <div className="rounded-xl border border-gray-200 dark:border-zinc-700 p-4 space-y-3">
              <label className="flex items-start gap-3 cursor-pointer">
                <input type="checkbox" checked={ticketOn} disabled={!session.canSellTickets} onChange={(e) => setTicketOn(e.target.checked)} className="mt-0.5 w-5 h-5 accent-emerald-600" />
                <span><span className="block text-sm font-semibold text-gray-900 dark:text-white">Paid ticket</span><span className="block text-xs text-gray-500">{session.canSellTickets ? "Only people with a ticket can watch. You keep 90%." : <>Paid tickets are for GRID Pro and Premium members. <Link href="/pro" className="underline">See plans</Link></>}</span></span>
              </label>
              {ticketOn && (
                <div className="pl-8 space-y-3">
                  <div className="flex items-center gap-2">
                    <label htmlFor="ticket-price" className="text-sm font-semibold text-gray-700 dark:text-gray-300">Price £</label>
                    <input id="ticket-price" inputMode="decimal" value={ticket} onChange={(e) => setTicket(e.target.value.replace(/[^0-9.]/g, ""))} className="w-24 px-3 py-2 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950" />
                    {keep("ticket", ticket) && <span className="text-xs text-gray-500">You keep {keep("ticket", ticket)} per ticket</span>}
                  </div>
                  <label className="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200"><input type="checkbox" checked={backstageFree} onChange={(e) => setBackstageFree(e.target.checked)} className="w-4 h-4 accent-emerald-600" />Free for my Backstage members</label>
                  <label className="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200"><input type="checkbox" checked={replay} onChange={(e) => setReplay(e.target.checked)} className="w-4 h-4 accent-emerald-600" />Replay for ticket holders ({DEFAULT_REPLAY_DAYS} days)</label>
                  <p className="text-xs rounded-lg bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-100 dark:border-emerald-900 text-emerald-900 dark:text-emerald-200 p-2">Stream on YouTube as <b>Unlisted</b> and paste that link above: GRID only shows it to people with a ticket. Twitch can&apos;t be used for paid sessions (channels are public).</p>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-gray-200 dark:border-zinc-700 p-4 space-y-3">
              <label className="flex items-start gap-3 cursor-pointer">
                <input type="checkbox" checked={priorityOn} onChange={(e) => setPriorityOn(e.target.checked)} className="mt-0.5 w-5 h-5 accent-emerald-600" />
                <span><span className="block text-sm font-semibold text-gray-900 dark:text-white">Priority questions</span><span className="block text-xs text-gray-500">Viewers pay to go to the top of the Q&amp;A. You keep 70% when you answer; unanswered ones are refunded.</span></span>
              </label>
              {priorityOn && (
                <div className="pl-8 flex items-center gap-2">
                  <label htmlFor="priority-price" className="text-sm font-semibold text-gray-700 dark:text-gray-300">Price £</label>
                  <input id="priority-price" inputMode="decimal" value={priorityPrice} onChange={(e) => setPriorityPrice(e.target.value.replace(/[^0-9.]/g, ""))} className="w-24 px-3 py-2 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950" />
                  {keep("priority", priorityPrice) && <span className="text-xs text-gray-500">You keep {keep("priority", priorityPrice)} each</span>}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-gray-200 dark:border-zinc-700 p-4 space-y-3">
              <label className="flex items-start gap-3 cursor-pointer">
                <input type="checkbox" checked={slotsOn} onChange={(e) => setSlotsOn(e.target.checked)} className="mt-0.5 w-5 h-5 accent-emerald-600" />
                <span><span className="block text-sm font-semibold text-gray-900 dark:text-white">A&amp;R feedback slots</span><span className="block text-xs text-gray-500">Artists pay to have their track played and get your feedback live. You keep 85% of each one you play; skipped or unplayed slots are refunded.</span></span>
              </label>
              {slotsOn && (
                <div className="pl-8 flex flex-wrap items-center gap-2">
                  <label htmlFor="slot-count" className="text-sm font-semibold text-gray-700 dark:text-gray-300">Slots</label>
                  <input id="slot-count" inputMode="numeric" value={slotCount} onChange={(e) => setSlotCount(e.target.value.replace(/\D/g, ""))} className="w-20 px-3 py-2 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950" />
                  <label htmlFor="slot-price" className="text-sm font-semibold text-gray-700 dark:text-gray-300">Price £</label>
                  <input id="slot-price" inputMode="decimal" value={slotPrice} onChange={(e) => setSlotPrice(e.target.value.replace(/[^0-9.]/g, ""))} className="w-24 px-3 py-2 rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950" />
                  {keep("slot", slotPrice) && <span className="text-xs text-gray-500">You keep {keep("slot", slotPrice)} per track played</span>}
                </div>
              )}
            </div>
          </section>
        )}

        <section className={card + " space-y-4"}>
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">3. Goal (optional)</h2>
          <p className="text-sm text-gray-600 dark:text-gray-400 -mt-2">A visible goal gets fans gifting together. 1 coin = 1p of gift value.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="goal" className={label}>Goal (coins)</label>
              <input id="goal" inputMode="numeric" value={goal} onChange={(e) => setGoal(e.target.value.replace(/\D/g, ""))} placeholder="e.g. 5000" className={input} />
              {goalCoins >= 100 && <p className="text-xs text-gray-500 mt-1">You&apos;d earn {formatGbp(Math.floor(goalCoins * HOST_SHARE))} when it&apos;s reached.</p>}
            </div>
            <div>
              <label htmlFor="goal-label" className={label}>What it&apos;s for</label>
              <input id="goal-label" value={goalLabel} onChange={(e) => setGoalLabel(e.target.value)} maxLength={80} placeholder="e.g. New studio monitors" className={input} />
            </div>
          </div>
        </section>

        <section className={card + " space-y-4"}>
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">4. Shop this {what}</h2>
          <p className="text-sm text-gray-600 dark:text-gray-400 -mt-2">Pin products fans can buy without leaving. The first one is pinned at the start; you can change it during the live.</p>
          {listings.length > 0 ? (
            <ul className="space-y-2">
              {listings.map((l) => (
                <li key={l.id}>
                  <label className="flex items-center gap-3 p-3 rounded-xl border border-gray-200 dark:border-zinc-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={picked.has(l.id)}
                      onChange={(e) => setPicked((s) => { const n = new Set(s); if (e.target.checked) n.add(l.id); else n.delete(l.id); return n; })}
                      className="w-5 h-5 accent-emerald-600"
                    />
                    <span className="flex-1 min-w-0">
                      <span className="block font-semibold text-sm text-gray-900 dark:text-white truncate">{l.title}</span>
                      <span className="text-xs text-gray-500 capitalize">{l.sub} · {l.kind === "licence" ? "from " : ""}{Number.isFinite(l.pence) ? formatGbp(l.pence) : ""}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-gray-500">You have no Marketplace or Licensing listings yet. <Link href="/marketplace" className="underline">Sell beats or merch</Link> or <Link href="/licensing?tab=sell" className="underline">list a track for licensing</Link>, or add a link below.</p>
          )}
          {links.map((l, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_110px_auto] items-start">
              <input aria-label="Link title" value={l.title} onChange={(e) => setLinks((x) => x.map((y, j) => (j === i ? { ...y, title: e.target.value } : y)))} placeholder="e.g. Tickets: London, 12 Dec" maxLength={120} className={input} />
              <input aria-label="Link address" value={l.url} onChange={(e) => setLinks((x) => x.map((y, j) => (j === i ? { ...y, url: e.target.value } : y)))} placeholder="https://…" className={input} />
              <input aria-label="Price in pounds (optional)" value={l.price} inputMode="decimal" onChange={(e) => setLinks((x) => x.map((y, j) => (j === i ? { ...y, price: e.target.value.replace(/[^0-9.]/g, "") } : y)))} placeholder="£ (opt.)" className={input} />
              <button type="button" onClick={() => setLinks((x) => x.filter((_, j) => j !== i))} className="px-3 py-3 text-sm font-semibold text-red-700 dark:text-red-400">Remove</button>
            </div>
          ))}
          {links.length < 6 && (
            <button type="button" onClick={() => setLinks((x) => [...x, { title: "", url: "", price: "" }])} className="text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
              + Add a link (tickets, merch store, pre-save…)
            </button>
          )}
        </section>

        {error && <p role="alert" className="rounded-lg bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 p-3 text-sm">{error}</p>}

        <button type="submit" disabled={busy} className="w-full py-4 rounded-full font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2">
          {!busy && (when === "now" ? <Radio className="w-5 h-5" aria-hidden="true" /> : <CalendarClock className="w-5 h-5" aria-hidden="true" />)}
          {busy ? "Setting up…" : when === "now" ? (session ? "Start session now" : "Go live now") : session ? "Schedule session" : "Schedule live"}
        </button>
      </form>
    </div>
  );
}
