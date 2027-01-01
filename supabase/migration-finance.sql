-- ============================================================================
-- Business and assets: the business case, the project budget and the equipment
-- register.
-- ----------------------------------------------------------------------------
-- The chain runs both ways and the database holds it together:
--   a business case that is funded creates its budget lines;
--   a budget line carries the equipment it still has to buy;
--   a bought item lands in the register, against its line and its case, and
--   every item keeps its movement history.
-- ============================================================================

/* ------------------------------------------------------------ business cases */
create sequence if not exists public.business_case_seq;

create or replace function public.business_case_number() returns text
language sql volatile as $$
  select 'BC-' || to_char(now() at time zone 'Africa/Cairo', 'YYYY') || '-' ||
         lpad(nextval('public.business_case_seq')::text, 3, '0')
$$;

create table if not exists public.business_cases (
  id             uuid primary key default gen_random_uuid(),
  number         text unique,
  title          text not null,
  area           text,
  owner_name     text,
  problem        text,
  recommendation text,
  return_note    text,
  payback_months integer,
  capex          numeric(14,2) not null default 0,
  opex           numeric(14,2) not null default 0,
  status         text not null default 'draft'
                 check (status in ('draft','submitted','operations_manager','executive_director','funded','rejected')),
  sig1_by        text, sig1_at timestamptz,
  sig2_by        text, sig2_at timestamptz,
  funded_at      timestamptz,
  rejected_by    text, rejected_at timestamptz, rejected_reason text,
  created_by_name text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table if not exists public.business_case_options (
  id          uuid primary key default gen_random_uuid(),
  case_id     uuid not null references public.business_cases(id) on delete cascade,
  position    integer not null default 1,
  label       text not null,
  detail      text,
  do_nothing  boolean not null default false,
  cost        numeric(14,2) not null default 0,
  created_at  timestamptz not null default now()
);

create table if not exists public.business_case_risks (
  id          uuid primary key default gen_random_uuid(),
  case_id     uuid not null references public.business_cases(id) on delete cascade,
  position    integer not null default 1,
  risk        text not null,
  likelihood  integer not null default 1 check (likelihood between 1 and 5),
  impact      integer not null default 1 check (impact between 1 and 5),
  score       integer generated always as (likelihood * impact) stored,
  after_score integer check (after_score between 1 and 25),
  created_at  timestamptz not null default now()
);

/* --------------------------------------------------------------- the budget */
alter table public.budget_lines add column if not exists kind text not null default 'opex';
alter table public.budget_lines add column if not exists case_id uuid references public.business_cases(id) on delete set null;
alter table public.budget_lines add column if not exists note text;
alter table public.budget_lines add column if not exists created_at timestamptz not null default now();

create sequence if not exists public.budget_line_seq;

create or replace function public.budget_line_code(p_kind text) returns text
language sql volatile as $$
  select (case when p_kind = 'capex' then 'CAP-' else 'OPX-' end) ||
         to_char(now() at time zone 'Africa/Cairo', 'YY') || '-' ||
         lpad(nextval('public.budget_line_seq')::text, 3, '0')
$$;

create table if not exists public.equipment_planned (
  id             uuid primary key default gen_random_uuid(),
  budget_line_id uuid not null references public.budget_lines(id) on delete cascade,
  description    text not null,
  qty            numeric not null default 1,
  unit_value     numeric(14,2) not null default 0,
  status         text not null default 'to_procure' check (status in ('to_procure','ordered','bought')),
  equipment_id   uuid,
  created_at     timestamptz not null default now()
);

/* ------------------------------------------------------ the equipment register */
create sequence if not exists public.equipment_seq;

create or replace function public.equipment_code() returns text
language sql volatile as $$
  select 'EQ-' || lpad(nextval('public.equipment_seq')::text, 4, '0')
$$;

create table if not exists public.equipment (
  id             uuid primary key default gen_random_uuid(),
  code           text unique,
  description    text not null,
  serial         text,
  qty            numeric not null default 1,
  location       text,
  held_by_person_id uuid references public.people(id) on delete set null,
  held_by_name   text,
  state          text not null default 'in_store'
                 check (state in ('in_store','in_use','damaged','written_off','returned')),
  bought_on      date,
  warranty_to    date,
  value          numeric(14,2) not null default 0,
  budget_line_id uuid references public.budget_lines(id) on delete set null,
  case_id        uuid references public.business_cases(id) on delete set null,
  planned_id     uuid references public.equipment_planned(id) on delete set null,
  note           text,
  created_by_name text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table if not exists public.equipment_moves (
  id           uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references public.equipment(id) on delete cascade,
  kind         text not null check (kind in ('bought','received','issued','fitted','returned','warranty','written_off','moved')),
  on_date      date not null default (now() at time zone 'Africa/Cairo')::date,
  person_name  text,
  note         text,
  created_by_name text,
  created_at   timestamptz not null default now()
);

/* ------------------------------------------------------------------ triggers */
create or replace function public.business_cases_number() returns trigger
language plpgsql as $$
begin
  if new.number is null or new.number = '' then new.number := public.business_case_number(); end if;
  return new;
end $$;
drop trigger if exists business_cases_number on public.business_cases;
create trigger business_cases_number before insert on public.business_cases
  for each row execute function public.business_cases_number();

create or replace function public.equipment_code_trg() returns trigger
language plpgsql as $$
begin
  if new.code is null or new.code = '' then new.code := public.equipment_code(); end if;
  return new;
end $$;
drop trigger if exists equipment_code_trg on public.equipment;
create trigger equipment_code_trg before insert on public.equipment
  for each row execute function public.equipment_code_trg();

/* A case is funded only with both signatures on it. */
create or replace function public.business_case_fund_guard() returns trigger
language plpgsql as $$
begin
  if new.status = 'funded' and coalesce(old.status, '') <> 'funded' then
    if coalesce(new.sig1_by, '') = '' or coalesce(new.sig2_by, '') = '' then
      raise exception 'A case is funded only after the Operations Manager and the Executive Director have both signed it.';
    end if;
    new.funded_at := coalesce(new.funded_at, now());
  end if;
  return new;
end $$;
drop trigger if exists business_case_fund_guard on public.business_cases;
create trigger business_case_fund_guard before update on public.business_cases
  for each row execute function public.business_case_fund_guard();

/* Funding the case writes its budget lines, once. */
create or replace function public.business_case_lines() returns trigger
language plpgsql as $$
begin
  if new.status = 'funded' and coalesce(old.status, '') <> 'funded' then
    if coalesce(new.capex, 0) > 0 and not exists (
        select 1 from public.budget_lines where case_id = new.id and kind = 'capex') then
      insert into public.budget_lines (code, name, planned, kind, case_id, note)
      values (public.budget_line_code('capex'), new.title || ' · capital', new.capex, 'capex', new.id,
              'Created by ' || coalesce(new.number, 'the case') || ' when it was funded');
    end if;
    if coalesce(new.opex, 0) > 0 and not exists (
        select 1 from public.budget_lines where case_id = new.id and kind = 'opex') then
      insert into public.budget_lines (code, name, planned, kind, case_id, note)
      values (public.budget_line_code('opex'), new.title || ' · running cost', new.opex, 'opex', new.id,
              'Created by ' || coalesce(new.number, 'the case') || ' when it was funded');
    end if;
  end if;
  return new;
end $$;
drop trigger if exists business_case_lines on public.business_cases;
create trigger business_case_lines after update on public.business_cases
  for each row execute function public.business_case_lines();

/* An item that arrives writes its first two movements by itself. */
create or replace function public.equipment_first_moves() returns trigger
language plpgsql as $$
begin
  insert into public.equipment_moves (equipment_id, kind, on_date, person_name, note, created_by_name)
  values (new.id, 'bought', coalesce(new.bought_on, current_date), new.created_by_name,
          'Bought against ' || coalesce((select code from public.budget_lines where id = new.budget_line_id), 'no budget line'), new.created_by_name);
  insert into public.equipment_moves (equipment_id, kind, on_date, person_name, note, created_by_name)
  values (new.id, 'received', coalesce(new.bought_on, current_date), new.created_by_name, 'Received into store', new.created_by_name);
  return new;
end $$;
drop trigger if exists equipment_first_moves on public.equipment;
create trigger equipment_first_moves after insert on public.equipment
  for each row execute function public.equipment_first_moves();

/* ---------------------------------------------------------------- access */
do $$
declare t text;
begin
  foreach t in array array['business_cases','business_case_options','business_case_risks',
                           'equipment_planned','equipment','equipment_moves']
  loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
grant select, insert, update, delete on public.budget_lines to authenticated;
grant usage, select on sequence public.business_case_seq to authenticated;
grant usage, select on sequence public.budget_line_seq to authenticated;
grant usage, select on sequence public.equipment_seq to authenticated;
grant execute on function public.budget_line_code(text) to authenticated;

/* The section is closed by the sign-in and the role menu, not by row level
   security: the same posture as the rest of the workspace tables. */
alter table public.business_cases disable row level security;
alter table public.business_case_options disable row level security;
alter table public.business_case_risks disable row level security;
alter table public.equipment_planned disable row level security;
alter table public.equipment disable row level security;
alter table public.equipment_moves disable row level security;
alter table public.budget_lines disable row level security;
