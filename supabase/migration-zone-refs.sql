-- ============================================================================
-- A permit and a handover can name the zone they belong to.
-- ----------------------------------------------------------------------------
-- The permit keeps the site it already recorded; the zone is added beside it.
-- The handover task keeps the shift that carries it; the zone is added so the
-- zone's own page can list the handovers for that place. Both are real
-- references, not typed names.
-- ============================================================================

alter table public.permissions    add column if not exists zone_id text references public.locations(id) on delete set null;
alter table public.handover_tasks add column if not exists zone_id text references public.locations(id) on delete set null;

grant select, insert, update, delete on public.permissions to authenticated;
grant select, insert, update, delete on public.handover_tasks to authenticated;

/* The view the handover screens read carries the zone, added at the end so the
   columns the screens already use keep their places. */
create or replace view public.handover_tasks_live as
  select t.id, t.task, t.owner_id, t.owner_name, t.description, t.deadline_date,
         t.special_notes, t.status, t.origin_day, t.origin_shift, t.responsible_day,
         t.responsible_shift, t.created_by, t.created_by_name, t.created_at,
         t.closed_by, t.closed_by_name, t.closed_at, t.overdue_at_close, t.updated_at,
         case when t.status = 'closed' then coalesce(t.overdue_at_close, 0)
              else public.smao_overdue_shifts(t.deadline_date) end as overdue_shifts,
         case when t.status = 'closed' then coalesce(t.overdue_at_close, 0)
              else public.smao_overdue_days(t.deadline_date) end as overdue_days,
         to_char((t.created_at at time zone 'Africa/Cairo'), 'YYYY-MM') as cairo_month,
         t.zone_id,
         l.name as zone_name
    from public.handover_tasks t
    left join public.locations l on l.id = t.zone_id;

grant select on public.handover_tasks_live to authenticated;
