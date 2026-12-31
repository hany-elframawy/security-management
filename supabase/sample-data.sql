-- ============================================================================
-- Security management all in one — sample team and sample attendance
-- ----------------------------------------------------------------------------
-- The client's decision: keep everything as sample data until official
-- operation begins, so the roster, the attendance register and every screen
-- that reads them can be exercised now. Nothing here is a real person and
-- every row says so in its name.
--
-- Two functions, each one step:
--   select public.smao_seed_sample_data();   -- fill the screens
--   select public.smao_clear_sample_data();  -- remove every sample row
--
-- Sample rows carry is_sample = true, so clearing never touches a real record
-- added later. When the real team arrives: clear once, then enter the real
-- people and their attendance; nothing else in the system changes.
-- ============================================================================

alter table public.manpower_people  add column if not exists is_sample boolean not null default false;
alter table public.attendance_days  add column if not exists is_sample boolean not null default false;
alter table public.roster_entries   add column if not exists is_sample boolean not null default false;

create index if not exists manpower_sample_idx on public.manpower_people (is_sample);
create index if not exists attendance_sample_idx on public.attendance_days (is_sample);
create index if not exists roster_entries_sample_idx on public.roster_entries (is_sample);

-- ---------------------------------------------------------------- seed -------
create or replace function public.smao_seed_sample_data()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_people integer := 0;
  v_att    integer := 0;
  v_roster integer := 0;
  v_from   date := date_trunc('month', current_date)::date;
  v_today  date := current_date;
  p        record;
  d        date;
  v_code   text;
  s        integer;
  v_shift  text;
  v_day    date;
  i        integer;
begin
  -- The team: three deputies, three supervisors, eighteen officers, six per shift.
  insert into public.manpower_people (code, sn, first_name, family_name, role, site, is_sample, data)
  select 'SMP-D' || lpad(g::text, 2, '0'), 900 + g,
         'Sample Deputy ' || lpad(g::text, 2, '0'), '(sample)',
         'Deputy Security Manager', 'National Sky', true,
         jsonb_build_object('sample', true, 'shift', (array['AM','PM','NIGHT'])[g])
    from generate_series(1, 3) g
  on conflict (code) do nothing;

  insert into public.manpower_people (code, sn, first_name, family_name, role, site, is_sample, data)
  select 'SMP-S' || lpad(g::text, 2, '0'), 910 + g,
         'Sample Supervisor ' || lpad(g::text, 2, '0'), '(sample)',
         'Supervisor', 'National Sky', true,
         jsonb_build_object('sample', true, 'shift', (array['AM','PM','NIGHT'])[g])
    from generate_series(1, 3) g
  on conflict (code) do nothing;

  insert into public.manpower_people (code, sn, first_name, family_name, role, site, is_sample, data)
  select 'SMP-O' || lpad(g::text, 2, '0'), 930 + g,
         'Sample Officer ' || lpad(g::text, 2, '0'), '(sample)',
         'Security Officer', 'National Sky', true,
         jsonb_build_object('sample', true, 'shift', (array['AM','PM','NIGHT'])[((g - 1) / 6) + 1])
    from generate_series(1, 18) g
  on conflict (code) do nothing;

  select count(*) into v_people from public.manpower_people where is_sample;

  -- Attendance, every sample person, from the first of this month to today.
  -- D duty, O off, L leave, S sick, PH public holiday, COD reserve call, A absent.
  -- The pattern is fixed, not random, so the same month always reads the same.
  for p in select code, sn, coalesce((data->>'shift'), 'AM') as shift
             from public.manpower_people where is_sample order by code
  loop
    d := v_from;
    while d <= v_today loop
      v_code := case
        when (p.sn + extract(day from d)::int) % 29 = 0 then 'A'
        when (p.sn + extract(day from d)::int) % 23 = 0 then 'COD'
        when (p.sn + extract(day from d)::int) % 17 = 0 then 'PH'
        when (p.sn + extract(day from d)::int) % 13 = 0 then 'S'
        when (p.sn + extract(day from d)::int) % 11 = 0 then 'L'
        when extract(dow from d) = 0 then 'O'
        else 'D'
      end;
      insert into public.attendance_days (person_code, day, code, source, shift_code, is_sample)
      values (p.code, d, v_code, 'sample', p.shift, true)
      on conflict (person_code, day) do nothing;
      d := d + 1;
    end loop;
  end loop;

  select count(*) into v_att from public.attendance_days where is_sample;

  -- The standing posts on each shift carry a sample name too, so the roster
  -- reads as a team rather than a row of placeholders. The Security Manager's
  -- own post stays as it is: that is a real person, not a sample.
  for i in 1..3 loop
    v_shift := (array['AM','PM','NIGHT'])[i];
    update public.shift_team
       set person_name = 'Sample Deputy ' || lpad(i::text, 2, '0') || ' (sample)',
           person_code = 'SMP-D' || lpad(i::text, 2, '0'),
           placeholder = false, updated_at = now()
     where shift_code = v_shift and role = 'deputy';
    update public.shift_team
       set person_name = 'Sample Supervisor ' || lpad(i::text, 2, '0') || ' (sample)',
           person_code = 'SMP-S' || lpad(i::text, 2, '0'),
           placeholder = false, updated_at = now()
     where shift_code = v_shift and role = 'supervisor';
  end loop;

  -- The roster: the last eight days, the same team on the same shift every day,
  -- and each past day approved by the sample deputy, so the register shows a
  -- shift that has actually been through the approval.
  if not exists (select 1 from public.roster_entries where is_sample) then
    for s in 0..7 loop
      v_day := v_today - s;
      for p in select code, coalesce((data->>'shift'), 'AM') as shift
                 from public.manpower_people
                where is_sample and role = 'Security Officer'
                order by code
      loop
        insert into public.roster_entries (roster_date, shift_code, role, person_name, person_code, is_sample)
        select v_day, p.shift, 'officer',
               coalesce(first_name || ' ' || coalesce(family_name, ''), code), p.code, true
          from public.manpower_people where code = p.code;
        v_roster := v_roster + 1;
      end loop;
      if s > 0 then
        for v_shift in select unnest(array['AM','PM','NIGHT']) loop
          insert into public.roster_days (roster_date, shift_code, status, filled_by, filled_at,
                                          submitted_by, submitted_at, approved_by, approved_at)
          values (v_day, v_shift, 'approved',
                  'Sample Supervisor (sample)', v_day + time '05:40',
                  'Sample Supervisor (sample)', v_day + time '05:55',
                  'Sample Deputy (sample)', v_day + time '06:10')
          on conflict (roster_date, shift_code) do nothing;
        end loop;
      end if;
    end loop;
  else
    select count(*) into v_roster from public.roster_entries where is_sample;
  end if;

  return format('%s sample people, %s sample attendance days, %s sample roster entries. Every one is marked (sample).',
                v_people, v_att, v_roster);
end $$;

-- --------------------------------------------------------------- clear ------
create or replace function public.smao_clear_sample_data()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_att integer := 0;
  v_ros integer := 0;
  v_rd  integer := 0;
  v_ppl integer := 0;
begin
  delete from public.attendance_days where is_sample; get diagnostics v_att = row_count;
  delete from public.roster_entries  where is_sample; get diagnostics v_ros = row_count;
  -- Roster days are keyed by date and shift; only the ones this seed approved
  -- are removed, and only when no real roster entry sits on that day.
  delete from public.roster_days
   where approved_by = 'Sample Deputy (sample)'
     and not exists (select 1 from public.roster_entries r
                      where r.roster_date = roster_days.roster_date
                        and r.shift_code = roster_days.shift_code
                        and not r.is_sample);
  get diagnostics v_rd = row_count;
  delete from public.manpower_people where is_sample; get diagnostics v_ppl = row_count;
  -- Put the standing posts back to plain placeholders, ready for real names.
  update public.shift_team
     set person_name = case role when 'deputy' then 'Deputy manager, ' || lower(shift_code)
                                 else 'Supervisor, ' || lower(shift_code) end || ' (placeholder)',
         person_code = null, placeholder = true, updated_at = now()
   where person_code like 'SMP-%';
  return format('Cleared %s sample people, %s sample attendance days, %s sample roster entries, %s sample roster days.',
                v_ppl, v_att, v_ros, v_rd);
end $$;

revoke all on function public.smao_seed_sample_data()  from anon;
revoke all on function public.smao_clear_sample_data() from anon;
grant execute on function public.smao_seed_sample_data()  to authenticated;
grant execute on function public.smao_clear_sample_data() to authenticated;

select public.smao_seed_sample_data() as seeded;
select count(*) filter (where is_sample) as sample_people from public.manpower_people;
select code, count(*) as days from public.attendance_days where is_sample group by code order by code limit 5;
select count(*) as sample_roster_entries from public.roster_entries where is_sample;
