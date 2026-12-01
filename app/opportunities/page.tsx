'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Briefcase, CalendarClock, MapPin, MessageCircle, Search, Wallet } from 'lucide-react';
import { Sidebar } from '@/components/sidebar/Sidebar';

type Opportunity = {
  id: string;
  title: string;
  org: string;
  category: string;
  location: string | null;
  remote: boolean | null;
  compensation: string | null;
  description: string | null;
  deadline: string | null;
  created_at: string;
};

const TYPES = [
  { label: 'All', value: 'All' },
  { label: 'Gigs', value: 'gig' },
  { label: 'Jobs', value: 'job' },
  { label: 'Bookings', value: 'booking' },
  { label: 'Collabs', value: 'collab' },
  { label: 'Festivals', value: 'festival' },
  { label: 'Remixes', value: 'remix' },
  { label: 'Sync', value: 'sync' },
  { label: 'Brand', value: 'brand' },
];

const LABELS: Record<string, string> = {
  gig: 'Gig',
  job: 'Job',
  booking: 'Booking',
  collab: 'Collab',
  festival: 'Festival',
  remix: 'Remix',
  sync: 'Sync',
  brand: 'Brand',
};

export default function OpportunitiesPage() {
  const router = useRouter();
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState('All');

  useEffect(() => {
    let cancelled = false;
    fetch('/api/opportunities')
      .then((r) => (r.ok ? r.json() : Promise.reject(r)))
      .then((data) => {
        if (cancelled) return;
        if (Array.isArray(data.opportunities)) setOpportunities(data.opportunities);
      })
      .catch((err) => console.warn('opportunities fetch failed', err))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = opportunities.filter((o) => {
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const hay = (o.title + ' ' + o.org + ' ' + (o.description ?? '')).toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (selectedType !== 'All' && o.category !== selectedType) return false;
    return true;
  });

  const formatDeadline = (d: string | null) => {
    if (!d) return 'No deadline';
    return new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  };

  return (
    <div className="bg-gray-50 dark:bg-zinc-950 min-h-screen">
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 py-6 grid grid-cols-12 gap-6">
        <aside className="col-span-12 lg:col-span-3 hidden lg:block">
          <div className="lg:sticky lg:top-20">
            <Sidebar />
          </div>
        </aside>

        <main className="col-span-12 lg:col-span-9 min-w-0 space-y-5">
          <section className="rounded-2xl bg-gradient-to-br from-emerald-700 via-emerald-800 to-zinc-950 text-white p-6 sm:p-8">
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-200 inline-flex items-center gap-1.5">
              <Briefcase className="w-4 h-4" aria-hidden="true" /> Opportunities
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold mt-2">Find your next gig</h1>
            <p className="text-emerald-50/90 mt-2 max-w-2xl">Gigs, jobs, bookings, collabs and more from the music industry.</p>
            <div className="mt-5 max-w-2xl flex items-center gap-2 bg-white rounded-full p-1.5 pl-4">
              <Search className="w-5 h-5 text-gray-400 flex-none" aria-hidden="true" />
              <label htmlFor="opp-q" className="sr-only">Search opportunities</label>
              <input
                id="opp-q"
                placeholder="Search opportunities..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="flex-1 min-w-0 py-2 text-gray-900 bg-transparent focus:outline-none"
              />
            </div>
          </section>

          <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter by type">
            {TYPES.map((t) => (
              <button
                key={t.value}
                type="button"
                onClick={() => setSelectedType(t.value)}
                aria-pressed={selectedType === t.value}
                className={`flex-none px-4 py-2 rounded-full text-sm font-semibold border transition-colors ${selectedType === t.value ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-white dark:bg-zinc-900 border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-gray-300 hover:border-emerald-400'}`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <p className="text-sm text-gray-500" role="status">
            {loading ? 'Loading…' : `${filtered.length} ${filtered.length === 1 ? 'opportunity' : 'opportunities'} found`}
          </p>

          {loading ? (
            <div className="space-y-4" aria-busy="true">
              {[0, 1, 2].map((i) => <div key={i} className="h-40 rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 animate-pulse" />)}
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 p-10 text-center">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">No opportunities found</h2>
              <p className="text-sm text-gray-500 mt-1">Try adjusting your search or filters.</p>
            </div>
          ) : (
            <ul className="space-y-4">
              {filtered.map((o) => (
                <li key={o.id} className="rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 p-5 sm:p-6 shadow-sm transition hover:shadow-md hover:border-emerald-400">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 mb-2">
                        <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300">
                          {LABELS[o.category] ?? o.category}
                        </span>
                        {o.remote && (
                          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-zinc-900 text-white dark:bg-white dark:text-zinc-900">Remote</span>
                        )}
                      </div>
                      <h3 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-white">{o.title}</h3>
                      <p className="text-sm text-gray-500 mt-0.5 inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" aria-hidden="true" /> {o.org} · {o.location ?? 'Location TBA'}
                      </p>
                      {o.description && <p className="text-sm text-gray-700 dark:text-gray-300 mt-3">{o.description}</p>}
                      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-gray-600 dark:text-gray-400">
                        {o.compensation && (
                          <span className="inline-flex items-center gap-1.5"><Wallet className="w-4 h-4 text-emerald-600" aria-hidden="true" /><strong className="text-gray-900 dark:text-white">Pay:</strong> {o.compensation}</span>
                        )}
                        <span className="inline-flex items-center gap-1.5"><CalendarClock className="w-4 h-4 text-emerald-600" aria-hidden="true" /><strong className="text-gray-900 dark:text-white">Deadline:</strong> {formatDeadline(o.deadline)}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => router.push('/messages')}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors whitespace-nowrap"
                    >
                      <MessageCircle className="w-4 h-4" aria-hidden="true" /> Contact poster
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </main>
      </div>
    </div>
  );
}
