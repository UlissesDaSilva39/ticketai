"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { ArrowLeft, Building2, CalendarCheck, Image as ImageIcon, MapPin, Phone } from "lucide-react";

const field = "w-full rounded-xl border border-gray-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-4 py-3 text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-emerald-500";
const label = "block text-sm font-semibold text-gray-800 dark:text-gray-200 mb-1.5";
const card = "rounded-2xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-sm";

function SectionTitle({ Icon, children }: { Icon: typeof Building2; children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-lg font-bold text-gray-900 dark:text-white mb-4">
      <span className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400 grid place-items-center" aria-hidden="true"><Icon className="w-4 h-4" /></span>
      {children}
    </h2>
  );
}

export default function VenueJoinPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const [name, setName] = useState("");
  const [venueType, setVenueType] = useState("pub");
  const [city, setCity] = useState("");
  const [addressLine1, setAddressLine1] = useState("");
  const [postcode, setPostcode] = useState("");
  const [capacity, setCapacity] = useState("");
  const [description, setDescription] = useState("");
  const [heroImage, setHeroImage] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [website, setWebsite] = useState("");

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      setSignedIn(Boolean(data.user));
      setLoading(false);
    });
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!name.trim() || !city.trim()) {
      setError("Venue name and city are required");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/venues/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          venue_type: venueType,
          city: city.trim(),
          address_line1: addressLine1.trim() || null,
          postcode: postcode.trim() || null,
          capacity: capacity ? Number(capacity) : null,
          description: description.trim() || null,
          hero_image: heroImage.trim() || null,
          status: "published",
          contact_email: contactEmail.trim() || null,
          contact_phone: contactPhone.trim() || null,
          website: website.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create venue");
      router.push("/venue/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create venue");
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-gray-50 dark:bg-zinc-950 flex items-center justify-center">
        <p className="text-gray-500 dark:text-gray-400">Loading…</p>
      </main>
    );
  }

  if (!signedIn) {
    return (
      <main className="min-h-screen bg-gray-50 dark:bg-zinc-950 p-6 md:p-8">
        <div className="mx-auto max-w-lg mt-16 text-center rounded-2xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 shadow-sm">
          <span className="mx-auto w-14 h-14 rounded-2xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400 grid place-items-center" aria-hidden="true"><Building2 className="w-7 h-7" /></span>
          <h1 className="mt-4 text-2xl font-bold text-gray-900 dark:text-white">Log in to list your venue</h1>
          <p className="mt-2 text-gray-600 dark:text-gray-400">You need a free GRID account before you can list a venue. It takes a minute.</p>
          <div className="mt-6 flex flex-col sm:flex-row gap-2 justify-center">
            <Link href="/signup?redirect=/venues/join" className="rounded-full bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 font-bold">Create free account</Link>
            <Link href="/login?redirect=/venues/join" className="rounded-full border-2 border-emerald-600 text-emerald-700 dark:text-emerald-400 px-6 py-3 font-bold hover:bg-emerald-50 dark:hover:bg-emerald-900/20">Log in</Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gray-50 dark:bg-zinc-950">
      <section className="bg-gradient-to-br from-emerald-700 via-emerald-800 to-zinc-950 text-white px-4 sm:px-8 pt-8 pb-14">
        <div className="mx-auto max-w-2xl">
          <Link href="/for-venues" className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-100 hover:text-white">
            <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Back to venue info
          </Link>
          <p className="mt-6 text-xs font-bold uppercase tracking-widest text-emerald-200">For venues</p>
          <h1 className="text-3xl sm:text-4xl font-bold mt-1">List your venue</h1>
          <p className="mt-2 text-emerald-50/90">Free to list. Get discovered by promoters. Takes 5 minutes.</p>
        </div>
      </section>

      <div className="mx-auto max-w-2xl px-4 sm:px-0 -mt-8 pb-12">
        {error && (
          <div role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 dark:bg-red-950/40 dark:border-red-900 p-4 text-red-700 dark:text-red-300 text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <section className={card}>
            <SectionTitle Icon={Building2}>Basics</SectionTitle>
            <div className="space-y-4">
              <div>
                <label htmlFor="v-name" className={label}>Venue name <span className="text-red-600">*</span></label>
                <input id="v-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. The Old Blue Last" required className={field} />
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label htmlFor="v-type" className={label}>Venue type</label>
                  <select id="v-type" value={venueType} onChange={(e) => setVenueType(e.target.value)} className={field}>
                    <option value="pub">Pub</option>
                    <option value="club">Club</option>
                    <option value="theatre">Theatre</option>
                    <option value="warehouse">Warehouse</option>
                    <option value="outdoor">Outdoor</option>
                    <option value="studio">Studio</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="v-cap" className={label}>Capacity</label>
                  <input id="v-cap" type="number" min="1" inputMode="numeric" value={capacity} onChange={(e) => setCapacity(e.target.value)} placeholder="e.g. 250" className={field} />
                </div>
              </div>
            </div>
          </section>

          <section className={card}>
            <SectionTitle Icon={MapPin}>Location</SectionTitle>
            <div className="space-y-4">
              <div>
                <label htmlFor="v-addr" className={label}>Address line 1</label>
                <input id="v-addr" value={addressLine1} onChange={(e) => setAddressLine1(e.target.value)} placeholder="123 Old Street" autoComplete="address-line1" className={field} />
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label htmlFor="v-city" className={label}>City <span className="text-red-600">*</span></label>
                  <input id="v-city" value={city} onChange={(e) => setCity(e.target.value)} placeholder="London" required autoComplete="address-level2" className={field} />
                </div>
                <div>
                  <label htmlFor="v-pc" className={label}>Postcode</label>
                  <input id="v-pc" value={postcode} onChange={(e) => setPostcode(e.target.value)} placeholder="EC1V 9BW" autoComplete="postal-code" className={field} />
                </div>
              </div>
            </div>
          </section>

          <section className={card}>
            <SectionTitle Icon={ImageIcon}>Description &amp; photos</SectionTitle>
            <div className="space-y-4">
              <div>
                <label htmlFor="v-desc" className={label}>Description</label>
                <textarea id="v-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Tell promoters what makes this venue special: sound system, layout, nights you host." rows={4} className={`${field} resize-none`} />
              </div>
              <div>
                <label htmlFor="v-img" className={label}>Hero image URL</label>
                <input id="v-img" value={heroImage} onChange={(e) => setHeroImage(e.target.value)} placeholder="https://..." aria-describedby="v-img-hint" className={field} />
                <p id="v-img-hint" className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">Paste a link to a photo. You can add more later.</p>
              </div>
            </div>
          </section>

          <section className={card}>
            <SectionTitle Icon={Phone}>Contact for promoters</SectionTitle>
            <p className="text-sm text-gray-500 dark:text-gray-400 -mt-2 mb-4">Promoters use this to book your venue. Shown on your public venue page.</p>
            <div className="space-y-4">
              <div>
                <label htmlFor="v-email" className={label}>Contact email</label>
                <input id="v-email" type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder="bookings@yourvenue.com" autoComplete="email" className={field} />
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label htmlFor="v-tel" className={label}>Phone</label>
                  <input id="v-tel" type="tel" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} placeholder="+44 20 7946 0000" autoComplete="tel" className={field} />
                </div>
                <div>
                  <label htmlFor="v-web" className={label}>Website</label>
                  <input id="v-web" type="url" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://yourvenue.com" autoComplete="url" className={field} />
                </div>
              </div>
            </div>
          </section>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Link href="/for-venues" className="rounded-full border border-gray-300 dark:border-zinc-700 px-6 py-3 text-center text-sm font-bold text-gray-700 dark:text-gray-300 hover:border-emerald-500">
              Cancel
            </Link>
            <button type="submit" disabled={submitting} className="inline-flex items-center justify-center gap-2 rounded-full bg-emerald-600 hover:bg-emerald-700 px-7 py-3 text-sm font-bold text-white disabled:opacity-60 transition-colors">
              <CalendarCheck className="w-4 h-4" aria-hidden="true" /> {submitting ? "Creating…" : "List my venue"}
            </button>
          </div>

          <p className="text-xs text-gray-500 dark:text-gray-400 text-center">Free to list. No contract. No monthly fee.</p>
        </form>
      </div>
    </main>
  );
}
