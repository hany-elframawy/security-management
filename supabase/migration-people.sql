-- ============================================================================
-- People, and their history.
-- ----------------------------------------------------------------------------
-- One registry of the people the system deals with: staff, tenants, visitors,
-- contractors. A person is registered once, by name and badge number, and every
-- incident and every log entry is recorded against that row. Their history is
-- then one list: every event, in order, so repeat cases are visible.
-- ============================================================================

create table if not exists public.people (
  id           uuid primary key default gen_random_uuid(),
  full_name    text not null,
  badge_no     text,
  kind         text not null default 'staff' check (kind in ('staff', 'tenant', 'visitor', 'contractor', 'other')),
  employer     text,
  phone        text,
  staff_code   text references public.manpower_people (code) on delete set null,
  notes        text,
  active       boolean not null default true,
  created_by   uuid default auth.uid(),
  created_by_name text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
comment on table public.people is
  'The registry of people: registered once by name and badge number, and reused by every incident and log entry.';

create unique index if not exists people_badge_key on public.people (lower(badge_no)) where badge_no is not null and btrim(badge_no) <> '';
create index if not exists people_name_trgm on public.people using gin (full_name gin_trgm_ops);
create index if not exists people_badge_trgm on public.people using gin (badge_no gin_trgm_ops);
create index if not exists people_staff_idx on public.people (staff_code);

grant select, insert, update on public.people to authenticated;
alter table public.people enable row level security;

drop policy if exists people_read on public.people;
create policy people_read on public.people for select to authenticated using (public.is_staff());
drop policy if exists people_write on public.people;
create policy people_write on public.people for insert to authenticated with check (public.is_staff());
drop policy if exists people_update on public.people;
create policy people_update on public.people for update to authenticated
  using (public.is_staff()) with check (public.is_staff());

drop trigger if exists people_touch on public.people;
create trigger people_touch before update on public.people
  for each row execute function public.touch_updated_at();

-- The history: one row per event, pointing at the record it came from.
create table if not exists public.person_events (
  id            uuid primary key default gen_random_uuid(),
  person_id     uuid not null references public.people (id) on delete cascade,
  kind          text not null check (kind in ('incident', 'log')),
  ref_id        uuid,
  reference     text,
  occurred_at   timestamptz not null default now(),
  category_code text,
  category_name text,
  sub_code      text,
  sub_name      text,
  title         text,
  detail        text,
  area          text,
  site          text,
  status        text,
  severity      text,
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now()
);
comment on table public.person_events is
  'One row per event against a person: every incident and every log entry, so a person has one history.';

create index if not exists person_events_person_idx on public.person_events (person_id, occurred_at desc);
create index if not exists person_events_ref_idx on public.person_events (kind, ref_id);

grant select, insert on public.person_events to authenticated;
alter table public.person_events enable row level security;

drop policy if exists person_events_read on public.person_events;
create policy person_events_read on public.person_events for select to authenticated using (public.is_staff());
drop policy if exists person_events_write on public.person_events;
create policy person_events_write on public.person_events for insert to authenticated with check (public.is_staff());

-- The record keeps the link beside the name and badge it was filed with.
alter table public.incidents add column if not exists person_id uuid references public.people (id) on delete set null;
alter table public.logbook_entries add column if not exists person_id uuid references public.people (id) on delete set null;
create index if not exists incidents_person_idx on public.incidents (person_id);
create index if not exists logbook_entries_person_idx on public.logbook_entries (person_id);

-- A person is found by name or badge, as it is typed.
create or replace function public.smao_find_people(p_q text, p_limit integer default 8)
returns table (id uuid, full_name text, badge_no text, kind text, employer text,
               events integer, last_event timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.badge_no, p.kind, p.employer,
         (select count(*)::int from public.person_events e where e.person_id = p.id),
         (select max(e.occurred_at) from public.person_events e where e.person_id = p.id)
    from public.people p
   where public.is_staff()
     and p.active
     and (btrim(coalesce(p_q, '')) = ''
          or p.full_name ilike '%' || btrim(p_q) || '%'
          or coalesce(p.badge_no, '') ilike '%' || btrim(p_q) || '%')
   order by p.full_name
   limit greatest(1, least(coalesce(p_limit, 8), 50));
$$;
grant execute on function public.smao_find_people(text, integer) to authenticated;
