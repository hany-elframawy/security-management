-- ============================================================================
-- Security management all in one — DRAFT schema. NOT APPLIED.
-- ----------------------------------------------------------------------------
-- This file records the shape of the envelope only. The incident field list is
-- NOT defined here: it comes from the client's incident template, is agreed
-- with him, and then becomes either explicit columns or a validated jsonb
-- contract. Do not run this against a live project before that review.
-- ============================================================================

create table if not exists public.incidents (
  id          uuid primary key default gen_random_uuid(),
  reference   text not null unique,          -- e.g. THF-2026-0001
  type        text not null check (type in ('theft', 'sabotage', 'fire')),
  status      text not null default 'open' check (status in ('open', 'in_review', 'closed')),
  created_at  timestamptz not null default now(),
  created_by  uuid references auth.users (id),
  updated_at  timestamptz not null default now(),
  -- Incident detail. The keys allowed here are fixed by the agreed template.
  data        jsonb not null default '{}'::jsonb
);

-- Access rules are the second half of the review. Until they are settled the
-- table stays closed: row level security on, and no policy that grants access.
alter table public.incidents enable row level security;

-- Example of the shape the settled rules will take (do not enable before review):
-- create policy "own incidents" on public.incidents
--   for select to authenticated using (created_by = auth.uid());
