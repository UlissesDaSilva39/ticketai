// Genres GRID is built for (no label or brand logos without their permission).
const LOGOS = ['Hip-Hop', 'House', 'Techno', 'R&B', 'Afrobeats', 'Pop'];

// What GRID does for producers (features, not testimonials).
const TESTIMONIALS = [
  { quote: 'Sell beats, sample packs and licences from your profile, with payment handled by Stripe.',
    name: 'Sell your sounds', role: 'For producers', stat: '10% GRID fee, 5% on Premium' },
  { quote: 'License your tracks to creators and brands with a standard, signed agreement.',
    name: 'Licence deals', role: 'For producers', stat: 'Clear terms for both sides' },
  { quote: 'Find vocalists, writers and engineers, and agree splits before release.',
    name: 'Collaborate and split', role: 'For producers', stat: 'Signed by everyone' },
];

export function ProducerProof() {
  return (
    <section className="border-t border-neutral-200 py-20">
      <p className="text-xs font-semibold uppercase tracking-widest text-neutral-500">Made for every sound</p>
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
