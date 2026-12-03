// Genres GRID is built for (no venue or brand logos without their permission).
const LOGOS = ['House', 'Techno', 'Drum & Bass', 'Garage', 'Afrobeats', 'Disco'];

// What GRID does for DJs (features, not testimonials).
const TESTIMONIALS = [
  { quote: 'Venues and promoters book you directly. No agent in the middle taking a cut.',
    name: 'Direct bookings', role: 'For DJs', stat: 'Payment held until the gig' },
  { quote: 'Share your mixes, tracks and EPK in one profile that promoters can find.',
    name: 'One professional profile', role: 'For DJs', stat: 'Free to join' },
  { quote: 'Split income with collaborators fairly, agreed and signed before release.',
    name: 'Split sheets', role: 'For DJs and producers', stat: 'Signed by everyone' },
];

export function DjProof() {
  return (
    <section className="border-t border-neutral-200 py-20">
      <p className="text-xs font-semibold uppercase tracking-widest text-neutral-500">Made for every scene</p>
      <div className="mt-6 flex flex-wrap items-center gap-x-10 gap-y-4">
        {LOGOS.map((l) => (
          <span key={l} className="text-xl font-black tracking-tight text-neutral-400">{l}</span>
        ))}
      </div>
      <div className="mt-14 grid gap-5 md:grid-cols-3">
        {TESTIMONIALS.map((t) => (
          <figure key={t.name}
            className="flex flex-col justify-between rounded-2xl border border-neutral-200 bg-white dark:bg-gray-900 p-6">
            <p className="text-base text-neutral-800">{t.quote}</p>
            <figcaption className="mt-6">
              <p className="text-sm font-semibold">{t.name}</p>
              <p className="text-xs text-neutral-500">{t.role}</p>
              <p className="mt-3 inline-block rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                {t.stat}
              </p>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
