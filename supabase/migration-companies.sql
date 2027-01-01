-- ============================================================================
-- Companies at the location, and the labour that comes with them.
-- ----------------------------------------------------------------------------
-- A company is recorded once by name and is then offered to every later record:
-- the same reuse rule as the person registry. Labour is a company-shaped entry
-- too, so it uses the same table and the same search.
-- ============================================================================

create table if not exists public.companies (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,
  kind            text not null default 'company',
  contact_name    text,
  contact_phone   text,
  notes           text,
  active          boolean not null default true,
  created_by      uuid default auth.uid(),
  created_by_name text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint companies_kind_check check (kind in ('company','labour'))
);

create unique index if not exists companies_name_key on public.companies (lower(btrim(name)));
create index if not exists companies_name_trgm on public.companies using gin (name gin_trgm_ops);

create or replace trigger companies_touch before update on public.companies
  for each row execute function public.touch_updated_at();

alter table public.companies enable row level security;

drop policy if exists companies_read on public.companies;
create policy companies_read on public.companies for select to authenticated
  using (public.smao_is_manager() or public.smao_is_deputy() or public.is_staff());
drop policy if exists companies_write on public.companies;
create policy companies_write on public.companies for insert to authenticated
  with check (public.smao_is_manager() or public.smao_is_deputy() or public.is_staff());
drop policy if exists companies_update on public.companies;
create policy companies_update on public.companies for update to authenticated
  using (public.smao_is_manager() or public.smao_is_deputy() or public.is_staff())
  with check (public.smao_is_manager() or public.smao_is_deputy() or public.is_staff());

alter table public.incidents add column if not exists company_id uuid references public.companies(id) on delete set null;
create index if not exists incidents_company_idx on public.incidents (company_id);
alter table public.logbook_entries add column if not exists company_id uuid references public.companies(id) on delete set null;

create or replace function public.smao_find_companies(p_q text, p_limit int default 8)
returns table (id uuid, name text, kind text, uses bigint)
language sql
stable
security definer
set search_path = public
as $$
  select c.id, c.name, c.kind,
         (select count(*) from public.incidents i where i.company_id = c.id) as uses
  from public.companies c
  where c.active
    and (p_q is null or btrim(p_q) = '' or c.name ilike '%' || btrim(p_q) || '%')
  order by (c.name ilike btrim(coalesce(p_q,'')) || '%') desc, c.name asc
  limit greatest(1, least(coalesce(p_limit, 8), 50));
$$;

grant execute on function public.smao_find_companies(text, int) to authenticated;

grant select, insert, update on public.companies to authenticated;
grant select, insert on public.person_events to authenticated;
