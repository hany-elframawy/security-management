-- ============================================================================
-- Security management all in one — database schema
-- Project: security-management (ref ddgmoogyaktqewgkdptt, eu-central-1)
-- ----------------------------------------------------------------------------
-- Envelope tables for the three incident types, the repeatable blocks the
-- client asked for (people involved, items with values), attachment metadata,
-- an activity trail, role-based access rules (RLS) and a private storage bucket.
--
-- The type-specific field list is NOT hard-coded here: it lives in
-- incidents.data (jsonb) so the agreed template can be validated in the app
-- without a migration for every field. Keys are the template's keys.
--
-- Access: every table has RLS on. Anonymous has no policy and no table grant.
-- Only signed-in users with a staff role (admin / manager / investigator) can
-- reach incident data; viewers and anonymous see nothing.
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- roles -----
do $$ begin
  create type public.app_role as enum ('admin', 'manager', 'investigator', 'viewer');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text,
  full_name   text,
  role        public.app_role not null default 'viewer',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- One profile per auth user, created automatically.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.email),
    -- Bootstrap only: the very first account becomes admin so the app can be
    -- set up. Every later account starts as viewer and is promoted by an admin.
    case when (select count(*) from public.profiles) = 0 then 'admin'::public.app_role
         else 'viewer'::public.app_role end
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ------------------------------------------------------------- helpers -----
-- SECURITY DEFINER so policy checks never re-enter RLS recursively.
create or replace function public.current_role_name()
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select role::text from public.profiles where id = auth.uid()), 'anonymous');
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select public.current_role_name() in ('admin', 'manager', 'investigator');
$$;

create or replace function public.is_manager()
returns boolean language sql stable security definer set search_path = public as $$
  select public.current_role_name() in ('admin', 'manager');
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.current_role_name() = 'admin';
$$;

create or replace function public.can_read_incident(p_incident uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_staff();
$$;

-- Role changes are admin-only; a user editing their own profile cannot promote
-- themselves by writing the column directly.
create or replace function public.guard_profile_role()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role and not public.is_admin() then
    raise exception 'Only an admin can change a role';
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists profiles_guard_role on public.profiles;
create trigger profiles_guard_role
  before update on public.profiles
  for each row execute function public.guard_profile_role();

-- ----------------------------------------------------------- incidents -----
create sequence if not exists public.incident_no_seq start 1001;

create table if not exists public.incidents (
  id            uuid primary key default gen_random_uuid(),
  reference     text not null unique default (
                  'INC-' || to_char(now(), 'YYYY') || '-' ||
                  lpad(nextval('public.incident_no_seq')::text, 4, '0')),
  type          text not null check (type in ('theft', 'sabotage', 'fire')),
  status        text not null default 'draft'
                  check (status in ('draft', 'submitted', 'in_review', 'closed')),
  occurred_at   timestamptz,
  reported_at   timestamptz not null default now(),
  site          text,                       -- "Where" — site / branch / department
  location      text,                       -- precise location inside the site
  summary       text,
  total_value   numeric(14, 2),             -- denormalised total of items, EGP
  currency      text not null default 'EGP',
  data          jsonb not null default '{}'::jsonb,   -- agreed template fields
  created_by    uuid not null default auth.uid() references auth.users (id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists incidents_type_idx    on public.incidents (type);
create index if not exists incidents_status_idx  on public.incidents (status);
create index if not exists incidents_occurred_idx on public.incidents (occurred_at desc);
create index if not exists incidents_created_by_idx on public.incidents (created_by);

-- Depends on public.incidents, so it is defined after the table.
create or replace function public.can_write_incident(p_incident uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_staff() and exists (
    select 1 from public.incidents i
    where i.id = p_incident
      and (public.is_manager() or i.created_by = auth.uid())
  );
$$;


-- Repeatable block: who is involved.
create table if not exists public.incident_people (
  id            uuid primary key default gen_random_uuid(),
  incident_id   uuid not null references public.incidents (id) on delete cascade,
  position      integer not null default 0,
  person_type   text,        -- involved / witness / suspect / security staff / other
  full_name     text,
  role_relation text,        -- job title or relation to the property
  contact       text,
  statement     text,
  data          jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now()
);

create index if not exists incident_people_incident_idx on public.incident_people (incident_id);

-- Repeatable block: items taken or damaged, with values.
create table if not exists public.incident_items (
  id            uuid primary key default gen_random_uuid(),
  incident_id   uuid not null references public.incidents (id) on delete cascade,
  position      integer not null default 0,
  description   text,
  quantity      numeric(12, 2) not null default 1,
  unit_value    numeric(14, 2) not null default 0,
  currency      text not null default 'EGP',
  recovered     boolean not null default false,
  data          jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now()
);

create index if not exists incident_items_incident_idx on public.incident_items (incident_id);

create table if not exists public.incident_attachments (
  id            uuid primary key default gen_random_uuid(),
  incident_id   uuid not null references public.incidents (id) on delete cascade,
  file_name     text not null,
  mime_type     text,
  byte_size     bigint,
  storage_path  text,       -- path inside the private bucket incident-attachments
  uploaded_by   uuid default auth.uid() references auth.users (id),
  created_at    timestamptz not null default now()
);

create index if not exists incident_attachments_incident_idx on public.incident_attachments (incident_id);

-- Who did what, when. Written by the app; never edited by users.
create table if not exists public.incident_activity (
  id            bigserial primary key,
  incident_id   uuid not null references public.incidents (id) on delete cascade,
  action        text not null,
  actor         uuid default auth.uid(),
  detail        jsonb not null default '{}'::jsonb,
  at            timestamptz not null default now()
);

create index if not exists incident_activity_incident_idx on public.incident_activity (incident_id, at desc);

-- Keep updated_at honest.
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists incidents_touch on public.incidents;
create trigger incidents_touch before update on public.incidents
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- views -----
-- Dashboard helper: one row per incident with its item total.
create or replace view public.incident_totals with (security_invoker = true) as
select i.id,
       i.reference,
       i.type,
       i.status,
       i.occurred_at,
       i.site,
       i.currency,
       coalesce(sum(p.quantity * p.unit_value), 0)::numeric(14, 2) as item_total,
       count(p.id) as item_count
from public.incidents i
left join public.incident_items p on p.incident_id = i.id
group by i.id;

-- ----------------------------------------------------------- access rules ---
alter table public.profiles             enable row level security;
alter table public.incidents            enable row level security;
alter table public.incident_people      enable row level security;
alter table public.incident_items       enable row level security;
alter table public.incident_attachments enable row level security;
alter table public.incident_activity    enable row level security;

-- No table grants for anonymous at all.
revoke all on public.profiles, public.incidents, public.incident_people,
              public.incident_items, public.incident_attachments,
              public.incident_activity, public.incident_totals
  from anon;

grant select, insert, update, delete on public.profiles,
              public.incidents, public.incident_people, public.incident_items,
              public.incident_attachments to authenticated;
grant select, insert on public.incident_activity to authenticated;
grant usage, select on sequence public.incident_no_seq to authenticated;
grant usage, select on sequence public.incident_activity_id_seq to authenticated;
grant select on public.incident_totals to authenticated;

-- profiles: you see yourself; managers see everyone; only admins change roles.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_manager());

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- incidents: staff read; staff insert their own; author or manager update; admin deletes.
drop policy if exists incidents_select on public.incidents;
create policy incidents_select on public.incidents
  for select to authenticated
  using (public.is_staff());

drop policy if exists incidents_insert on public.incidents;
create policy incidents_insert on public.incidents
  for insert to authenticated
  with check (public.is_staff() and created_by = auth.uid());

drop policy if exists incidents_update on public.incidents;
create policy incidents_update on public.incidents
  for update to authenticated
  using (public.is_manager() or created_by = auth.uid())
  with check (public.is_manager() or created_by = auth.uid());

drop policy if exists incidents_delete on public.incidents;
create policy incidents_delete on public.incidents
  for delete to authenticated
  using (public.is_admin());

-- Child rows follow their incident.
drop policy if exists incident_people_select on public.incident_people;
create policy incident_people_select on public.incident_people
  for select to authenticated using (public.can_read_incident(incident_id));

drop policy if exists incident_people_write on public.incident_people;
create policy incident_people_write on public.incident_people
  for insert to authenticated with check (public.can_write_incident(incident_id));

drop policy if exists incident_people_update on public.incident_people;
create policy incident_people_update on public.incident_people
  for update to authenticated
  using (public.can_write_incident(incident_id))
  with check (public.can_write_incident(incident_id));

drop policy if exists incident_people_delete on public.incident_people;
create policy incident_people_delete on public.incident_people
  for delete to authenticated using (public.can_write_incident(incident_id));

drop policy if exists incident_items_select on public.incident_items;
create policy incident_items_select on public.incident_items
  for select to authenticated using (public.can_read_incident(incident_id));

drop policy if exists incident_items_write on public.incident_items;
create policy incident_items_write on public.incident_items
  for insert to authenticated with check (public.can_write_incident(incident_id));

drop policy if exists incident_items_update on public.incident_items;
create policy incident_items_update on public.incident_items
  for update to authenticated
  using (public.can_write_incident(incident_id))
  with check (public.can_write_incident(incident_id));

drop policy if exists incident_items_delete on public.incident_items;
create policy incident_items_delete on public.incident_items
  for delete to authenticated using (public.can_write_incident(incident_id));

drop policy if exists incident_attachments_select on public.incident_attachments;
create policy incident_attachments_select on public.incident_attachments
  for select to authenticated using (public.can_read_incident(incident_id));

drop policy if exists incident_attachments_write on public.incident_attachments;
create policy incident_attachments_write on public.incident_attachments
  for insert to authenticated with check (public.can_write_incident(incident_id));

drop policy if exists incident_attachments_delete on public.incident_attachments;
create policy incident_attachments_delete on public.incident_attachments
  for delete to authenticated using (public.can_write_incident(incident_id));

-- Activity trail: staff read, staff append to incidents they can write. No update/delete.
drop policy if exists incident_activity_select on public.incident_activity;
create policy incident_activity_select on public.incident_activity
  for select to authenticated using (public.can_read_incident(incident_id));

drop policy if exists incident_activity_insert on public.incident_activity;
create policy incident_activity_insert on public.incident_activity
  for insert to authenticated with check (public.can_write_incident(incident_id));

-- --------------------------------------------------------------- storage ----
-- Private bucket for photos and documents attached to a report.
insert into storage.buckets (id, name, public)
values ('incident-attachments', 'incident-attachments', false)
on conflict (id) do nothing;

drop policy if exists smao_attach_read on storage.objects;
create policy smao_attach_read on storage.objects
  for select to authenticated
  using (bucket_id = 'incident-attachments' and public.is_staff());

drop policy if exists smao_attach_write on storage.objects;
create policy smao_attach_write on storage.objects
  for insert to authenticated
  with check (bucket_id = 'incident-attachments' and public.is_staff());

drop policy if exists smao_attach_delete on storage.objects;
create policy smao_attach_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'incident-attachments' and public.is_manager());
