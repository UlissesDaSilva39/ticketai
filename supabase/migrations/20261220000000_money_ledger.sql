-- Permanent money ledger: one row for every money movement on GRID (sales,
-- GRID fees, refunds, money released to sellers, withdrawals, memberships,
-- tips, paid demos). Rows are written automatically by database triggers on
-- the existing money tables, so every part of the app is covered without code
-- changes, and they can never be edited or deleted.
-- Safe to run more than once. Creates only; never drops or deletes data.
-- The last block copies in the history that already exists (also safe to repeat).

create table if not exists public.money_ledger (
  id bigint generated always as identity primary key,
  entry_key text not null unique,          -- e.g. "marketplace_orders:<id>:paid" (makes every entry happen once)
  occurred_at timestamptz not null default now(),
  kind text not null check (kind in (
    'ticket_sale', 'ticket_refund', 'marketplace_sale', 'gear_sale', 'sale_refund', 'gear_release',
    'service_payment', 'service_refund', 'service_release', 'payout', 'membership', 'tip', 'tip_reversed',
    'demo_payment', 'demo_refund'
  )),
  member_id uuid,                          -- whose GRID money this is (seller, organiser, artist, reviewer)
  payer_id uuid,                           -- who paid (buyer, fan); null for payouts
  gross_pence integer not null default 0,  -- what the payer paid (negative for refunds)
  fee_pence integer not null default 0,    -- GRID's share (negative when returned)
  net_pence integer not null default 0,    -- the member's share (negative for refunds and payouts)
  currency text not null default 'gbp',
  source_table text not null,
  source_id text not null,
  note text,
  recorded_at timestamptz not null default now()
);
create index if not exists money_ledger_time_idx on public.money_ledger (occurred_at desc);
create index if not exists money_ledger_member_idx on public.money_ledger (member_id, occurred_at desc);
create index if not exists money_ledger_source_idx on public.money_ledger (source_table, source_id);
alter table public.money_ledger enable row level security;

-- Members can read their own entries; only the database writes them.
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'money_ledger' and policyname = 'money_ledger_select_own') then
    create policy money_ledger_select_own on public.money_ledger for select using (member_id = auth.uid());
  end if;
end $$;

create or replace function public.money_ledger_is_permanent()
returns trigger language plpgsql as $$
begin
  raise exception 'The money ledger is permanent: entries cannot be changed or deleted. Record a correcting entry instead.';
end $$;
create or replace trigger money_ledger_no_change before update or delete on public.money_ledger
  for each row execute function public.money_ledger_is_permanent();

-- Writes one entry; does nothing if that entry already exists.
create or replace function public.ledger_add(
  k text, at timestamptz, knd text, member uuid, payer uuid, gross integer, fee integer, net integer, src text, sid text, memo text default null
) returns void language sql security definer set search_path = public as $$
  insert into public.money_ledger (entry_key, occurred_at, kind, member_id, payer_id, gross_pence, fee_pence, net_pence, source_table, source_id, note)
  values (k, coalesce(at, now()), knd, member, payer, coalesce(gross, 0), coalesce(fee, 0), coalesce(net, 0), src, sid, memo)
  on conflict (entry_key) do nothing;
$$;

-- Turns the current state of a money row into ledger entries. Reads columns
-- by name from JSON, so a column that doesn't exist is simply treated as empty.
create or replace function public.ledger_from_row(src text, j jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  sid text := j->>'id';
  i int := 0;
  p int;
  pounds_total numeric;
  organiser uuid;
begin
  if sid is null then return; end if;

  if src = 'marketplace_orders' then
    if j->>'paid_at' is not null or j->>'status' in ('paid', 'refunded') then
      perform ledger_add(src || ':' || sid || ':paid', (j->>'paid_at')::timestamptz,
        case when coalesce((j->>'held')::boolean, false) then 'gear_sale' else 'marketplace_sale' end,
        (j->>'seller_id')::uuid, (j->>'buyer_id')::uuid, (j->>'total_pence')::int, (j->>'fee_pence')::int,
        coalesce((j->>'total_pence')::int, 0) - coalesce((j->>'fee_pence')::int, 0), src, sid);
    end if;
    if j->>'refunded_at' is not null or j->>'status' = 'refunded' then
      perform ledger_add(src || ':' || sid || ':refunded', (j->>'refunded_at')::timestamptz, 'sale_refund',
        (j->>'seller_id')::uuid, (j->>'buyer_id')::uuid, -coalesce((j->>'total_pence')::int, 0), -coalesce((j->>'fee_pence')::int, 0),
        -(coalesce((j->>'total_pence')::int, 0) - coalesce((j->>'fee_pence')::int, 0)), src, sid);
    end if;
    if j->>'released_at' is not null then
      perform ledger_add(src || ':' || sid || ':released', (j->>'released_at')::timestamptz, 'gear_release',
        (j->>'seller_id')::uuid, (j->>'buyer_id')::uuid, 0, 0, 0, src, sid,
        'Held payment released to the seller: ' || to_char((coalesce((j->>'total_pence')::int, 0) - coalesce((j->>'fee_pence')::int, 0)) / 100.0, 'FM999999990.00') || ' GBP');
    end if;

  elsif src = 'service_orders' then
    -- One entry per payment step (deposit, balance) and per refund step, keyed by the running total.
    -- Each entry is only the new money since the last entry for this order.
    p := coalesce((j->>'paid_pence')::int, 0);
    select coalesce(sum(gross_pence), 0) into i from public.money_ledger where source_table = src and source_id = sid and kind = 'service_payment';
    if p > i then
      perform ledger_add(src || ':' || sid || ':paid:' || p, now(), 'service_payment', (j->>'seller_id')::uuid, (j->>'buyer_id')::uuid, p - i, 0, 0, src, sid,
        'Paid so far: ' || to_char(p / 100.0, 'FM999999990.00') || ' GBP (held until the order completes)');
    end if;
    p := coalesce((j->>'refunded_pence')::int, 0);
    select coalesce(-sum(gross_pence), 0) into i from public.money_ledger where source_table = src and source_id = sid and kind = 'service_refund';
    if p > i then
      perform ledger_add(src || ':' || sid || ':refunded:' || p, now(), 'service_refund', (j->>'seller_id')::uuid, (j->>'buyer_id')::uuid, -(p - i), 0, 0, src, sid,
        'Refunded so far: ' || to_char(p / 100.0, 'FM999999990.00') || ' GBP');
    end if;
    if j->>'status' = 'completed' then
      perform ledger_add(src || ':' || sid || ':completed', (j->>'completed_at')::timestamptz, 'service_release', (j->>'seller_id')::uuid, (j->>'buyer_id')::uuid, 0,
        coalesce((j->>'buyer_fee_pence')::int, 0) + coalesce((j->>'seller_fee_pence')::int, 0), coalesce((j->>'seller_earn_pence')::int, 0), src, sid);
    end if;

  elsif src = 'orders' then
    -- Ticket orders store pounds (e.g. 42.50), not pence.
    if j->>'status' in ('paid', 'refunded') then
      pounds_total := coalesce((j->>'total_amount')::numeric, 0);
      select e.organizer_id into organiser from public.events e where e.id::text = j->>'event_id';
      perform ledger_add(src || ':' || sid || ':paid', (j->>'created_at')::timestamptz, 'ticket_sale', organiser, (j->>'user_id')::uuid,
        round(pounds_total * 100)::int, round(coalesce((j->>'platform_fee')::numeric, 0) * 100)::int,
        round((pounds_total - coalesce((j->>'platform_fee')::numeric, 0) - coalesce((j->>'processing_fee')::numeric, 0)) * 100)::int, src, sid);
      if j->>'status' = 'refunded' then
        perform ledger_add(src || ':' || sid || ':refunded', now(), 'ticket_refund', organiser, (j->>'user_id')::uuid,
          -round(pounds_total * 100)::int, -round(coalesce((j->>'platform_fee')::numeric, 0) * 100)::int,
          -round((pounds_total - coalesce((j->>'platform_fee')::numeric, 0) - coalesce((j->>'processing_fee')::numeric, 0)) * 100)::int, src, sid);
      end if;
    end if;

  elsif src = 'marketplace_payouts' then
    if j->>'status' = 'paid' then
      perform ledger_add(src || ':' || sid || ':paid', (j->>'paid_at')::timestamptz, 'payout', (j->>'seller_id')::uuid, null, 0, 0,
        -coalesce((j->>'amount_pence')::int, 0), src, sid, coalesce(j->>'method', 'withdrawal'));
    end if;

  elsif src = 'backstage_payments' then
    perform ledger_add(src || ':' || sid, (j->>'paid_at')::timestamptz, 'membership', (j->>'artist_id')::uuid, (j->>'fan_id')::uuid,
      (j->>'amount_pence')::int, coalesce((j->>'amount_pence')::int, 0) - coalesce((j->>'artist_earn_pence')::int, 0), (j->>'artist_earn_pence')::int, src, sid);

  elsif src = 'tip_sends' then
    perform ledger_add(src || ':' || sid, (j->>'created_at')::timestamptz, 'tip', (j->>'creator_id')::uuid, (j->>'sender_id')::uuid,
      0, 0, (j->>'creator_earn_pence')::int, src, sid, (j->>'coins') || ' coins');
    if j->>'status' = 'reversed' then
      perform ledger_add(src || ':' || sid || ':reversed', now(), 'tip_reversed', (j->>'creator_id')::uuid, (j->>'sender_id')::uuid,
        0, 0, -coalesce((j->>'creator_earn_pence')::int, 0), src, sid);
    end if;

  elsif src = 'submissions' then
    if j->>'paid_at' is not null then
      perform ledger_add(src || ':' || sid || ':paid', (j->>'paid_at')::timestamptz, 'demo_payment', (j->>'reviewer_id')::uuid, (j->>'sender_id')::uuid,
        (j->>'amount_pence')::int, coalesce((j->>'amount_pence')::int, 0) - coalesce((j->>'reviewer_earn_pence')::int, 0), (j->>'reviewer_earn_pence')::int, src, sid);
      if j->>'status' = 'refunded' then
        perform ledger_add(src || ':' || sid || ':refunded', now(), 'demo_refund', (j->>'reviewer_id')::uuid, (j->>'sender_id')::uuid,
          -coalesce((j->>'amount_pence')::int, 0), -(coalesce((j->>'amount_pence')::int, 0) - coalesce((j->>'reviewer_earn_pence')::int, 0)), -coalesce((j->>'reviewer_earn_pence')::int, 0), src, sid);
      end if;
    end if;
  end if;
end $$;

-- Never let a ledger problem block a real payment: log a warning and carry on.
create or replace function public.ledger_capture()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin
    perform public.ledger_from_row(tg_table_name, to_jsonb(new));
  exception when others then
    raise warning 'money_ledger: could not record %.%: %', tg_table_name, new.id, sqlerrm;
  end;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['marketplace_orders', 'service_orders', 'orders', 'marketplace_payouts', 'backstage_payments', 'tip_sends', 'submissions'] loop
    if to_regclass('public.' || t) is not null then
      execute format('create or replace trigger grid_money_ledger after insert or update on public.%I for each row execute function public.ledger_capture()', t);
    end if;
  end loop;
end $$;

-- Copy in the history that already exists (safe to repeat: entries happen once).
do $$
declare t text; r jsonb;
begin
  foreach t in array array['marketplace_orders', 'service_orders', 'orders', 'marketplace_payouts', 'backstage_payments', 'tip_sends', 'submissions'] loop
    if to_regclass('public.' || t) is not null then
      for r in execute format('select to_jsonb(x) from public.%I x', t) loop
        begin
          perform public.ledger_from_row(t, r);
        exception when others then
          raise warning 'money_ledger backfill %: %', t, sqlerrm;
        end;
      end loop;
    end if;
  end loop;
end $$;
