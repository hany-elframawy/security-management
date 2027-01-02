-- Five registers that were empty screens: permits, training, compliance,
-- leave and emergency contacts. Each holds its own rows; the sample rows are
-- marked is_sample so they can be cleared in one step.

create table if not exists work_permits (
  id uuid primary key default gen_random_uuid(),
  person_name text not null,
  permit_kind text,
  permit_number text,
  issued_on date,
  expires_on date,
  status text not null default 'valid',
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists training_records (
  id uuid primary key default gen_random_uuid(),
  person_name text not null,
  course text not null,
  provider text,
  completed_on date,
  expires_on date,
  status text not null default 'valid',
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists compliance_items (
  id uuid primary key default gen_random_uuid(),
  requirement text not null,
  reference text,
  owner_name text,
  due_on date,
  status text not null default 'open',
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists leave_records (
  id uuid primary key default gen_random_uuid(),
  person_name text not null,
  leave_kind text,
  from_day date not null,
  to_day date not null,
  status text not null default 'approved',
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists emergency_contacts (
  id uuid primary key default gen_random_uuid(),
  contact_name text not null,
  contact_role text,
  phone text,
  site text,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['work_permits','training_records','compliance_items','leave_records','emergency_contacts'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I_read on %I', t, t);
    execute format('drop policy if exists %I_write on %I', t, t);
    execute format('drop policy if exists %I_update on %I', t, t);
    execute format('drop policy if exists %I_delete on %I', t, t);
    execute format('create policy %I_read on %I for select to authenticated using (is_staff())', t, t);
    execute format('create policy %I_write on %I for insert to authenticated with check (is_staff())', t, t);
    execute format('create policy %I_update on %I for update to authenticated using (is_staff()) with check (is_staff())', t, t);
    execute format('create policy %I_delete on %I for delete to authenticated using (smao_is_manager())', t, t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
  end loop;
end $$;

-- sample rows, marked so they can be cleared
insert into work_permits (person_name, permit_kind, permit_number, issued_on, expires_on, status, is_sample)
select * from (values
  ('Ahmed Samir', 'Work permit', 'WP-1001', date '2026-09-01', date '2027-08-31', 'valid', true),
  ('Mostafa Kamal', 'Residence', 'RS-2041', date '2026-06-15', date '2027-06-14', 'valid', true),
  ('Hassan Ragab', 'Work permit', 'WP-1002', date '2026-02-01', date '2027-01-31', 'valid', true)
) v where not exists (select 1 from work_permits where is_sample);

insert into training_records (person_name, course, provider, completed_on, expires_on, status, is_sample)
select * from (values
  ('Ahmed Samir', 'Fire warden', 'Musanda Academy', date '2026-05-10', date '2027-05-09', 'valid', true),
  ('Mostafa Kamal', 'First aid', 'Red Crescent', date '2026-03-02', date '2028-03-01', 'valid', true),
  ('Hassan Ragab', 'CCTV operation', 'HRE Solutions', date '2026-11-20', date '2027-11-19', 'valid', true)
) v where not exists (select 1 from training_records where is_sample);

insert into compliance_items (requirement, reference, owner_name, due_on, status, is_sample)
select * from (values
  ('Civil defence certificate', 'CD-2027', 'Hany Elframawy', date '2027-03-31', 'open', true),
  ('Guard licensing renewal', 'MOI-441', 'Hany Elframawy', date '2027-02-28', 'open', true),
  ('Insurance policy review', 'INS-2027', 'Hany Elframawy', date '2027-06-30', 'open', true)
) v where not exists (select 1 from compliance_items where is_sample);

insert into leave_records (person_name, leave_kind, from_day, to_day, status, is_sample)
select * from (values
  ('Ahmed Samir', 'Annual', date '2027-01-10', date '2027-01-14', 'approved', true),
  ('Mostafa Kamal', 'Sick', date '2027-01-03', date '2027-01-04', 'approved', true),
  ('Hassan Ragab', 'Annual', date '2027-02-01', date '2027-02-05', 'pending', true)
) v where not exists (select 1 from leave_records where is_sample);

insert into emergency_contacts (contact_name, contact_role, phone, site, is_sample)
select * from (values
  ('Civil defence', 'Fire and rescue', '180', 'National Sky', true),
  ('Police', 'Police', '122', 'National Sky', true),
  ('Ambulance', 'Medical', '123', 'National Sky', true),
  ('Hany Elframawy', 'Security Manager', '01000000000', 'National Sky', true)
) v where not exists (select 1 from emergency_contacts where is_sample);
