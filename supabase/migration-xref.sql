-- ============================================================================
-- The five cross-references that were only free text.
-- ----------------------------------------------------------------------------
--   1. an incident points at a zone        incidents.location      -> locations
--   2. a permit points at a holder         permissions.holder      -> people
--   3. a key points at a zone              keys_register.layout    -> locations
--   4. an inspection points at a zone      inspections.area        -> locations
--   5. a handover points at a shift        handover_tasks.origin_shift,
--                                          handover_tasks.responsible_shift -> shifts
-- The typed name stays, because it is what the paper copy says and what an old
-- record must keep. The reference beside it is what makes the link real: it is
-- resolved by the database on every insert and update, and every existing row is
-- resolved once here.
-- ============================================================================

alter table public.incidents      add column if not exists location_id text references public.locations(id) on delete set null;
alter table public.permissions    add column if not exists holder_person_id uuid references public.people(id) on delete set null;
alter table public.keys_register  add column if not exists location_id text references public.locations(id) on delete set null;
alter table public.inspections    add column if not exists zone_id text references public.locations(id) on delete set null;
alter table public.handover_tasks add column if not exists origin_shift_id text;
alter table public.handover_tasks add column if not exists responsible_shift_id text;

/* shifts are keyed by their code, not by a uuid, so the two handover columns
   point at shifts.code. */
alter table public.handover_tasks drop constraint if exists handover_tasks_origin_shift_id_fkey;
alter table public.handover_tasks drop constraint if exists handover_tasks_responsible_shift_id_fkey;
alter table public.handover_tasks
  add constraint handover_tasks_origin_shift_id_fkey
  foreign key (origin_shift_id) references public.shifts(code) on update cascade on delete set null;
alter table public.handover_tasks
  add constraint handover_tasks_responsible_shift_id_fkey
  foreign key (responsible_shift_id) references public.shifts(code) on update cascade on delete set null;

/* One resolver per link. Each runs before the row is written, so the reference
   is set even when the screen only sent the name. */
create or replace function public.xref_incident_zone() returns trigger
language plpgsql as $$
begin
  if coalesce(new.location, '') <> '' then
    select id into new.location_id from public.locations
     where lower(trim(name)) = lower(trim(new.location)) limit 1;
  end if;
  return new;
end $$;
drop trigger if exists xref_incident_zone on public.incidents;
create trigger xref_incident_zone before insert or update of location on public.incidents
  for each row execute function public.xref_incident_zone();

create or replace function public.xref_permission_holder() returns trigger
language plpgsql as $$
begin
  if coalesce(new.holder, '') <> '' then
    select id into new.holder_person_id from public.people
     where lower(trim(full_name)) = lower(trim(new.holder)) limit 1;
  end if;
  return new;
end $$;
drop trigger if exists xref_permission_holder on public.permissions;
create trigger xref_permission_holder before insert or update of holder on public.permissions
  for each row execute function public.xref_permission_holder();

create or replace function public.xref_key_zone() returns trigger
language plpgsql as $$
begin
  if coalesce(new.layout, '') <> '' then
    select id into new.location_id from public.locations
     where lower(trim(name)) = lower(trim(new.layout)) limit 1;
  end if;
  return new;
end $$;
drop trigger if exists xref_key_zone on public.keys_register;
create trigger xref_key_zone before insert or update of layout on public.keys_register
  for each row execute function public.xref_key_zone();

create or replace function public.xref_inspection_zone() returns trigger
language plpgsql as $$
begin
  if coalesce(new.area, '') <> '' then
    select id into new.zone_id from public.locations
     where lower(trim(name)) = lower(trim(new.area)) limit 1;
  end if;
  return new;
end $$;
drop trigger if exists xref_inspection_zone on public.inspections;
create trigger xref_inspection_zone before insert or update of area on public.inspections
  for each row execute function public.xref_inspection_zone();

create or replace function public.xref_handover_shift() returns trigger
language plpgsql as $$
begin
  if coalesce(new.origin_shift, '') <> '' then
    select code into new.origin_shift_id from public.shifts
     where lower(trim(code)) = lower(trim(new.origin_shift))
        or lower(trim(name)) = lower(trim(new.origin_shift)) limit 1;
  end if;
  if coalesce(new.responsible_shift, '') <> '' then
    select code into new.responsible_shift_id from public.shifts
     where lower(trim(code)) = lower(trim(new.responsible_shift))
        or lower(trim(name)) = lower(trim(new.responsible_shift)) limit 1;
  end if;
  return new;
end $$;
drop trigger if exists xref_handover_shift on public.handover_tasks;
create trigger xref_handover_shift before insert or update of origin_shift, responsible_shift on public.handover_tasks
  for each row execute function public.xref_handover_shift();

/* Resolve what is already stored. */
update public.incidents i set location_id = l.id
  from public.locations l
 where i.location_id is null and coalesce(i.location, '') <> ''
   and lower(trim(l.name)) = lower(trim(i.location));
update public.permissions p set holder_person_id = pe.id
  from public.people pe
 where p.holder_person_id is null and coalesce(p.holder, '') <> ''
   and lower(trim(pe.full_name)) = lower(trim(p.holder));
update public.keys_register k set location_id = l.id
  from public.locations l
 where k.location_id is null and coalesce(k.layout, '') <> ''
   and lower(trim(l.name)) = lower(trim(k.layout));
update public.inspections s set zone_id = l.id
  from public.locations l
 where s.zone_id is null and coalesce(s.area, '') <> ''
   and lower(trim(l.name)) = lower(trim(s.area));
update public.handover_tasks h set origin_shift_id = s.code
  from public.shifts s
 where h.origin_shift_id is null and coalesce(h.origin_shift, '') <> ''
   and (lower(trim(s.code)) = lower(trim(h.origin_shift)) or lower(trim(s.name)) = lower(trim(h.origin_shift)));
update public.handover_tasks h set responsible_shift_id = s.code
  from public.shifts s
 where h.responsible_shift_id is null and coalesce(h.responsible_shift, '') <> ''
   and (lower(trim(s.code)) = lower(trim(h.responsible_shift)) or lower(trim(s.name)) = lower(trim(h.responsible_shift)));
