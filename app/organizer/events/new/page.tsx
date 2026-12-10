"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CalendarDays, Check, ImagePlus, Loader2, MapPin, Megaphone, Music2, Plus, Rocket, Ticket, Trash2, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { TicketType } from "@/lib/types";
import AudioUploader from "@/components/AudioUploader";
import SeatMapEditor from "@/components/SeatMapEditor";
import { uploadMedia, validateFile } from "@/components/grid/media";
import { ticketFromAllIn } from "@/lib/fees";

type VenueOption = {
  id: string;
  name: string;
  city: string | null;
  revenue_share_percent: number;
};

const card = "bg-white dark:bg-zinc-900 rounded-xl border border-gray-200 dark:border-zinc-800 shadow-sm";
const field = "w-full px-3 py-2.5 rounded-lg border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-gray-900 dark:text-white focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 focus:outline-none";
const label = "block text-sm font-semibold text-gray-800 dark:text-gray-200 mb-1.5";
const gbp = (n: number) => `£${n.toFixed(n % 1 ? 2 : 0)}`;

export default function NewEventPage() {
  const router = useRouter();
  const [venues, setVenues] = useState<VenueOption[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState("");
  const [eventType, setEventType] = useState("in-person");
  const [venueId, setVenueId] = useState("");
  const [heroImage, setHeroImage] = useState("");
  const [uploading, setUploading] = useState(false);
  const [previewAudio, setPreviewAudio] = useState("");
  const [hasSeatmap, setHasSeatmap] = useState(false);
  const [seatmapConfig, setSeatmapConfig] = useState<{ rows: Array<{ label: string; price: number; seats: string[] }> }>({ rows: [] });
  const [ticketTypes, setTicketTypes] = useState<TicketType[]>([
    { name: "General Admission", price: 25, quantity: 100 },
  ]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return;
      const { data } = await supabase
        .from("venues")
        .select("id, name, city, revenue_share_percent")
        .eq("organizer_id", user.id)
        .order("name");
      if (data) setVenues(data as VenueOption[]);
    });
  }, []);

  const updateTicket = (index: number, key: keyof TicketType, value: string | number) => {
    const next = [...ticketTypes];
    next[index] = { ...next[index], [key]: value };
    setTicketTypes(next);
  };
  const addTicket = () => setTicketTypes([...ticketTypes, { name: "", price: 0, quantity: 100 }]);
  const removeTicket = (index: number) => setTicketTypes(ticketTypes.filter((_, i) => i !== index));

  async function uploadHero(file: File | undefined) {
    if (!file) return;
    setError("");
    if (!file.type.startsWith("image/")) return setError("Choose a photo (JPG, PNG or WebP) for the event image.");
    const bad = await validateFile(file);
    if (bad) return setError(bad);
    setUploading(true);
    try {
      const up = await uploadMedia(file);
      setHeroImage(up.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed. Please try again.");
    } finally {
      setUploading(false);
    }
  }

  const save = async (status: "draft" | "published") => {
    if (!title || !startDate) {
      setError("Title and start date are required");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/events/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title, description, startDate, eventType,
          venueId, heroImage, ticketTypes, status,
          previewAudioUrl: previewAudio,
          seatmapConfig: hasSeatmap ? seatmapConfig : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Create failed");
      router.push("/organizer");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create failed");
      setSaving(false);
    }
  };

  // Live preview and ticket summary.
  const venue = venues.find((v) => v.id === venueId) ?? null;
  // Buyers see the cheapest ticket on sale with the booking fee included.
  const from = ticketFromAllIn(ticketTypes);
  const capacity = ticketTypes.reduce((s, t) => s + (Number(t.quantity) || 0), 0);
  const gross = ticketTypes.reduce((s, t) => s + (Number(t.price) || 0) * (Number(t.quantity) || 0), 0);
  const venueShare = venue ? gross * (venue.revenue_share_percent / 100) : 0;
  const when = startDate ? new Date(startDate) : null;
  const whenText = when && !isNaN(when.getTime()) ? when.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "Date and time";
  const steps = [
    { done: !!title.trim(), text: "Give it a title" },
    { done: !!startDate, text: "Pick the date and time" },
    { done: !!heroImage, text: "Add an event image (events with a photo sell more)" },
    { done: description.trim().length > 40, text: "Describe the night (line-up, vibe, dress code)" },
    { done: ticketTypes.length > 0 && ticketTypes.every((t) => t.name.trim()), text: "Name your ticket types" },
  ];

  return (
    <div className="bg-[#f4f2ee] dark:bg-black min-h-[calc(100vh-56px)]">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 py-6">
        <Link href="/organizer" className="inline-flex items-center gap-1 text-sm font-bold text-emerald-700 dark:text-emerald-400 hover:underline"><ArrowLeft className="w-4 h-4" aria-hidden="true" />Back to dashboard</Link>

        <section className="mt-3 rounded-2xl bg-gradient-to-br from-emerald-700 via-emerald-800 to-zinc-950 text-white p-6" data-testid="create-event-hero">
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-200">GRID Events</p>
          <h1 className="text-2xl font-bold mt-1">Create event</h1>
          <p className="text-emerald-50/90 mt-1 text-sm">List your night for free and sell tickets on GRID. It shows on Discover and in fans&apos; feeds in your city.</p>
        </section>

        <div className="mt-4 grid grid-cols-12 gap-6">
          <div className="col-span-12 lg:col-span-8 space-y-4 min-w-0">
            <section className={`${card} p-5 space-y-4`}>
              <h2 className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5"><Megaphone className="w-4 h-4 text-emerald-600" aria-hidden="true" />The basics</h2>
              <div>
                <label htmlFor="ev-title" className={label}>Event title *</label>
                <input id="ev-title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className={field} placeholder="e.g. Midnight Waves — Live" />
              </div>
              <div>
                <label htmlFor="ev-desc" className={label}>Description</label>
                <textarea id="ev-desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={5} className={field} placeholder="What makes this event special? Line-up, vibe, dress code, age limit…" />
              </div>
            </section>

            <section className={`${card} p-5 space-y-4`}>
              <h2 className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5"><CalendarDays className="w-4 h-4 text-emerald-600" aria-hidden="true" />When and where</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ev-start" className={label}>Start date and time *</label>
                  <input id="ev-start" type="datetime-local" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={field} />
                </div>
                <div>
                  <label htmlFor="ev-type" className={label}>Event type</label>
                  <select id="ev-type" value={eventType} onChange={(e) => setEventType(e.target.value)} className={field}>
                    <option value="in-person">In person</option>
                    <option value="live-stream">Live stream</option>
                    <option value="hybrid">Hybrid</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="ev-venue" className={label}>Venue (optional)</label>
                <select id="ev-venue" value={venueId} onChange={(e) => setVenueId(e.target.value)} className={field}>
                  <option value="">No venue (virtual or to be confirmed)</option>
                  {venues.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}{v.city ? " — " + v.city : ""}{" (" + v.revenue_share_percent + "% venue share)"}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1.5">Pick a venue to credit them with their revenue share on every ticket sold.</p>
              </div>
            </section>

            <section className={`${card} p-5 space-y-4`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5"><Ticket className="w-4 h-4 text-emerald-600" aria-hidden="true" />Tickets</h2>
                <button type="button" onClick={addTicket} className="rounded-full border border-emerald-600 text-emerald-700 dark:text-emerald-400 text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1 hover:bg-emerald-50 dark:hover:bg-emerald-900/20"><Plus className="w-3.5 h-3.5" aria-hidden="true" />Add ticket type</button>
              </div>
              <div className="space-y-3">
                {ticketTypes.map((t, i) => (
                  <div key={i} className="grid grid-cols-12 gap-3 items-end p-3 rounded-lg border border-gray-200 dark:border-zinc-800 bg-gray-50/60 dark:bg-zinc-800/40" data-testid="ticket-row">
                    <label className="col-span-12 md:col-span-5 text-xs font-semibold text-gray-600 dark:text-gray-400">Name<input type="text" value={t.name} onChange={(e) => updateTicket(i, "name", e.target.value)} placeholder="e.g. Early bird" className={`${field} mt-1 text-sm`} /></label>
                    <label className="col-span-5 md:col-span-3 text-xs font-semibold text-gray-600 dark:text-gray-400">Price (£)<input type="number" min={0} step="0.5" value={t.price} onChange={(e) => updateTicket(i, "price", Number(e.target.value))} className={`${field} mt-1 text-sm`} /></label>
                    <label className="col-span-5 md:col-span-3 text-xs font-semibold text-gray-600 dark:text-gray-400">How many<input type="number" min={0} value={t.quantity} onChange={(e) => updateTicket(i, "quantity", Number(e.target.value))} className={`${field} mt-1 text-sm`} /></label>
                    <div className="col-span-2 md:col-span-1 flex justify-end">
                      {ticketTypes.length > 1 && (
                        <button type="button" onClick={() => removeTicket(i)} aria-label={`Remove ${t.name || "ticket type"}`} className="w-9 h-9 grid place-items-center rounded-full border border-gray-200 dark:border-zinc-700 text-gray-400 hover:text-red-600 hover:border-red-300"><Trash2 className="w-4 h-4" aria-hidden="true" /></button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <div className="rounded-lg bg-emerald-50 dark:bg-emerald-900/20 p-3 text-sm text-emerald-900 dark:text-emerald-200 grid grid-cols-1 sm:grid-cols-3 gap-2" data-testid="ticket-summary">
                <span><b className="block text-base">{capacity.toLocaleString("en-GB")}</b>tickets in total</span>
                <span><b className="block text-base">{gbp(gross)}</b>if you sell out</span>
                <span><b className="block text-base">{gbp(gross - venueShare)}</b>to you{venue ? ` (after ${venue.revenue_share_percent}% venue share)` : ""}</span>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400">Fans pay a small booking fee on top of the ticket price. Payments are processed securely by Stripe.</p>
              <div>
                <label className="flex items-center gap-3 cursor-pointer">
                  <input type="checkbox" checked={hasSeatmap} onChange={(e) => setHasSeatmap(e.target.checked)} className="w-5 h-5 accent-emerald-600" />
                  <span className="text-sm font-semibold text-gray-800 dark:text-gray-200">Reserved seating (seat map)</span>
                </label>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Let fans pick their exact seat at checkout.</p>
                {hasSeatmap && <div className="mt-3"><SeatMapEditor value={seatmapConfig} onChange={setSeatmapConfig} /></div>}
              </div>
            </section>

            <section className={`${card} p-5 space-y-4`}>
              <h2 className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5"><ImagePlus className="w-4 h-4 text-emerald-600" aria-hidden="true" />Photo and music</h2>
              <div>
                <span className={label}>Event image</span>
                <div className="flex flex-wrap items-center gap-2">
                  <label className={`rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold px-4 py-2 inline-flex items-center gap-1 cursor-pointer ${uploading ? "opacity-60 pointer-events-none" : ""}`}>
                    {uploading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <ImagePlus className="w-4 h-4" aria-hidden="true" />}{uploading ? "Uploading…" : heroImage ? "Change photo" : "Upload a photo"}
                    <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="sr-only" onChange={(e) => { void uploadHero(e.target.files?.[0]); e.target.value = ""; }} data-testid="hero-upload" />
                  </label>
                  <span className="text-xs text-gray-500">or paste a link:</span>
                  <input type="url" value={heroImage} onChange={(e) => setHeroImage(e.target.value)} className={`${field} flex-1 min-w-[12rem] text-sm`} placeholder="https://…" aria-label="Event image link" />
                </div>
              </div>
              <div>
                <span className={label}>Music preview (optional)</span>
                <AudioUploader value={previewAudio} onChange={setPreviewAudio} />
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1.5">Upload a 30-second MP3 so fans can hear the vibe.</p>
              </div>
            </section>

            {error && <p role="alert" className="text-sm text-red-700 bg-red-50 dark:bg-red-900/20 p-3 rounded-lg">{error}</p>}

            <div className={`${card} p-4 flex flex-col sm:flex-row gap-3 sticky bottom-2 z-10`}>
              <button type="button" onClick={() => save("draft")} disabled={saving || uploading} className="flex-1 py-3 rounded-full border-2 border-gray-300 dark:border-zinc-700 font-bold text-gray-800 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-zinc-800 disabled:opacity-50">
                {saving ? "Saving…" : "Save as draft"}
              </button>
              <button type="button" onClick={() => save("published")} disabled={saving || uploading} className="flex-1 py-3 rounded-full bg-emerald-600 text-white font-bold hover:bg-emerald-700 disabled:opacity-50" data-testid="publish-event">
                {saving ? "Saving…" : "Publish event"}
              </button>
            </div>
          </div>

          <aside className="col-span-12 lg:col-span-4 space-y-4 min-w-0" aria-label="Preview and tips">
            <section className={`${card} overflow-hidden`} data-testid="event-preview">
              <p className="px-4 pt-3 text-xs font-bold uppercase tracking-wide text-gray-500">How fans will see it</p>
              <div className="m-3 rounded-xl border border-gray-200 dark:border-zinc-800 overflow-hidden">
                <div className="relative h-32 bg-gradient-to-br from-emerald-400 to-emerald-800">
                  {/^https:\/\//.test(heroImage) && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={heroImage} alt="" className="absolute inset-0 w-full h-full object-cover" />
                  )}
                  {when && !isNaN(when.getTime()) && <span className="absolute bottom-2 left-2 rounded-lg bg-white text-center px-2 py-1 leading-tight shadow"><b className="block text-[10px] text-rose-600 uppercase">{when.toLocaleDateString("en-GB", { weekday: "short" })}</b><b className="text-lg text-gray-900">{when.getDate()}</b></span>}
                </div>
                <div className="p-3">
                  <span className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400">{eventType === "in-person" ? "Live event" : eventType.replace("-", " ")}</span>
                  <b className="block text-gray-900 dark:text-white leading-snug">{title || "Your event title"}</b>
                  <p className="text-xs text-gray-500 mt-0.5 flex items-center gap-1"><CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />{whenText}</p>
                  <p className="text-xs text-gray-500 flex items-center gap-1"><MapPin className="w-3.5 h-3.5" aria-hidden="true" />{venue ? [venue.name, venue.city].filter(Boolean).join(", ") : eventType === "live-stream" ? "Online" : "Venue to be confirmed"}</p>
                  <div className="mt-3 flex items-center justify-between"><b className="text-sm text-gray-900 dark:text-white">{from === null ? "See details" : from === 0 ? "Free" : `From ${gbp(from)} incl. fee`}</b><span className="rounded-full bg-emerald-600 text-white text-xs font-bold px-3 py-1.5 inline-flex items-center gap-1"><Ticket className="w-3.5 h-3.5" aria-hidden="true" />Get tickets</span></div>
                </div>
              </div>
              {previewAudio && <p className="px-4 pb-3 text-xs text-gray-500 flex items-center gap-1"><Music2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />Music preview added</p>}
            </section>

            <section className={`${card} p-4`} data-testid="event-checklist">
              <h2 className="text-xs font-bold uppercase tracking-wide text-gray-500">Ready to sell</h2>
              {steps.map((s) => <p key={s.text} className="mt-2 text-sm flex items-start gap-2"><span className={`w-5 h-5 shrink-0 rounded-full grid place-items-center ${s.done ? "bg-emerald-600 text-white" : "border-2 border-gray-300 dark:border-zinc-600"}`}>{s.done && <Check className="w-3 h-3" aria-hidden="true" />}</span><span className={s.done ? "text-gray-500 line-through" : "text-gray-800 dark:text-gray-200"}>{s.text}</span></p>)}
            </section>

            <section className={`${card} p-4`}>
              <span className="text-[10px] font-bold uppercase bg-amber-100 text-amber-800 rounded px-1.5 py-0.5">Boost</span>
              <p className="mt-2 font-bold text-gray-900 dark:text-white flex items-center gap-1"><Rocket className="w-4 h-4 text-emerald-600" aria-hidden="true" />Sell out faster</p>
              <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">After you publish, feature your event at the top of Discover and fans&apos; feeds in your city.</p>
              <p className="mt-2 text-xs text-gray-600 dark:text-gray-400 flex items-center gap-1"><Users className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />Invite the artists on your line-up to share it too.</p>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
