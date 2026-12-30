-- ============================================================================
-- Workflow migration: roles, two statuses, incident title.
-- Roles: Security Manager (1) reviews and closes; Deputy Security Manager (3)
-- submit reports and see only their own. A deputy reports to the manager.
-- ============================================================================

-- ---------------------------------------------------------------- roles -----
alter table public.profiles alter column role drop default;
alter table public.profiles alter column role type text using role::text;
alter table public.profiles alter column role set default 'deputy_security_manager';
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('security_manager', 'deputy_security_manager', 'admin'));
drop type if exists public.app_role;

create or replace function public.current_role_name()
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select role from public.profiles where id = auth.uid()), 'anonymous');
$$;

create or replace function public.is_manager()
returns boolean language sql stable security definer set search_path = public as $$
  select public.current_role_name() in ('security_manager', 'admin');
$$;

create or replace function public.is_deputy()
returns boolean language sql stable security definer set search_path = public as $$
  select public.current_role_name() = 'deputy_security_manager';
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select public.current_role_name() in ('security_manager', 'deputy_security_manager', 'admin');
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.current_role_name() = 'admin';
$$;

-- A deputy reads only the incidents he created; the manager reads all.
create or replace function public.can_read_incident(p_incident uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_manager() or exists (
    select 1 from public.incidents i
    where i.id = p_incident and i.created_by = auth.uid()
  );
$$;

-- A deputy may change his own report only while it is still pending. Once the
-- manager closes it, it is read-only for him.
create or replace function public.can_write_incident(p_incident uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_manager() or exists (
    select 1 from public.incidents i
    where i.id = p_incident and i.created_by = auth.uid() and i.status = 'pending'
  );
$$;

-- ------------------------------------------------------------ incidents -----
alter table public.incidents add column if not exists title text;
alter table public.incidents add column if not exists submitted_at timestamptz;
alter table public.incidents add column if not exists closed_at timestamptz;
alter table public.incidents add column if not exists closed_by uuid references auth.users (id);

alter table public.incidents drop constraint if exists incidents_status_check;
update public.incidents set status = case when status = 'closed' then 'closed' else 'pending' end;
alter table public.incidents alter column status set default 'pending';
alter table public.incidents add constraint incidents_status_check
  check (status in ('pending', 'closed'));

-- Stamp the workflow times instead of trusting the client to send them.
create or replace function public.stamp_incident_flow()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'pending' and old.status is distinct from 'pending' then
    new.submitted_at := now();
  end if;
  if new.status = 'closed' and old.status is distinct from 'closed' then
    new.closed_at := now();
    new.closed_by := auth.uid();
  end if;
  return new;
end $$;

drop trigger if exists incidents_flow on public.incidents;
create trigger incidents_flow before update on public.incidents
  for each row execute function public.stamp_incident_flow();

-- ------------------------------------------------------- access rules ------
drop policy if exists incidents_select on public.incidents;
create policy incidents_select on public.incidents
  for select to authenticated
  using (public.is_manager() or (public.is_deputy() and created_by = auth.uid()));

drop policy if exists incidents_insert on public.incidents;
create policy incidents_insert on public.incidents
  for insert to authenticated
  with check ((public.is_manager() or public.is_deputy()) and created_by = auth.uid());

drop policy if exists incidents_update on public.incidents;
create policy incidents_update on public.incidents
  for update to authenticated
  using (public.is_manager() or (created_by = auth.uid() and status = 'pending'))
  with check (public.is_manager() or (created_by = auth.uid() and status = 'pending'));

drop policy if exists incidents_delete on public.incidents;
create policy incidents_delete on public.incidents
  for delete to authenticated
  using (public.is_manager());

-- profiles: a deputy sees only himself; the manager sees the team.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_manager());
