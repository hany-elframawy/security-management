-- ============================================================================
-- Risk Assessment: the risk register.
-- Priority is never stored as a typed value; the score is likelihood x impact
-- and the band is derived. Access follows the same discipline as incidents:
-- staff only, RLS on, nothing anonymous.
-- ============================================================================

create sequence if not exists public.risk_no_seq start 1;

create table if not exists public.risks (
  id               uuid primary key default gen_random_uuid(),
  reference        text not null unique default (
                     'RSK-' || to_char(now(), 'YYYY') || '-' ||
                     lpad(nextval('public.risk_no_seq')::text, 4, '0')),
  title            text not null,
  category         text not null check (category in
                     ('security','safety','fire','access','theft','sabotage','other')),
  description      text,
  location         text,
  owner            text,                -- risk owner
  raised_on        date not null default current_date,
  review_on        date,
  status           text not null default 'open'
                     check (status in ('open','under_review','closed')),
  likelihood       smallint not null check (likelihood between 1 and 5),
  impact           smallint not null check (impact between 1 and 5),
  score            smallint generated always as (likelihood * impact) stored,
  band             text generated always as (
                     case
                       when likelihood * impact <= 4  then 'low'
                       when likelihood * impact <= 9  then 'medium'
                       when likelihood * impact <= 14 then 'high'
                       else 'critical'
                     end) stored,
  existing_controls text,
  mitigations      text,
  action_owner     text,
  target_date      date,
  incident_id      uuid references public.incidents (id) on delete set null,
  created_by       uuid not null default auth.uid() references auth.users (id),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists risks_band_idx  on public.risks (band);
create index if not exists risks_score_idx on public.risks (score desc);
create index if not exists risks_status_idx on public.risks (status);

drop trigger if exists risks_touch on public.risks;
create trigger risks_touch before update on public.risks
  for each row execute function public.touch_updated_at();

alter table public.risks enable row level security;

revoke all on public.risks from anon;
grant select, insert, update, delete on public.risks to authenticated;
grant usage, select on sequence public.risk_no_seq to authenticated;

-- Staff read the register; staff add and update; only the manager deletes.
drop policy if exists risks_select on public.risks;
create policy risks_select on public.risks
  for select to authenticated using (public.is_staff());

drop policy if exists risks_insert on public.risks;
create policy risks_insert on public.risks
  for insert to authenticated with check (public.is_staff() and created_by = auth.uid());

drop policy if exists risks_update on public.risks;
create policy risks_update on public.risks
  for update to authenticated
  using (public.is_manager() or created_by = auth.uid())
  with check (public.is_manager() or created_by = auth.uid());

drop policy if exists risks_delete on public.risks;
create policy risks_delete on public.risks
  for delete to authenticated using (public.is_manager());
