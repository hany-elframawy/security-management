-- Dead sample data for the four screens that had nothing in them, every row
-- marked Sample so it can be cleared in one step.

alter table incidents add column if not exists is_sample boolean not null default false;
alter table supply_items add column if not exists is_sample boolean not null default false;
alter table zone_emergency_plans add column if not exists is_sample boolean not null default false;

-- two sample zones, named so they read as sample everywhere they appear
insert into locations (id, name, address, data)
select v.id, v.name, null, '{"sample":true}'::jsonb
from (values ('sample-gate-house', 'Sample · Gate house'),
             ('sample-store-room', 'Sample · Store room')) v(id, name)
where not exists (select 1 from locations where id like 'sample-%');

-- three sample people, the ones the attendance sheet needs
insert into manpower_people (code, sn, first_name, middle_name, family_name, role, site, status, shift_code, is_sample)
select v.code, v.sn, v.first, v.middle, v.family, v.role, v.site, 'active', v.shift, true
from (values
  ('EMP-9001', 9001, 'Ahmed', 'Samir', 'Hassan', 'Guard', 'National Sky', 'AM'),
  ('EMP-9002', 9002, 'Mostafa', 'Kamal', 'Ibrahim', 'Guard', 'National Sky', 'AM'),
  ('EMP-9003', 9003, 'Hassan', 'Ragab', 'Ali', 'Supervisor', 'National Sky', 'PM')
) v(code, sn, first, middle, family, role, site, shift)
where not exists (select 1 from manpower_people where code like 'EMP-900%');

-- attendance for the first days of January 2027
insert into attendance_days (person_code, day, code, note, source, shift_code, is_sample)
select v.code, v.day::date, v.mark, null, 'manual', v.shift, true
from (values
  ('EMP-9001','2027-01-01','D','AM'), ('EMP-9001','2027-01-02','D','AM'),
  ('EMP-9002','2027-01-01','D','AM'), ('EMP-9002','2027-01-02','L','AM'),
  ('EMP-9003','2027-01-01','D','PM'), ('EMP-9003','2027-01-02','S','PM')
) v(code, day, mark, shift)
where not exists (select 1 from attendance_days where is_sample);

-- one emergency plan for each sample zone
insert into zone_emergency_plans (zone_id, zone_name, status, prepared_by, is_sample)
select l.id, l.name, 'draft', 'Sample', true
from locations l
where l.id like 'sample-%'
  and not exists (select 1 from zone_emergency_plans p where p.zone_id = l.id);

-- the supply catalogue
insert into supply_items (code, name, unit, minimum, stocked, is_sample)
select v.code, v.name, v.unit, v.minimum, true, true
from (values
  ('SUP-S01','Sample · Patrol torch','piece',10),
  ('SUP-S02','Sample · Uniform shirt','piece',20),
  ('SUP-S03','Sample · Radio battery','piece',15),
  ('SUP-S04','Sample · Logbook','book',5)
) v(code, name, unit, minimum)
where not exists (select 1 from supply_items where is_sample);

-- three incidents, so the All incidents screen holds rows
insert into incidents (reference, type, status, reported_at, summary, currency, data, created_by, is_sample)
select v.reference, 'incident', v.status, now(), v.summary, 'EGP', '{}'::jsonb, null, true
from (values
  ('SMP-2027-0001','closed','Sample · Gate light out of order'),
  ('SMP-2027-0002','closed','Sample · Unlocked store door found on patrol'),
  ('SMP-2027-0003','draft','Sample · Visitor badge not returned')
) v(reference, status, summary)
where not exists (select 1 from incidents where is_sample);
