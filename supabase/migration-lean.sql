-- ============================================================================
-- Lean: the KPI board, 5S, Kaizen, A3, the waste register, Gemba and standard
-- work.
-- ----------------------------------------------------------------------------
-- Two rules are enforced here, not only on the screen:
--   1. Nothing enters the section without an owner, a date and a number.
--   2. It closes only if a number improved. An item that closes with no result,
--      or with a result no better than its baseline, is refused.
-- The KPI board reads the system's own data; it is not a second place to type
-- the same figures.
-- ============================================================================

create table if not exists public.lean_kpis (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique,
  name       text not null,
  unit       text,
  direction  text not null default 'down' check (direction in ('up','down')),
  source     text,
  target     numeric,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.lean_kpi_readings (
  id         uuid primary key default gen_random_uuid(),
  kpi_id     uuid not null references public.lean_kpis(id) on delete cascade,
  on_date    date not null default (now() at time zone 'Africa/Cairo')::date,
  value      numeric not null,
  note       text,
  created_by_name text,
  created_at timestamptz not null default now(),
  constraint lean_kpi_reading_unique unique (kpi_id, on_date)
);

create table if not exists public.lean_5s (
  id           uuid primary key default gen_random_uuid(),
  zone         text not null,
  week_start   date not null,
  auditor_name text,
  sort         integer check (sort between 0 and 5),
  set_in_order integer check (set_in_order between 0 and 5),
  shine        integer check (shine between 0 and 5),
  standardise  integer check (standardise between 0 and 5),
  sustain      integer check (sustain between 0 and 5),
  total        integer generated always as
               (coalesce(sort,0)+coalesce(set_in_order,0)+coalesce(shine,0)+coalesce(standardise,0)+coalesce(sustain,0)) stored,
  worst_point  text,
  action_owner text,
  action_due   date,
  created_by_name text,
  created_at   timestamptz not null default now(),
  constraint lean_5s_unique unique (zone, week_start)
);

create table if not exists public.lean_items (
  id           uuid primary key default gen_random_uuid(),
  kind         text not null check (kind in ('kaizen','a3','waste','gemba','standard')),
  title        text not null,
  detail       text,
  zone         text,
  owner_name   text not null,
  due_on       date not null,
  baseline_value numeric,
  target_value numeric,
  result_value numeric,
  unit         text,
  direction    text not null default 'down' check (direction in ('up','down')),
  cost         numeric(14,2),
  status       text not null default 'open' check (status in ('open','improved','closed','dropped')),
  closed_on    date,
  created_by_name text,
  created_at   timestamptz not null default now()
);

/* An item enters with an owner, a date and a number. */
create or replace function public.lean_item_guard() returns trigger
language plpgsql as $$
begin
  if coalesce(new.owner_name, '') = '' then
    raise exception 'Nothing enters Lean without an owner.';
  end if;
  if new.due_on is null then
    raise exception 'Nothing enters Lean without a date.';
  end if;
  if new.baseline_value is null and new.target_value is null then
    raise exception 'Nothing enters Lean without a number: give the baseline or the target.';
  end if;
  if new.status in ('improved', 'closed') then
    if new.result_value is null then
      raise exception 'It closes only with a result: record the number after the change.';
    end if;
    if new.baseline_value is not null then
      if new.direction = 'down' and new.result_value >= new.baseline_value then
        raise exception 'The number did not improve: % before, % after, and this one must come down.',
          new.baseline_value, new.result_value;
      end if;
      if new.direction = 'up' and new.result_value <= new.baseline_value then
        raise exception 'The number did not improve: % before, % after, and this one must go up.',
          new.baseline_value, new.result_value;
      end if;
    end if;
    new.closed_on := coalesce(new.closed_on, (now() at time zone 'Africa/Cairo')::date);
  end if;
  return new;
end $$;
drop trigger if exists lean_item_guard on public.lean_items;
create trigger lean_item_guard before insert or update on public.lean_items
  for each row execute function public.lean_item_guard();

insert into public.lean_kpis (code, name, unit, direction, source, target) values
  ('KPI-INC', 'Incidents per 1,000 hours', 'per 1,000 h', 'down', 'Security incident reports', 0),
  ('KPI-PAT', 'Patrol completion', '%', 'up', 'Shift logbook', 95),
  ('KPI-RES', 'Response time', 'minutes', 'down', 'Security incident reports', 5),
  ('KPI-ATT', 'Attendance rate', '%', 'up', 'Attendance', 98),
  ('KPI-OVT', 'Overtime hours', 'hours', 'down', 'Attendance', 0),
  ('KPI-STK', 'Stock-outs', 'items', 'down', 'Store stock', 0),
  ('KPI-ACT', 'Overdue actions', 'actions', 'down', 'Audits and risk actions', 0)
on conflict (code) do nothing;

do $$
declare t text;
begin
  foreach t in array array['lean_kpis','lean_kpi_readings','lean_5s','lean_items']
  loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('alter table public.%I disable row level security', t);
  end loop;
end $$;
