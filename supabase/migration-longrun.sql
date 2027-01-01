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
-- ============================================================================
-- Incident categories: two levels, his taxonomy.
-- ----------------------------------------------------------------------------
-- A main category and its subcategories live in one table. Each row carries the
-- code that goes into the reference number and the form template that opens for
-- it, so a new category is a row, not a code change.
-- ============================================================================

create table if not exists public.incident_categories (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  name        text not null,
  parent_id   uuid references public.incident_categories (id) on delete restrict,
  template    text not null default 'generic',
  sort_order  integer not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.incident_categories is
  'The incident taxonomy: a main category (parent_id null) and its subcategories. The subcategory carries the reference code and the form template.';

grant select, insert, update, delete on public.incident_categories to authenticated;
alter table public.incident_categories enable row level security;

drop policy if exists incident_categories_read on public.incident_categories;
create policy incident_categories_read on public.incident_categories
  for select to authenticated using (true);

drop policy if exists incident_categories_write on public.incident_categories;
create policy incident_categories_write on public.incident_categories
  for insert to authenticated with check (public.is_manager());

drop policy if exists incident_categories_update on public.incident_categories;
create policy incident_categories_update on public.incident_categories
  for update to authenticated using (public.is_manager()) with check (public.is_manager());

drop trigger if exists incident_categories_touch on public.incident_categories;
create trigger incident_categories_touch before update on public.incident_categories
  for each row execute function public.touch_updated_at();

create index if not exists incident_categories_parent_idx on public.incident_categories (parent_id, sort_order);
create index if not exists incident_categories_template_idx on public.incident_categories (template);

-- The incident keeps the template in `type` (every screen already reads it) and
-- gains the two levels and the subcategory code that the reference carries.
alter table public.incidents add column if not exists category_code text;
alter table public.incidents add column if not exists sub_code text;
alter table public.incidents add column if not exists category_name text;
alter table public.incidents add column if not exists sub_name text;

-- The old seven-value list goes away: the categories table governs it now.
alter table public.incidents drop constraint if exists incidents_type_check;

-- A reference number per subcategory code per year, taken atomically.
create table if not exists public.incident_serials (
  code       text not null,
  yr         integer not null,
  last_number integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (code, yr)
);
grant select on public.incident_serials to authenticated;

create or replace function public.smao_next_incident_reference(p_code text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := upper(btrim(coalesce(p_code, 'INC')));
  v_year integer := extract(year from (now() at time zone 'Africa/Cairo'))::int;
  v_n integer;
begin
  if not public.is_staff() then
    raise exception 'only a staff member can take an incident reference' using errcode = '42501';
  end if;
  insert into public.incident_serials (code, yr, last_number)
  values (v_code, v_year, 1)
  on conflict (code, yr) do update set last_number = public.incident_serials.last_number + 1,
                                       updated_at = now()
  returning last_number into v_n;
  return v_code || '-' || v_year::text || '-' || lpad(v_n::text, 4, '0');
end $$;
grant execute on function public.smao_next_incident_reference(text) to authenticated;

-- ---------------------------------------------------------------- the seed --
-- His names, in his order. Nothing added, nothing reworded.
insert into public.incident_categories (code, name, parent_id, template, sort_order)
select v.code, v.name, p.id, v.template, v.sort_order
from (values
  -- main categories
  ('MED','Medical Case',null,'injury',10),
  ('VEH','Vehicles Incident',null,'collision',20),
  ('LCH','Lost Child Incident',null,'lostchild',30),
  ('ATK','Attack Incident',null,'attack',40),
  ('CAP','Crimes Against Persons',null,'violence',50),
  ('THF','Theft Incidents',null,'theft',60),
  ('ALM','Alarms',null,'fire',70),
  ('MCL','Mall Closure Incident',null,'closure',80),
  ('LEK','Leakage Incident',null,'utility',90),
  ('PWF','Power Failure Incident',null,'utility',100),
  ('PRD','Property Damage Incident',null,'generic',110),
  ('SUR','Surveillance System Incident',null,'generic',120),
  ('MNT','Maintenance Issues Incident',null,'generic',130)
) as v(code, name, template, sort_order)
left join public.incident_categories p on p.code = v.code
where not exists (select 1 from public.incident_categories x where x.code = v.code);

insert into public.incident_categories (code, name, parent_id, template, sort_order)
select v.code, v.name, p.id, v.template, v.sort_order
from (values
  -- Medical Case
  ('FNT','Fainting Case','MED','injury',10),
  ('INJ','Injury Case','MED','injury',20),
  ('HDI','Head Injury Case','MED','injury',30),
  ('ILN','Illness Case','MED','injury',40),
  ('DTH','Death Case','MED','injury',50),
  -- Vehicles Incident
  ('CR2','Crashed Vehicles Accident (Two Vehicles)','VEH','collision',10),
  ('DRV','Drive over Accident','VEH','collision',20),
  ('CR1','Crashed Vehicle Accident (One Vehicle)','VEH','collision',30),
  -- Lost Child Incident
  ('KID','Kidnapping Incident','LCH','lostchild',10),
  ('LST','Lost Child Incident','LCH','lostchild',20),
  -- Attack Incident
  ('BMB','Bomb Threat Incident','ATK','attack',10),
  ('PKG','Suspected Package Incident','ATK','attack',20),
  ('ARM','Arm Weapon Attack','ATK','attack',30),
  ('CSW','Cold Steel Weapon Attack','ATK','attack',40),
  ('TRR','Terror Attack','ATK','attack',50),
  -- Crimes Against Persons
  ('PAS','Physical Assault Incident','CAP','violence',10),
  ('VAS','Verbal Assault Incident','CAP','violence',20),
  ('QRL','Quarrel Incident','CAP','violence',30),
  ('PHS','Physical Harassment Incident','CAP','harassment',40),
  ('VHS','Verbal Harassment Incident','CAP','harassment',50),
  -- Theft Incidents
  ('GLF','Goods Lifting Incident','THF','theft',10),
  ('ROB','Robbery Incident','THF','theft',20),
  ('CSH','Cash Theft Incident','THF','theft',30),
  ('PCK','Pickpocket Incident','THF','theft',40),
  ('PBT','Personal Belongings Theft Incident','THF','theft',50),
  ('LIT','Lost Item','THF','theft',60),
  ('TAT','Theft Attempt Incident','THF','theft',70),
  -- Alarms
  ('FFA','False Fire Alarm','ALM','fire',10),
  ('RFI','Real Fire Incident','ALM','fire',20),
  ('PSA','Pull Station Activation Incident','ALM','fire',30),
  ('SPR','Sprinklers Activation','ALM','fire',40),
  -- Mall Closure Incident
  ('AGC','Access Gate Closure','MCL','closure',10),
  ('ENC','Entrance-Exit Closure','MCL','closure',20),
  ('PKC','Parking Closure','MCL','closure',30),
  ('UNC','Unit Closure','MCL','closure',40),
  ('MPC','Mall Partial Closure','MCL','closure',50),
  ('MTC','Mall Total Closure','MCL','closure',60),
  -- Leakage Incident
  ('WLK','Water Leakage Incident','LEK','utility',10),
  ('GLK','Gas Leakage Incident','LEK','utility',20),
  ('CLK','Chemical Leakage Incident','LEK','utility',30),
  ('DLK','Drainage Leakage-Blockage','LEK','utility',40),
  -- Power Failure Incident
  ('TPF','Total Power Failure Incident','PWF','utility',10),
  ('PPF','Partial Power Failure Incident','PWF','utility',20),
  ('ESH','Electricity Shortage Incident','PWF','utility',30),
  -- Property Damage Incident
  ('EQD','Equipment Damage Incident','PRD','generic',10),
  -- Surveillance System Incident
  ('CCD','CCTV Camera Disconnected','SUR','generic',10),
  ('CDM','CCTV Camera Damage Incident','SUR','generic',20),
  ('CSD','CCTV System Down','SUR','generic',30),
  ('ICD','ICetana System Down Incident','SUR','generic',40),
  -- Maintenance Issues Incident
  ('MIS','Maintenance Issue','MNT','generic',10)
) as v(code, name, parent_code, template, sort_order)
join public.incident_categories p on p.code = v.parent_code
where not exists (select 1 from public.incident_categories x where x.code = v.code);


-- ---------------------------------------------------------------- people
-- One registry of people, and one history per person: every incident and
-- every log entry is recorded against a person so a repeat is visible.
-- See supabase/migration-people.sql
