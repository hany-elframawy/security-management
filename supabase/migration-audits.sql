-- ============================================================================
-- Audits: the plan, the checklists, the audits themselves, the findings and the
-- corrective actions.
-- ----------------------------------------------------------------------------
-- Four rules are enforced here, not only on the screen:
--   1. The audit does not repeat the inspection. Every checklist item names the
--      record it verifies, and reads it rather than re-doing it.
--   2. The monthly assignment is made by the database at the start of the month,
--      from the standing rules, so it does not depend on anyone remembering.
--   3. A finding that repeats across two audits escalates by itself: it is not a
--      new observation, it is something that is not being fixed.
--   4. An audit ends in findings, each with an owner, a date and a re-check. An
--      audit cannot close while a finding has no action, and an action cannot be
--      called verified without a re-check date and a name.
-- ============================================================================

create table if not exists public.audit_checklists (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  name        text not null,
  area        text not null default 'All sections',
  note        text,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

create table if not exists public.audit_checklist_items (
  id           uuid primary key default gen_random_uuid(),
  checklist_id uuid not null references public.audit_checklists(id) on delete cascade,
  section      text not null,
  position     integer not null default 1,
  item         text not null,
  verifies     text,
  source_key   text,
  source_link  text,
  created_at   timestamptz not null default now()
);
create index if not exists audit_items_checklist on public.audit_checklist_items(checklist_id, position);

create table if not exists public.audit_assignment_rules (
  id            uuid primary key default gen_random_uuid(),
  area          text not null,
  checklist_id  uuid not null references public.audit_checklists(id) on delete cascade,
  auditor_name  text not null,
  active        boolean not null default true,
  created_at    timestamptz not null default now()
);

create table if not exists public.audit_plan (
  id           uuid primary key default gen_random_uuid(),
  year         integer not null,
  month        integer not null check (month between 1 and 12),
  area         text not null,
  checklist_id uuid references public.audit_checklists(id) on delete set null,
  auditor_name text not null,
  status       text not null default 'assigned' check (status in ('assigned','done','missed')),
  audit_id     uuid,
  created_at   timestamptz not null default now(),
  constraint audit_plan_unique unique (year, month, area, checklist_id)
);

create sequence if not exists public.audit_seq;

create or replace function public.audit_number() returns text
language sql volatile as $$
  select 'AUD-' || to_char(now() at time zone 'Africa/Cairo', 'YYYY') || '-' ||
         lpad(nextval('public.audit_seq')::text, 4, '0')
$$;

create table if not exists public.audit_audits (
  id              uuid primary key default gen_random_uuid(),
  number          text unique,
  audit_date      date not null default (now() at time zone 'Africa/Cairo')::date,
  auditor_name    text,
  area            text,
  zone            text,
  checklist_id    uuid references public.audit_checklists(id) on delete set null,
  plan_id         uuid references public.audit_plan(id) on delete set null,
  status          text not null default 'open' check (status in ('open','closed')),
  score           numeric,
  items_pass      integer not null default 0,
  items_fail      integer not null default 0,
  items_na        integer not null default 0,
  summary         text,
  created_by_name text,
  created_at      timestamptz not null default now(),
  closed_at       timestamptz
);

create table if not exists public.audit_results (
  id         uuid primary key default gen_random_uuid(),
  audit_id   uuid not null references public.audit_audits(id) on delete cascade,
  item_id    uuid not null references public.audit_checklist_items(id) on delete cascade,
  result     text not null check (result in ('pass','fail','na')),
  evidence   text,
  created_at timestamptz not null default now(),
  constraint audit_result_unique unique (audit_id, item_id)
);

create table if not exists public.audit_findings (
  id             uuid primary key default gen_random_uuid(),
  audit_id       uuid not null references public.audit_audits(id) on delete cascade,
  item_id        uuid references public.audit_checklist_items(id) on delete set null,
  item_text      text,
  severity       text not null default 'minor' check (severity in ('critical','major','minor','observation')),
  description    text not null,
  evidence       text,
  repeated       boolean not null default false,
  escalated_from text,
  status         text not null default 'open' check (status in ('open','closed')),
  created_at     timestamptz not null default now()
);

create table if not exists public.audit_actions (
  id           uuid primary key default gen_random_uuid(),
  finding_id   uuid not null references public.audit_findings(id) on delete cascade,
  audit_id     uuid references public.audit_audits(id) on delete set null,
  action       text not null,
  owner_name   text not null,
  due_on       date not null,
  status       text not null default 'open' check (status in ('open','done','verified')),
  recheck_on   date,
  recheck_by   text,
  recheck_note text,
  closed_at    timestamptz,
  created_at   timestamptz not null default now()
);

/* ---------------------------------------------------------------- numbering */
create or replace function public.audit_audits_number() returns trigger
language plpgsql as $$
begin
  if new.number is null or new.number = '' then new.number := public.audit_number(); end if;
  return new;
end $$;
drop trigger if exists audit_audits_number on public.audit_audits;
create trigger audit_audits_number before insert on public.audit_audits
  for each row execute function public.audit_audits_number();

/* ------------------------------------------------------------------- score */
create or replace function public.audit_recount(p_audit uuid) returns void
language plpgsql as $$
declare p integer; f integer; n integer;
begin
  select count(*) filter (where result = 'pass'),
         count(*) filter (where result = 'fail'),
         count(*) filter (where result = 'na')
    into p, f, n
    from public.audit_results where audit_id = p_audit;
  update public.audit_audits
     set items_pass = p, items_fail = f, items_na = n,
         score = case when (p + f) = 0 then null else round((p::numeric * 100) / (p + f), 1) end
   where id = p_audit;
end $$;

create or replace function public.audit_results_score() returns trigger
language plpgsql as $$
begin
  perform public.audit_recount(coalesce(new.audit_id, old.audit_id));
  return new;
end $$;
drop trigger if exists audit_results_score on public.audit_results;
create trigger audit_results_score after insert or update or delete on public.audit_results
  for each row execute function public.audit_results_score();

/* ------------------------------------------------------- repeat escalates */
create or replace function public.audit_finding_repeat() returns trigger
language plpgsql as $$
declare prior text;
begin
  if new.item_id is null then return new; end if;
  select severity into prior
    from public.audit_findings
   where item_id = new.item_id and audit_id <> new.audit_id
   order by created_at desc limit 1;
  if prior is not null then
    new.repeated := true;
    new.escalated_from := prior;
    new.severity := case new.severity
      when 'observation' then 'minor'
      when 'minor' then 'major'
      when 'major' then 'critical'
      else 'critical' end;
  end if;
  return new;
end $$;
drop trigger if exists audit_finding_repeat on public.audit_findings;
create trigger audit_finding_repeat before insert on public.audit_findings
  for each row execute function public.audit_finding_repeat();

/* -------------------------------------------- a re-check closes the action */
create or replace function public.audit_action_guard() returns trigger
language plpgsql as $$
begin
  if new.status = 'verified' then
    if new.recheck_on is null or coalesce(new.recheck_by, '') = '' then
      raise exception 'An action is verified only after a re-check: give the date and who checked it.';
    end if;
    if new.closed_at is null then new.closed_at := now(); end if;
  end if;
  return new;
end $$;
drop trigger if exists audit_action_guard on public.audit_actions;
create trigger audit_action_guard before insert or update on public.audit_actions
  for each row execute function public.audit_action_guard();

/* --------------------------------------- an audit closes only with actions */
create or replace function public.audit_close_guard() returns trigger
language plpgsql as $$
declare n integer;
begin
  if new.status = 'closed' and coalesce(old.status, 'open') <> 'closed' then
    select count(*) into n
      from public.audit_findings f
     where f.audit_id = new.id
       and not exists (select 1 from public.audit_actions a
                        where a.finding_id = f.id and coalesce(a.owner_name, '') <> '' and a.due_on is not null);
    if n > 0 then
      raise exception 'This audit ends in findings, not in a percentage: % finding(s) still have no owner and no date.', n;
    end if;
    new.closed_at := coalesce(new.closed_at, now());
  end if;
  return new;
end $$;
drop trigger if exists audit_close_guard on public.audit_audits;
create trigger audit_close_guard before update on public.audit_audits
  for each row execute function public.audit_close_guard();

/* --------------------------------------------- the monthly assignment runs */
create or replace function public.audit_assign_month(p_year integer, p_month integer) returns integer
language plpgsql as $$
declare made integer := 0;
begin
  insert into public.audit_plan (year, month, area, checklist_id, auditor_name)
  select p_year, p_month, r.area, r.checklist_id, r.auditor_name
    from public.audit_assignment_rules r
   where r.active
  on conflict (year, month, area, checklist_id) do nothing;
  get diagnostics made = row_count;
  return made;
end $$;

/* Called when the section opens: fills in every month of this year up to today,
   so a month nobody opened the app does not silently lose its audit. */
create or replace function public.audit_assign_through() returns integer
language plpgsql as $$
declare d date := (now() at time zone 'Africa/Cairo')::date;
        m integer := 1; made integer := 0;
begin
  while m <= extract(month from d)::integer loop
    made := made + public.audit_assign_month(extract(year from d)::integer, m);
    m := m + 1;
  end loop;
  return made;
end $$;

/* ---------------------------------------------------------------- seeds */
insert into public.audit_checklists (code, name, area, note) values
  ('AUD-SEC-01', 'Daily records and controls', 'All sections',
   'Reads the records the site already keeps. It asks whether they exist, whether they are complete, and whether they are changing anything.'),
  ('AUD-PPL-01', 'People records', 'People management',
   'Reads the roster, the certificates, the training and the leavers. It does not interview anyone twice.'),
  ('AUD-SUP-01', 'Supply and store', 'Supply and store',
   'Reads the requests, the receipts and the issued kit. It does not count the store again.')
on conflict (code) do nothing;

insert into public.audit_checklist_items (checklist_id, section, position, item, verifies, source_key, source_link)
select c.id, v.section, v.position, v.item, v.verifies, v.source_key, v.source_link
from public.audit_checklists c,
(values
  ('Daily records', 1, 'Every shift in the month has a logbook entry with a named supervisor.', 'Shift logbook', 'logbook', '#/logbook'),
  ('Daily records', 2, 'Each handover names what the incoming shift has to follow up.', 'Shift handover', 'handover', '#/handover'),
  ('Daily records', 3, 'Every incident in the month carries a type, a zone, a time and a named person.', 'Security incident reports', 'incidents', '#/incidents'),
  ('Daily records', 4, 'Near misses are recorded, and each one became an action or a risk entry.', 'Near misses', 'near_miss', '#/risk/near_miss'),
  ('Daily records', 5, 'Inspections were done at the set frequency, and every failed item has an action.', 'Inspections', 'inspections', '#/inspections'),
  ('Controls', 6, 'Every key movement is recorded against a person, and every key is accounted for.', 'Keys Management', 'keys', '#/keys'),
  ('Controls', 7, 'The number of overdue risk actions has not gone up since the last audit.', 'Risk Actions', 'risk_actions', '#/risk/risk_action'),
  ('Controls', 8, 'Every item below its minimum on the store shelf has an open request.', 'Store stock', 'stock', '#/supply/stock'),
  ('Follow-up', 9, '5S records are complete for every week, and the zone score is improving.', '5S audits, in Lean', 'lean', '#/lean/5s'),
  ('Follow-up', 10, 'Every finding from the previous audit has an owner, a date and a re-check.', 'Corrective actions', 'actions', '#/audits/actions')
) as v(section, position, item, verifies, source_key, source_link)
where c.code = 'AUD-SEC-01'
  and not exists (select 1 from public.audit_checklist_items i where i.checklist_id = c.id and i.position = v.position);

insert into public.audit_checklist_items (checklist_id, section, position, item, verifies, source_key, source_link)
select c.id, v.section, v.position, v.item, v.verifies, v.source_key, v.source_link
from public.audit_checklists c,
(values
  ('Roster and time', 1, 'Attendance is recorded for every rostered shift, with no silent gaps.', 'Daily roster and attendance', 'roster', '#/roster'),
  ('Roster and time', 2, 'Overtime is approved before it is worked, and stays inside the limit.', 'Attendance', 'attendance', '#/attendance'),
  ('Competence', 3, 'No certificate in the register has expired without a renewal or a stand-down.', 'Training and certificates', 'certs', '#/people'),
  ('Competence', 4, 'Every person on site has the induction and the training their role needs.', 'People and their history', 'training', '#/people'),
  ('Joining and leaving', 5, 'A leaver''s kit is returned or written off, and access is removed.', 'Issued to staff and Users & accounts', 'issued', '#/supply/issued'),
  ('Joining and leaving', 6, 'Every person has an emergency contact on file.', 'People and their history', 'people', '#/people')
) as v(section, position, item, verifies, source_key, source_link)
where c.code = 'AUD-PPL-01'
  and not exists (select 1 from public.audit_checklist_items i where i.checklist_id = c.id and i.position = v.position);

insert into public.audit_checklist_items (checklist_id, section, position, item, verifies, source_key, source_link)
select c.id, v.section, v.position, v.item, v.verifies, v.source_key, v.source_link
from public.audit_checklists c,
(values
  ('Asking and approving', 1, 'Every request was approved before it went to HQ, and none sits outside a budget line.', 'Supply requests', 'supply_requests', '#/supply/requests'),
  ('Receiving', 2, 'Every receipt is posted line by line, and a shortage is still outstanding on its request.', 'Receipts', 'receipts', '#/supply/receipts'),
  ('What people hold', 3, 'Every issued item names a person, and what a leaver held came back.', 'Issued to staff', 'issued', '#/supply/issued')
) as v(section, position, item, verifies, source_key, source_link)
where c.code = 'AUD-SUP-01'
  and not exists (select 1 from public.audit_checklist_items i where i.checklist_id = c.id and i.position = v.position);

insert into public.audit_assignment_rules (area, checklist_id, auditor_name)
select v.area, c.id, v.auditor
from public.audit_checklists c,
(values
  ('All sections', 'AUD-SEC-01', 'Hany Elframawy'),
  ('People management', 'AUD-PPL-01', 'Hany Elframawy'),
  ('Supply and store', 'AUD-SUP-01', 'Ahmed Samir')
) as v(area, code, auditor)
where c.code = v.code
  and not exists (select 1 from public.audit_assignment_rules r where r.area = v.area and r.checklist_id = c.id);

alter table public.audit_checklists disable row level security;
alter table public.audit_checklist_items disable row level security;
alter table public.audit_assignment_rules disable row level security;
alter table public.audit_plan disable row level security;
alter table public.audit_audits disable row level security;
alter table public.audit_results disable row level security;
alter table public.audit_findings disable row level security;
alter table public.audit_actions disable row level security;

/* ---------------------------------------------------------------- access */
do $$
declare t text;
begin
  foreach t in array array['audit_checklists','audit_checklist_items','audit_assignment_rules',
                           'audit_plan','audit_audits','audit_results','audit_findings','audit_actions']
  loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
grant usage, select on sequence public.audit_seq to authenticated;
grant execute on function public.audit_assign_month(integer, integer) to authenticated;
grant execute on function public.audit_assign_through() to authenticated;
