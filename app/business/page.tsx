"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Briefcase, Building2, CreditCard, Megaphone, ShieldCheck, ShoppingBag, Store, Ticket, Users, type LucideIcon } from "lucide-react";
import { UsersIcon, CalendarSVG, BookmarkIcon } from "@/components/MusicIcons";
import { BIZ_EXPLORE } from "@/lib/nav/business";

type Org = { id: string; name: string; slug: string; kind: string; city: string | null; role: string; isAdmin: boolean; waiting: number };
type Artist = { id: string; username: string; name: string; avatar: string | null; roles: string[]; genre: string | null; city: string | null };
type Hub = { signedIn: boolean; orgs: Org[]; stats: Record<string, string | null> | null; artists: Artist[] };

const GENRES = ["House", "Techno", "Afro house", "Garage", "Drum & bass", "Hip hop", "R&B", "Pop", "Indie", "Rock", "Jazz", "Soul"];
const CITIES = ["London", "Manchester", "Birmingham", "Bristol", "Leeds", "Liverpool", "Glasgow", "Brighton"];
const COLORS = ["bg-pink-500", "bg-indigo-500", "bg-amber-500", "bg-emerald-500", "bg-sky-500", "bg-rose-500"];
const ROLE = { artist: "Artist", dj: "DJ", vocalist: "Vocalist", musician: "Session musician", band: "Band" } as Record<string, string>;
const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const select = "bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 text-sm rounded-lg px-3 py-2 focus:outline-none focus:border-emerald-500";
const field = "w-full bg-gray-50 dark:bg-zinc-800 border border-gray-300 dark:border-zinc-700 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-emerald-500";

const TILES: { id: string; label: string; hint: string; href: string; Icon: LucideIcon }[] = [
  { id: "sell", label: "Sell", hint: "Gear, merch, tickets", href: "/seller", Icon: Store },
  { id: "services", label: "Services", hint: "Hire or sell services", href: "/services/dashboard", Icon: ShoppingBag },
  { id: "hire", label: "Hire", hint: "Gigs and jobs you posted", href: "/jobs", Icon: Briefcase },
  { id: "ads", label: "Advertise", hint: "Boosts and campaigns", href: "/advertise", Icon: Megaphone },
  { id: "groups", label: "Groups", hint: "Your communities", href: "/groups", Icon: Users },
  { id: "billing", label: "Billing", hint: "Plan and invoices", href: "/settings/subscriptions", Icon: CreditCard },
];

function Avatar({ a, i, size = "w-14 h-14 text-xl" }: { a: Artist; i: number; size?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  if (a.avatar) return <img src={a.avatar} alt="" className={`${size} rounded-full object-cover flex-shrink-0`} />;
  return <div className={`${size} rounded-full ${COLORS[i % COLORS.length]} text-white grid place-items-center font-bold flex-shrink-0`} aria-hidden="true">{(a.name || "?")[0].toUpperCase()}</div>;
}

export default function BusinessDashboard() {
  const router = useRouter();
  const [hub, setHub] = useState<Hub | null>(null);
  const [genre, setGenre] = useState("");
  const [city, setCity] = useState("");
  const [orgId, setOrgId] = useState<string | null>(null);
  const [selected, setSelected] = useState<{ a: Artist; i: number } | null>(null);
  const [date, setDate] = useState("");
  const [fee, setFee] = useState("");
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    let alive = true;
    const q = new URLSearchParams({ ...(genre && { genre }), ...(city && { city }) });
    fetch(`/api/business/hub?${q}`, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((d: Hub | null) => alive && setHub(d ?? { signedIn: false, orgs: [], stats: null, artists: [] }));
    return () => { alive = false; };
  }, [genre, city]);

  const org = hub?.orgs.find((o) => o.id === orgId) ?? hub?.orgs[0] ?? null;
  const artists = hub?.artists ?? [];

  function openBooking(a: Artist, i: number) {
    setSelected({ a, i }); setDate(""); setFee(""); setNote(""); setSent(null); setErr("");
  }

  async function sendEnquiry() {
    if (!selected) return;
    if (!hub?.signedIn) { router.push(`/login?redirect=${encodeURIComponent("/business")}`); return; }
    setSending(true); setErr("");
    const start = await fetch("/api/messages/start", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ otherUserId: selected.a.id }) }).catch(() => null);
    const s = start ? await start.json().catch(() => ({})) : {};
    if (!start?.ok || !s.conversationId) { setSending(false); return setErr(s.error || "Couldn't start the conversation. Try again."); }
    const when = date ? new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric" }) : "";
    const body = [`📅 Booking enquiry${org ? ` from ${org.name}` : ""}`, when && `Date: ${when}`, fee && `Fee offered: £${Number(fee).toLocaleString("en-GB")}`, note.trim() && `\n${note.trim()}`].filter(Boolean).join("\n");
    const send = await fetch("/api/messages/send", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conversationId: s.conversationId, body }) }).catch(() => null);
    setSending(false);
    if (!send?.ok) { const d = send ? await send.json().catch(() => ({})) : {}; return setErr(d.error || "Couldn't send the message. Try again."); }
    setSent(s.conversationId);
  }

  const first = selected?.a.name.split(" ")[0] ?? "";
  const feeOk = !fee || (Number(fee) > 0 && Number(fee) <= 1_000_000);

  return (
    <div className="bg-[#f4f2ee] dark:bg-black min-h-screen">
      <div className="mx-auto max-w-[1280px] px-4 py-6 grid grid-cols-12 gap-6">

        <aside className="col-span-12 lg:col-span-3 space-y-3">
          <div className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm overflow-hidden">
            <div className="h-20 bg-gradient-to-r from-gray-800 to-gray-900 dark:from-zinc-800 dark:to-black" />
            <div className="p-5 -mt-10 text-center relative">
              <div className="w-20 h-20 mx-auto rounded-full bg-gray-900 dark:bg-black border-2 border-emerald-500 text-emerald-500 grid place-items-center ring-4 ring-white dark:ring-zinc-900 mb-3">
                <Building2 className="w-8 h-8" aria-hidden="true" />
              </div>
              {!hub ? <p className="text-sm text-gray-500">Loading…</p> : org ? (
                <>
                  <p className="font-bold text-gray-900 dark:text-white text-lg">{org.name}</p>
                  <p className="text-sm font-medium text-gray-700 dark:text-gray-300">{org.kind}</p>
                  {org.city && <p className="text-xs text-gray-500 mt-1">{org.city}</p>}
                  {hub.orgs.length > 1 && (
                    <select aria-label="Switch organisation" value={org.id} onChange={(e) => setOrgId(e.target.value)} className={`${select} mt-3 w-full text-xs`}>
                      {hub.orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                    </select>
                  )}
                  <div className="mt-4 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-100 dark:border-emerald-800 rounded-lg p-3 text-left">
                    <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" /> {org.isAdmin ? "You're an admin" : `You're a ${org.role}`}</p>
                    <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5">
                      {org.isAdmin ? (org.waiting ? `${org.waiting} request${org.waiting === 1 ? "" : "s"} need${org.waiting === 1 ? "s" : ""} your approval` : "Team, approvals, billing and spending rules") : "Ask to spend, see your team and requests"}
                    </p>
                    <Link href={`/business/admin?org=${org.slug}`} className="mt-2 inline-block text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-full">Open Admin Center</Link>
                  </div>
                </>
              ) : (
                <>
                  <p className="font-bold text-gray-900 dark:text-white text-lg">Your business on GRID</p>
                  <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">Label, venue, promoter, management or studio. Bring your team, set who can spend what, and run it all here.</p>
                  <Link href={hub.signedIn ? "/workspace" : "/login?redirect=/workspace"} className="mt-3 inline-block text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-full">{hub.signedIn ? "Create a business page" : "Log in to start"}</Link>
                  <p className="text-xs text-gray-500 mt-2">Free</p>
                </>
              )}
            </div>
            <div className="border-t border-gray-100 dark:border-zinc-800 p-4">
              <ul className="space-y-1 text-sm font-semibold text-gray-700 dark:text-gray-300">
                <li><Link href="/business#talent" className="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-50 dark:hover:bg-zinc-800 transition-colors group"><UsersIcon className="w-5 h-5 text-emerald-600" /> <span className="group-hover:text-emerald-700">Artist Roster</span></Link></li>
                <li><Link href="/calendar" className="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-50 dark:hover:bg-zinc-800 transition-colors group"><CalendarSVG className="w-5 h-5 text-emerald-600" /> <span className="group-hover:text-emerald-700">Venue Calendar</span></Link></li>
                <li><Link href="/saved" className="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-50 dark:hover:bg-zinc-800 transition-colors group"><BookmarkIcon className="w-5 h-5 text-emerald-600" /> <span className="group-hover:text-emerald-700">Saved Artists</span></Link></li>
              </ul>
            </div>
          </div>
          <div className={`${card} p-4`}>
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Explore more for business</p>
            <ul>{BIZ_EXPLORE.filter((l) => l.id !== "admin").map((l) => (
              <li key={l.id}><Link href={l.href} className="block py-1.5 text-sm font-semibold text-gray-700 dark:text-gray-300 hover:text-emerald-700">{l.label}</Link></li>
            ))}</ul>
          </div>
        </aside>

        <main className="col-span-12 lg:col-span-6 space-y-4">
          <section className={`${card} p-5`} aria-labelledby="apps-h">
            <h1 id="apps-h" className="font-bold text-gray-900 dark:text-white text-2xl">GRID Business</h1>
            <p className="text-sm text-gray-500 mt-1">Book talent, sell, hire and promote, and run it all with your team.</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-4">
              {TILES.map(({ id, label, hint, href, Icon }) => (
                <Link key={id} href={href} className="rounded-lg border border-gray-200 dark:border-zinc-700 p-3 hover:border-emerald-500 transition-colors">
                  <span className="flex items-center gap-2 text-sm font-bold text-gray-900 dark:text-white"><Icon className="w-4 h-4 text-emerald-600" aria-hidden="true" />{label}</span>
                  <span className="block text-xs text-gray-500 mt-0.5">{hint}</span>
                  {hub?.stats?.[id] && <span className="block text-xs font-bold text-emerald-700 dark:text-emerald-400 mt-2">{hub.stats[id]}</span>}
                </Link>
              ))}
            </div>
          </section>

          <section id="talent" className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 p-6 shadow-sm scroll-mt-20" aria-labelledby="td-h">
            <h2 id="td-h" className="font-bold text-gray-900 dark:text-white text-2xl">Talent Discovery</h2>
            <p className="text-sm text-gray-500 mt-1">Find and book artists, DJs and bands who are on GRID.</p>
            <div className="flex flex-wrap gap-3 mt-5">
              <select aria-label="Genre" value={genre} onChange={(e) => setGenre(e.target.value)} className={select}><option value="">All Genres</option>{GENRES.map((g) => <option key={g}>{g}</option>)}</select>
              <select aria-label="Location" value={city} onChange={(e) => setCity(e.target.value)} className={select}><option value="">Any Location</option>{CITIES.map((c) => <option key={c}>{c}</option>)}</select>
            </div>
          </section>

          <div className="bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm overflow-hidden">
            <div className="p-5 border-b border-gray-100 dark:border-zinc-800 flex justify-between items-center">
              <h2 className="font-bold text-gray-900 dark:text-white text-lg">Recommended Artists</h2>
              {hub && <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20 px-2 py-1 rounded-full">{artists.length} {artists.length === 1 ? "match" : "matches"} found</span>}
            </div>
            {!hub ? <p className="p-5 text-sm text-gray-500">Loading artists…</p> : artists.length === 0 ? (
              <p className="p-5 text-sm text-gray-500">No artists match yet. Try another genre or city, or <Link href="/jobs?post=1" className="font-semibold text-emerald-700 hover:underline">post the gig for free</Link> and let artists come to you.</p>
            ) : (
              <ul className="divide-y divide-gray-100 dark:divide-zinc-800">
                {artists.map((a, i) => (
                  <li key={a.id} className="p-5 hover:bg-gray-50 dark:hover:bg-zinc-800/50 transition-colors flex flex-col md:flex-row justify-between md:items-center gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                      <Avatar a={a} i={i} />
                      <div className="min-w-0">
                        <h3 className="font-bold text-gray-900 dark:text-white text-base truncate"><Link href={`/u/${a.username}`} className="hover:underline">{a.name}</Link></h3>
                        <p className="text-sm text-gray-600 dark:text-gray-400">{[a.roles.map((r) => ROLE[r] ?? r).join(" · "), a.genre].filter(Boolean).join(" · ")}</p>
                        {a.city && <p className="text-xs text-gray-500 mt-0.5">{a.city}</p>}
                      </div>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <Link href={`/epk/${a.username}`} className="border border-emerald-600 text-emerald-700 dark:text-emerald-400 text-sm font-semibold px-4 py-2 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-900/20 transition-colors">View EPK</Link>
                      <button onClick={() => openBooking(a, i)} className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors">Book Now</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </main>

        <aside className="col-span-12 lg:col-span-3 space-y-3">
          <div className={`${card} p-4`}>
            <p className="font-bold text-sm text-gray-900 dark:text-white">Post a gig or job for free</p>
            <p className="text-xs text-gray-500 mt-0.5">Resident DJ, support act, sound engineer, door staff…</p>
            <Link href="/jobs?post=1" className="mt-3 inline-block text-xs font-bold border border-emerald-600 text-emerald-700 dark:text-emerald-400 px-3 py-1.5 rounded-full hover:bg-emerald-50 dark:hover:bg-emerald-900/20">Post for free</Link>
          </div>
          <div className={`${card} p-4`}>
            <p className="font-bold text-sm text-gray-900 dark:text-white">Fill your next event</p>
            <p className="text-xs text-gray-500 mt-0.5">Put your event, release or venue in front of fans who like that music.</p>
            <Link href="/advertise" className="mt-3 inline-block text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-full">Advertise</Link>
          </div>
          <div className={`${card} p-4`}>
            <p className="font-bold text-sm text-gray-900 dark:text-white flex items-center gap-1.5"><Ticket className="w-4 h-4 text-emerald-600" aria-hidden="true" />Sell tickets with GRID</p>
            <p className="text-xs text-gray-500 mt-0.5">£0 GRID commission on your tickets.</p>
            <Link href="/for-promoters" className="mt-3 inline-block text-xs font-bold border border-emerald-600 text-emerald-700 dark:text-emerald-400 px-3 py-1.5 rounded-full hover:bg-emerald-50 dark:hover:bg-emerald-900/20">See how</Link>
          </div>
          <div className={`${card} p-4`}>
            <p className="font-bold text-sm text-amber-600">Get started with Premium</p>
            <p className="text-xs text-gray-500 mt-0.5">Teams of up to 50, lower selling fees and unlimited new chats.</p>
            <Link href="/pro" className="mt-3 inline-block text-xs font-bold text-amber-700 hover:underline">See plans</Link>
          </div>
        </aside>
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="book-h">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            {sent ? (
              <div className="p-8 text-center">
                <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4">
                  <svg className="w-8 h-8" fill="none" stroke="currentColor" strokeWidth={3} viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                </div>
                <h2 id="book-h" className="text-xl font-bold text-gray-900 dark:text-white mb-2">Enquiry sent</h2>
                <p className="text-sm text-gray-500">{first} has your booking enquiry in Messages. Nothing has been paid.</p>
                <div className="mt-5 flex justify-center gap-2">
                  <Link href={`/messages/${sent}`} className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-2 rounded-lg">Open the chat</Link>
                  <button onClick={() => setSelected(null)} className="border border-gray-300 dark:border-zinc-700 text-sm font-semibold px-4 py-2 rounded-lg">Close</button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between p-4 border-b border-gray-100 dark:border-zinc-800 bg-gray-50 dark:bg-zinc-800/50">
                  <h2 id="book-h" className="font-bold text-gray-900 dark:text-white text-lg">Book {selected.a.name}</h2>
                  <button onClick={() => setSelected(null)} aria-label="Close" className="text-gray-500 hover:text-gray-900 dark:hover:text-white text-xl">&times;</button>
                </div>
                <div className="p-6">
                  <div className="flex items-center gap-3 mb-6 pb-6 border-b border-gray-100 dark:border-zinc-800">
                    <Avatar a={selected.a} i={selected.i} size="w-12 h-12 text-lg" />
                    <div>
                      <p className="font-bold text-gray-900 dark:text-white text-sm">{selected.a.name}</p>
                      <p className="text-xs text-gray-500">{[selected.a.roles.map((r) => ROLE[r] ?? r).join(" · "), selected.a.city].filter(Boolean).join(" · ")}</p>
                    </div>
                  </div>
                  <div className="space-y-4 mb-5">
                    <label className="block"><span className="block text-xs font-bold text-gray-500 uppercase mb-1">Date</span>
                      <input type="date" value={date} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} className={field} /></label>
                    <label className="block"><span className="block text-xs font-bold text-gray-500 uppercase mb-1">Fee you&apos;re offering (£)</span>
                      <input type="number" inputMode="decimal" min={1} value={fee} onChange={(e) => setFee(e.target.value)} placeholder="e.g. 400" className={field} /></label>
                    <label className="block"><span className="block text-xs font-bold text-gray-500 uppercase mb-1">Message</span>
                      <textarea value={note} onChange={(e) => setNote(e.target.value.slice(0, 1500))} rows={3} placeholder="Venue, capacity, set length, what you're planning…" className={field} /></label>
                  </div>
                  <div className="bg-gray-50 dark:bg-zinc-800/50 rounded-lg p-4 mb-5 text-xs text-gray-600 dark:text-gray-400">
                    This sends {first} a booking enquiry in Messages. <b>Nothing is paid now.</b> When you agree, book through GRID so the money is held safely until the gig is done.
                  </div>
                  {err && <p role="alert" className="text-sm text-red-600 mb-3">{err}</p>}
                  <button onClick={sendEnquiry} disabled={sending || !date || !feeOk} className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold py-3 rounded-xl transition-colors">
                    {sending ? "Sending…" : hub?.signedIn ? "Send booking enquiry" : "Log in to send"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
