-- ============================================================================
-- Risk Management: one register per subcategory.
-- ----------------------------------------------------------------------------
-- Risk Assessment keeps its own long-standing register. The seven registers
-- added here share one table and are told apart by kind, so a near miss and a
-- risk action can be scored on the same 5 by 5 matrix while an insurance entry
-- carries no score at all. The score is computed by the database from
-- likelihood times impact and is never typed by hand.
-- ============================================================================

create table if not exists public.risk_items (
  id              uuid primary key default gen_random_uuid(),
  kind            text not null,
  reference       text,
  title           text not null,
  site            text,
  area            text,
  description     text,
  likelihood      integer,
  impact          integer,
  score           integer generated always as (
                    case when likelihood is not null and impact is not null
                         then likelihood * impact end) stored,
  owner           text,
  status          text not null default 'open',
  occurred_on     date,
  due_on          date,
  data            jsonb not null default '{}'::jsonb,
  created_by      uuid default auth.uid(),
  created_by_name text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint risk_items_kind_check check (kind in (
    'risk_action','near_miss','method_statement','hazardous_substance',
    'fire_risk_assessment','insurance','risk_review')),
  constraint risk_items_likelihood_check check (likelihood is null or likelihood between 1 and 5),
  constraint risk_items_impact_check check (impact is null or impact between 1 and 5),
  /* the two scored registers cannot be saved unscored: a near miss and a risk
     action are placed on the matrix, not described in words alone */
  constraint risk_items_scored check (
    kind not in ('near_miss','risk_action') or (likelihood is not null and impact is not null))
);

create index if not exists risk_items_kind_idx on public.risk_items (kind, created_at desc);
create index if not exists risk_items_site_idx on public.risk_items (site);

create or replace trigger risk_items_touch before update on public.risk_items
  for each row execute function public.touch_updated_at();

alter table public.risk_items enable row level security;

drop policy if exists risk_items_read on public.risk_items;
create policy risk_items_read on public.risk_items for select to authenticated
  using (public.smao_is_staff());
drop policy if exists risk_items_write on public.risk_items;
create policy risk_items_write on public.risk_items for insert to authenticated
  with check (public.smao_is_staff());
drop policy if exists risk_items_update on public.risk_items;
create policy risk_items_update on public.risk_items for update to authenticated
  using (public.smao_is_staff()) with check (public.smao_is_staff());
drop policy if exists risk_items_delete on public.risk_items;
create policy risk_items_delete on public.risk_items for delete to authenticated
  using (public.smao_is_manager());

grant select, insert, update on public.risk_items to authenticated;
grant delete on public.risk_items to authenticated;
alter table public.risk_items add column if not exists person_id uuid references public.people(id) on delete set null;
alter table public.risk_items add column if not exists person_kind text;
alter table public.risk_items add column if not exists company_id uuid references public.companies(id) on delete set null;
alter table public.risk_items add column if not exists priority text;
alter table public.risk_items add column if not exists attachment_name text;
create index if not exists risk_items_person_idx on public.risk_items (person_id);
create index if not exists risk_items_company_idx on public.risk_items (company_id);
