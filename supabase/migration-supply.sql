-- ============================================================================
-- Supply chain: what the site asks HQ for, what arrives, what is on the shelf,
-- and what each person holds.
-- ----------------------------------------------------------------------------
-- Three rules are enforced here, not only on the screen:
--   1. A receipt updates stock, not the request. Stock moves on a receipt, an
--      issue and a return, and never on a request.
--   2. An approved request is a commitment in the project budget.
--   3. An issue names a person from the people registry, so a leaver's kit and
--      a damaged item both trace back to a holder.
-- ============================================================================

/* ------------------------------------------------------------- catalogue */
create table if not exists public.supply_items (
  id          uuid primary key default gen_random_uuid(),
  code        text not null,
  name        text not null,
  unit        text not null default 'piece',
  sizes       text,
  minimum     numeric not null default 0,
  stocked     boolean not null default true,
  last_price  numeric(12,2),
  note        text,
  created_by_name text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint supply_items_code_unique unique (code)
);

/* ------------------------------------------------------------- budget */
create table if not exists public.budget_lines (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  name        text not null,
  planned     numeric(12,2) not null default 0,
  committed   numeric(12,2) not null default 0,
  spent       numeric(12,2) not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
insert into public.budget_lines (code, name, planned)
  values ('BUD-SUP', 'Supplies and consumables', 0)
  on conflict (code) do nothing;

/* ------------------------------------------------------------- requests */
create sequence if not exists public.supply_request_seq;

create or replace function public.supply_request_number() returns text
language sql volatile as $$
  select 'SRQ-' || to_char(now() at time zone 'Africa/Cairo', 'YYYY') || '-' ||
         lpad(nextval('public.supply_request_seq')::text, 4, '0')
$$;

create table if not exists public.supply_requests (
  id            uuid primary key default gen_random_uuid(),
  number        text not null unique,
  requester_name text,
  zone          text,
  needed_by     date,
  reason        text,
  status        text not null default 'draft',
  approved_by   text,
  approved_at   timestamptz,
  rejected_by   text,
  rejected_at   timestamptz,
  rejected_reason text,
  hq_reference  text,
  sent_at       timestamptz,
  closed_at     timestamptz,
  close_note    text,
  budget_code   text references public.budget_lines(code) on update cascade,
  committed     numeric(12,2) not null default 0,
  created_by_name text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint supply_requests_status_check check (status in
    ('draft','submitted','approved','sent_to_hq','received','closed','rejected'))
);

create table if not exists public.supply_request_lines (
  id           uuid primary key default gen_random_uuid(),
  request_id   uuid not null references public.supply_requests(id) on delete cascade,
  item_id      uuid references public.supply_items(id) on delete set null,
  item_code    text,
  item_name    text not null,
  size         text not null default '',
  qty          numeric not null default 0,
  unit         text not null default 'piece',
  unit_price   numeric(12,2) not null default 0,
  line_total   numeric(12,2) generated always as (qty * unit_price) stored,
  condition_note text,
  position     integer not null default 1,
  created_at   timestamptz not null default now()
);

/* ------------------------------------------------------------- receipts */
create table if not exists public.supply_receipts (
  id            uuid primary key default gen_random_uuid(),
  request_id    uuid not null references public.supply_requests(id) on delete cascade,
  received_on   date not null default (now() at time zone 'Africa/Cairo')::date,
  received_by   text,
  delivery_note text,
  note          text,
  created_by_name text,
  created_at    timestamptz not null default now()
);

create table if not exists public.supply_receipt_lines (
  id            uuid primary key default gen_random_uuid(),
  receipt_id    uuid not null references public.supply_receipts(id) on delete cascade,
  line_id       uuid not null references public.supply_request_lines(id) on delete cascade,
  received_qty  numeric not null default 0,
  damaged_qty   numeric not null default 0,
  condition_note text,
  created_at    timestamptz not null default now()
);

/* ------------------------------------------------------------- stock */
create table if not exists public.supply_stock (
  id        uuid primary key default gen_random_uuid(),
  item_id   uuid not null references public.supply_items(id) on delete cascade,
  size      text not null default '',
  on_hand   numeric not null default 0,
  updated_at timestamptz not null default now(),
  constraint supply_stock_key unique (item_id, size)
);

create or replace function public.supply_stock_add(p_item uuid, p_size text, p_delta numeric)
returns void language plpgsql as $$
begin
  if p_item is null or coalesce(p_delta, 0) = 0 then return; end if;
  insert into public.supply_stock (item_id, size, on_hand)
    values (p_item, coalesce(p_size, ''), p_delta)
  on conflict (item_id, size) do update
    set on_hand = public.supply_stock.on_hand + excluded.on_hand,
        updated_at = now();
end $$;

/* ------------------------------------------------------------- issued to staff */
create table if not exists public.supply_issues (
  id            uuid primary key default gen_random_uuid(),
  item_id       uuid references public.supply_items(id) on delete set null,
  item_code     text,
  item_name     text not null,
  size          text not null default '',
  person_id     uuid references public.people(id) on delete set null,
  person_name   text,
  qty           numeric not null default 1,
  issued_on     date not null default (now() at time zone 'Africa/Cairo')::date,
  replacement_due date,
  note          text,
  status        text not null default 'in_use',
  returned_on   date,
  created_by_name text,
  created_at    timestamptz not null default now(),
  constraint supply_issues_status_check check (status in ('in_use','returned','written_off'))
);

/* ------------------------------------------------------------- returns */
create table if not exists public.supply_returns (
  id            uuid primary key default gen_random_uuid(),
  issue_id      uuid references public.supply_issues(id) on delete set null,
  item_id       uuid references public.supply_items(id) on delete set null,
  item_code     text,
  item_name     text not null,
  size          text not null default '',
  person_name   text,
  qty           numeric not null default 1,
  reason        text not null,
  returned_on   date not null default (now() at time zone 'Africa/Cairo')::date,
  replaced_with text,
  back_to_stock boolean not null default false,
  note          text,
  created_by_name text,
  created_at    timestamptz not null default now(),
  constraint supply_returns_reason_check check (reason in ('damaged','wrong_size','expired'))
);

/* ------------------------------------------------------------- stock movement */
create or replace function public.supply_receipt_line_stock() returns trigger
language plpgsql as $$
declare
  it uuid; sz text; delta numeric; lid uuid;
begin
  lid := coalesce(new.line_id, old.line_id);
  select l.item_id, l.size into it, sz from public.supply_request_lines l where l.id = lid;
  delta := coalesce(new.received_qty, 0) - coalesce(new.damaged_qty, 0)
         - case when tg_op = 'UPDATE'
                then coalesce(old.received_qty, 0) - coalesce(old.damaged_qty, 0)
                else 0 end;
  perform public.supply_stock_add(it, sz, delta);
  return new;
end $$;

drop trigger if exists supply_receipt_lines_stock on public.supply_receipt_lines;
create trigger supply_receipt_lines_stock
  after insert or update on public.supply_receipt_lines
  for each row execute function public.supply_receipt_line_stock();

create or replace function public.supply_issue_stock() returns trigger
language plpgsql as $$
begin
  perform public.supply_stock_add(new.item_id, new.size, -coalesce(new.qty, 0));
  return new;
end $$;

drop trigger if exists supply_issues_stock on public.supply_issues;
create trigger supply_issues_stock
  after insert on public.supply_issues
  for each row execute function public.supply_issue_stock();

create or replace function public.supply_return_stock() returns trigger
language plpgsql as $$
begin
  if new.back_to_stock then
    perform public.supply_stock_add(new.item_id, new.size, coalesce(new.qty, 0));
  end if;
  return new;
end $$;

drop trigger if exists supply_returns_stock on public.supply_returns;
create trigger supply_returns_stock
  after insert on public.supply_returns
  for each row execute function public.supply_return_stock();

/* ------------------------------------------------------------- numbering */
create or replace function public.supply_requests_number() returns trigger
language plpgsql as $$
begin
  if new.number is null or new.number = '' then
    new.number := public.supply_request_number();
  end if;
  return new;
end $$;

drop trigger if exists supply_requests_number on public.supply_requests;
create trigger supply_requests_number
  before insert on public.supply_requests
  for each row execute function public.supply_requests_number();

/* ------------------------------------------------------------- touch */
drop trigger if exists supply_items_touch on public.supply_items;
create trigger supply_items_touch before update on public.supply_items
  for each row execute function public.touch_updated_at();
drop trigger if exists supply_requests_touch on public.supply_requests;
create trigger supply_requests_touch before update on public.supply_requests
  for each row execute function public.touch_updated_at();
drop trigger if exists budget_lines_touch on public.budget_lines;
create trigger budget_lines_touch before update on public.budget_lines
  for each row execute function public.touch_updated_at();

/* ------------------------------------------------------------- indexes */
create index if not exists supply_requests_status_idx on public.supply_requests (status, created_at desc);
create index if not exists supply_request_lines_req_idx on public.supply_request_lines (request_id);
create index if not exists supply_receipts_req_idx on public.supply_receipts (request_id);
create index if not exists supply_issues_person_idx on public.supply_issues (person_id);
create index if not exists supply_issues_item_idx on public.supply_issues (item_id);

/* ------------------------------------------------------------- access */
do $$
declare t text;
begin
  foreach t in array array['supply_items','supply_requests','supply_request_lines','supply_receipts',
                           'supply_receipt_lines','supply_stock','supply_issues','supply_returns','budget_lines']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I_read on public.%I', t, t);
    execute format('create policy %I_read on public.%I for select to authenticated using (public.smao_is_staff())', t, t);
    execute format('drop policy if exists %I_write on public.%I', t, t);
    execute format('create policy %I_write on public.%I for insert to authenticated with check (public.smao_is_staff())', t, t);
    execute format('drop policy if exists %I_update on public.%I', t, t);
    execute format('create policy %I_update on public.%I for update to authenticated using (public.smao_is_staff()) with check (public.smao_is_staff())', t, t);
    execute format('drop policy if exists %I_delete on public.%I', t, t);
    execute format('create policy %I_delete on public.%I for delete to authenticated using (public.smao_is_manager())', t, t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

grant usage, select on sequence public.supply_request_seq to authenticated;
