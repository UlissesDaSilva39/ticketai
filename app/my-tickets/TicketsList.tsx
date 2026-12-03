'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CalendarIcon, TagIcon } from '@/components/people/Icons';
import type { MyTicket } from '@/lib/tickets/mine';
import ReturnButton from './ReturnButton';

// Same look as before; the tickets are now the member's real ones.
const s: Record<string, React.CSSProperties> = {
  tabRow: { display: 'flex', gap: 8, marginBottom: 32, borderBottom: '1px solid #e5e7eb', paddingBottom: 16, overflowX: 'auto' as const },
  tab: { padding: '8px 16px', borderRadius: 999, fontSize: 14, fontWeight: 600, cursor: 'pointer', background: 'transparent', color: '#6b7280', border: '1px solid #e5e7eb' },
  tabActive: { padding: '8px 16px', borderRadius: 999, fontSize: 14, fontWeight: 600, cursor: 'pointer', background: '#111827', color: '#ffffff', border: '1px solid #111827' },
  ticketGrid: { display: 'grid', gap: 20 },
  ticketCard: { background: '#ffffff', borderRadius: 16, overflow: 'hidden', border: '1px solid #e5e7eb', display: 'flex', flexWrap: 'wrap' as const, boxShadow: '0 1px 3px rgba(0,0,0,0.05)' },
  ticketCardUsed: { opacity: 0.6, filter: 'grayscale(0.5)' },
  ticketBanner: { width: 200, minHeight: 120, flexGrow: 1, maxWidth: '100%', backgroundSize: 'cover', backgroundPosition: 'center', position: 'relative', flexShrink: 0, backgroundColor: '#111827' },
  ticketBannerOverlay: { position: 'absolute', inset: 0, background: 'linear-gradient(to right, rgba(0,0,0,0.4), transparent)' },
  ticketBody: { padding: 24, flex: '999 1 300px', minWidth: 0 },
  ticketHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16, flexWrap: 'wrap' as const, gap: 12 },
  eventTitle: { fontSize: 20, fontWeight: 800, margin: '0 0 4px', color: '#111827' },
  eventVenue: { fontSize: 14, color: '#6b7280', margin: 0 },
  statusBadge: { fontSize: 11, fontWeight: 700, padding: '4px 10px', borderRadius: 999, textTransform: 'uppercase' as const, letterSpacing: '0.05em' },
  statusConfirmed: { background: '#d1fae5', color: '#065f46' },
  statusUsed: { background: '#e5e7eb', color: '#6b7280' },
  statusVoid: { background: '#fee2e2', color: '#991b1b' },
  metaGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 16, marginBottom: 20 },
  metaItem: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, color: '#374151' },
  metaLabel: { fontSize: 11, color: '#9ca3af', textTransform: 'uppercase' as const, letterSpacing: '0.05em', marginBottom: 4, fontWeight: 600 },
  actionRow: { display: 'flex', gap: 12, flexWrap: 'wrap' as const, alignItems: 'center' },
  btnPrimary: { padding: '10px 20px', borderRadius: 8, background: '#111827', color: '#ffffff', border: 'none', fontSize: 14, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, textDecoration: 'none' },
  btnSecondary: { padding: '10px 20px', borderRadius: 8, background: '#ffffff', color: '#111827', border: '1px solid #d1d5db', fontSize: 14, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, textDecoration: 'none' },
  empty: { textAlign: 'center' as const, padding: '80px 24px', color: '#6b7280' },
};

const BADGE: Record<MyTicket['state'], [string, React.CSSProperties]> = {
  valid: ['Confirmed', s.statusConfirmed], used: ['Used', s.statusUsed], over: ['Event over', s.statusUsed],
  returned: ['Returned', s.statusVoid], resold: ['Resold', s.statusVoid], refunded: ['Refunded', s.statusVoid], cancelled: ['Cancelled', s.statusVoid],
};
const gbp = (p: number) => `£${(p / 100).toFixed(2)}`;

export default function TicketsList({ tickets }: { tickets: MyTicket[] }) {
  const upcoming = tickets.filter((t) => t.upcoming);
  const past = tickets.filter((t) => !t.upcoming);
  const [activeTab, setActiveTab] = useState<'upcoming' | 'past'>(upcoming.length || !past.length ? 'upcoming' : 'past');
  const visible = activeTab === 'upcoming' ? upcoming : past;
  return (
    <>
      <div style={s.tabRow} role="tablist" aria-label="Which tickets">
        <button role="tab" aria-selected={activeTab === 'upcoming'} style={activeTab === 'upcoming' ? s.tabActive : s.tab} onClick={() => setActiveTab('upcoming')}>Upcoming ({upcoming.length})</button>
        <button role="tab" aria-selected={activeTab === 'past'} style={activeTab === 'past' ? s.tabActive : s.tab} onClick={() => setActiveTab('past')}>Past ({past.length})</button>
      </div>
      {visible.length === 0 ? (
        <div style={s.empty}>
          <p style={{ fontSize: 18, fontWeight: 700, color: '#111827', marginBottom: 8 }}>No tickets here yet</p>
          <p style={{ marginBottom: 24 }}>Browse events to find your next night out.</p>
          <Link href="/discover/events" style={{ padding: '12px 24px', borderRadius: 8, background: '#111827', color: '#ffffff', fontWeight: 600, textDecoration: 'none' }}>Find Events →</Link>
        </div>
      ) : (
        <div style={s.ticketGrid}>
          {visible.map((t) => {
            const [label, tone] = BADGE[t.state];
            return (
              <div key={t.id} style={{ ...s.ticketCard, ...(t.upcoming ? {} : s.ticketCardUsed) }}>
                <div style={{ ...s.ticketBanner, ...(t.banner ? { backgroundImage: `url('${t.banner.replace(/'/g, '%27')}')` } : {}) }}><div style={s.ticketBannerOverlay} /></div>
                <div style={s.ticketBody}>
                  <div style={s.ticketHeader}>
                    <div>
                      <h3 style={s.eventTitle}>{t.eventTitle}</h3>
                      {(t.venue || t.city) && <p style={s.eventVenue}>{[t.venue, t.city].filter(Boolean).join(' · ')}</p>}
                    </div>
                    <span style={{ ...s.statusBadge, ...tone }}>{label}</span>
                  </div>
                  <div style={s.metaGrid}>
                    <div><div style={s.metaLabel}>Date</div><div style={s.metaItem}><CalendarIcon width={14} height={14} /> {t.date}</div></div>
                    <div><div style={s.metaLabel}>Time</div><div style={s.metaItem}>{t.time || '—'}</div></div>
                    <div><div style={s.metaLabel}>Tier</div><div style={s.metaItem}><TagIcon width={14} height={14} /> {t.tier}{t.pricePence !== null ? ` · ${gbp(t.pricePence)}` : ''}</div></div>
                  </div>
                  <div style={s.actionRow}>
                    <Link href={`/tickets/${t.id}`} style={s.btnPrimary}>{t.upcoming ? 'View Ticket →' : 'View →'}</Link>
                    <Link href={`/event/${t.eventId}`} style={s.btnSecondary}>Event page</Link>
                    {t.upcoming && <ReturnButton ticketId={t.id} />}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
