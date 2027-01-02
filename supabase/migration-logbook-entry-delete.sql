-- A deputy may delete an entry from a shift that is still open, or one that was
-- returned to be corrected. A submitted or reviewed shift is closed to it.
drop policy if exists logbook_entries_delete on logbook_entries;
create policy logbook_entries_delete on logbook_entries
  for delete to authenticated
  using (is_staff() and exists (
    select 1 from logbooks l
    where l.id = logbook_entries.logbook_id
      and l.status = any (array['open'::text, 'returned'::text])
  ));
