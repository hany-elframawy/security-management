-- Numbers that two people saving at the same moment both need are taken from
-- the database at save time, never worked out in the browser: the key record
-- number, the staff code, and the position of an entry in a shift logbook.

create sequence if not exists keys_register_seq start 1;
create sequence if not exists manpower_code_seq start 1001;

-- carry the sequences past what the registers already hold
-- is_called = false, so the next number handed out is the one after what the
-- register holds: an empty register starts at KEY-0001 and EMP-1001.
select setval('keys_register_seq',
  greatest(coalesce((select max((regexp_match(id, '([0-9]+)$'))[1]::int)
            from keys_register where id ~ '[0-9]+$'), 0), 1), false);
select setval('manpower_code_seq',
  greatest(coalesce((select max((regexp_match(code, '([0-9]+)$'))[1]::int)
            from manpower_people where code ~ '[0-9]+$'), 1000), 1000), false);

create or replace function smao_next_key_id() returns text
language sql security definer set search_path = public as $$
  select 'KEY-' || lpad(nextval('keys_register_seq')::text, 4, '0');
$$;

create or replace function smao_next_staff_code() returns text
language sql security definer set search_path = public as $$
  select 'EMP-' || nextval('manpower_code_seq')::text;
$$;

grant execute on function smao_next_key_id() to authenticated;
grant execute on function smao_next_staff_code() to authenticated;

-- A key record saved without a number gets the next one.
create or replace function keys_register_id_fill() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if NEW.id is null or btrim(NEW.id) = '' then
    NEW.id := smao_next_key_id();
  end if;
  return NEW;
end $$;

drop trigger if exists keys_register_id_fill on keys_register;
create trigger keys_register_id_fill before insert on keys_register
  for each row execute function keys_register_id_fill();

-- A person saved without a code gets the next one.
create or replace function manpower_code_fill() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if NEW.code is null or btrim(NEW.code) = '' then
    NEW.code := smao_next_staff_code();
  end if;
  return NEW;
end $$;

drop trigger if exists manpower_code_fill on manpower_people;
create trigger manpower_code_fill before insert on manpower_people
  for each row execute function manpower_code_fill();

-- The position of an entry inside a shift: the logbook row is locked for the
-- instant it takes to read the last position, so two people writing to the
-- same shift at the same moment get 1 and 2, never 1 and 1.
create or replace function logbook_entry_position() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if NEW.position is null or NEW.position = 0 then
    perform 1 from logbooks where id = NEW.logbook_id for update;
    select coalesce(max(position), 0) + 1 into NEW.position
      from logbook_entries where logbook_id = NEW.logbook_id;
  end if;
  return NEW;
end $$;

drop trigger if exists logbook_entry_position on logbook_entries;
create trigger logbook_entry_position before insert on logbook_entries
  for each row execute function logbook_entry_position();

-- Two entries can never share a position in the same shift.
alter table logbook_entries drop constraint if exists logbook_entries_position_key;
alter table logbook_entries add constraint logbook_entries_position_key
  unique (logbook_id, position);
