-- ============================================================================
-- Security management all in one — running it for years
-- Project: security-management (ref ddgmoogyaktqewgkdptt, eu-central-1)
-- ----------------------------------------------------------------------------
-- Three things, all additive. Nothing here deletes a row or invents a value:
--   1. The shift vocabulary is one vocabulary: AM, PM, NIGHT.
--   2. The registers that had no date get the date they actually need, so the
--      60-day list can carry them. Existing rows stay empty, not guessed.
--   3. An inspection register of its own, and the indexes the daily screens
--      and the yearly search need once the tables hold years of rows.
-- ============================================================================

-- ---------------------------------------------------------- 1. the shift ----
-- The normalise trigger rewrote the code the app sends into a word the check
-- constraint forbids ('NIGHT' -> 'night'), so every handover task was refused
-- with handover_tasks_origin_shift_check, whatever shift was sent. The
-- function now answers in the one vocabulary the system uses everywhere.
create or replace function public.handover_shift_key(v text)
returns text language sql immutable as $$
  select case lower(btrim(coalesce(v, '')))
    when 'am' then 'AM' when 'morning' then 'AM'
    when 'pm' then 'PM' when 'evening' then 'PM'
    when 'night' then 'NIGHT' when 'overnight' then 'NIGHT'
    else upper(btrim(coalesce(v, ''))) end
$$;

-- ------------------------------------------------- 2. the missing dates ----
-- A permission expires. The date is empty until someone records it; no date
-- is invented for a row that never carried one.
alter table public.permissions add column if not exists expiry_date date;
comment on column public.permissions.expiry_date is
  'The date the permission expires. Null means nobody has recorded a date yet.';

-- A key record carries the next inspection or service of its layout.
alter table public.keys_register add column if not exists next_service_date date;
comment on column public.keys_register.next_service_date is
  'The next inspection or service due for this key layout. Null means none recorded.';

-- ------------------------------------------ 3. the inspection register ----
create table if not exists public.inspections (
  id               uuid primary key default gen_random_uuid(),
  inspection_date  date not null,
  next_due         date,
  area             text,
  subject          text not null,
  kind             text,
  inspector        text,
  result           text not null default 'ok' check (result in ('ok', 'actions', 'fail')),
  findings         text,
  actions          text,
  created_by       uuid default auth.uid(),
  created_by_name  text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
comment on table public.inspections is
  'Every inspection carried out on site, with the date it was done and the date the next one is due.';

grant select, insert, update, delete on public.inspections to authenticated;
alter table public.inspections enable row level security;

drop policy if exists inspections_read on public.inspections;
create policy inspections_read on public.inspections
  for select to authenticated using (public.is_staff());

drop policy if exists inspections_write on public.inspections;
create policy inspections_write on public.inspections
  for insert to authenticated with check (public.is_staff() and created_by = auth.uid());

drop policy if exists inspections_update on public.inspections;
create policy inspections_update on public.inspections
  for update to authenticated using (public.is_manager() or created_by = auth.uid())
  with check (public.is_manager() or created_by = auth.uid());

drop policy if exists inspections_delete on public.inspections;
create policy inspections_delete on public.inspections
  for delete to authenticated using (public.is_admin());

drop trigger if exists inspections_touch on public.inspections;
create trigger inspections_touch before update on public.inspections
  for each row execute function public.touch_updated_at();

-- ------------------------------------------- 4. holding up over years ----
-- The lists page and search on the server, so these are the orders they ask
-- for and the columns the text search reads.
create index if not exists inspections_due_idx  on public.inspections (next_due);
create index if not exists inspections_date_idx on public.inspections (inspection_date desc);
create index if not exists permissions_expiry_idx on public.permissions (expiry_date);
create index if not exists keys_service_idx on public.keys_register (next_service_date);
create index if not exists incidents_reported_idx on public.incidents (reported_at desc);
create index if not exists incidents_status_reported_idx on public.incidents (status, reported_at desc);
create index if not exists logbooks_day_idx on public.logbooks (day_date desc, shift_code);
create index if not exists handover_tasks_status_deadline_idx on public.handover_tasks (status, deadline_date);
create index if not exists people_status_idx on public.manpower_people (status, family_name);

create extension if not exists pg_trgm;
create index if not exists incidents_summary_trgm on public.incidents using gin (summary gin_trgm_ops);
create index if not exists incidents_reference_trgm on public.incidents using gin (reference gin_trgm_ops);
create index if not exists permissions_holder_trgm on public.permissions using gin (holder gin_trgm_ops);
create index if not exists keys_serial_trgm on public.keys_register using gin (serial gin_trgm_ops);
create index if not exists keys_layout_trgm on public.keys_register using gin (layout gin_trgm_ops);
create index if not exists people_name_trgm on public.manpower_people using gin ((coalesce(first_name,'') || ' ' || coalesce(middle_name,'') || ' ' || coalesce(family_name,'')) gin_trgm_ops);
create index if not exists inspections_subject_trgm on public.inspections using gin (subject gin_trgm_ops);
-- One place that counts the incident register: the dashboard and the review
-- queue read these figures instead of counting a truncated list in the browser.
create or replace function public.smao_incident_counts()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with base as (
    select * from public.incidents where public.is_staff()
  ), months as (
    select to_char(d, 'YYYY-MM') as key,
           (select count(*) from base b
             where to_char((b.reported_at at time zone 'Africa/Cairo'), 'YYYY-MM') = to_char(d, 'YYYY-MM')) as n
      from generate_series(
             date_trunc('month', (now() at time zone 'Africa/Cairo')) - interval '11 months',
             date_trunc('month', (now() at time zone 'Africa/Cairo')),
             interval '1 month') d
  )
  select jsonb_build_object(
    'total',      (select count(*) from base),
    'open',       (select count(*) from base where status <> 'closed'),
    'closed',     (select count(*) from base where status = 'closed'),
    'by_type',    (select coalesce(jsonb_object_agg(t.type, t.n), '{}'::jsonb)
                     from (select type, count(*) n from base group by type) t),
    'this_month', (select count(*) from base
                    where to_char((reported_at at time zone 'Africa/Cairo'), 'YYYY-MM')
                        = to_char((now() at time zone 'Africa/Cairo'), 'YYYY-MM')),
    'last_30',    (select count(*) from base where reported_at >= now() - interval '30 days'),
    'months',     (select coalesce(jsonb_agg(jsonb_build_object('key', key, 'count', n) order by key), '[]'::jsonb)
                     from months)
  );
$$;
grant execute on function public.smao_incident_counts() to authenticated;
-- (appended)
