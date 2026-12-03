import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { createServerSupabase } from '@/lib/supabase/server';
import { loadMyTickets } from '@/lib/tickets/mine';
import TicketsList from './TicketsList';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'My Tickets', robots: { index: false } };

const s: Record<string, React.CSSProperties> = {
  page: { background: '#f9fafb', minHeight: '100vh', fontFamily: 'system-ui, sans-serif', paddingBottom: 80 },
  container: { maxWidth: 1100, margin: '0 auto', padding: '40px 24px' },
  header: { marginBottom: 32 },
  h1: { margin: '0 0 8px', fontSize: 36, fontWeight: 800, color: '#111827', letterSpacing: '-0.02em' },
  subtitle: { margin: 0, fontSize: 16, color: '#6b7280' },
};

export default async function MyTicketsPage() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?redirect=/my-tickets');
  const tickets = await loadMyTickets(user.id);
  return (
    <main style={s.page}>
      <div style={s.container}>
        <div style={s.header}>
          <h1 style={s.h1}>My Tickets</h1>
          <p style={s.subtitle}>Your tickets for upcoming and past events. Open a ticket to show its QR code at the door.</p>
        </div>
        <TicketsList tickets={tickets} />
      </div>
    </main>
  );
}
