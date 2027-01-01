-- A revision displaces the one in force only when it is itself in force.
--
-- Before this, starting a revision marked the revision it came from as
-- superseded straight away, while the new one was still only a draft. An
-- abandoned draft then left the document that is actually in force marked
-- superseded, which is the wrong way round.
--
-- Now nothing is written when a revision is started. The moment a revision
-- becomes effective, every earlier revision of the same number that is in
-- force or still in approval is marked superseded and points at it. The app
-- does not do this itself, so no screen can skip it.

create or replace function policy_supersede_previous() returns trigger
language plpgsql as $$
begin
  if new.status = 'effective' then
    update policy_documents p
       set status = 'superseded',
           superseded_by = new.id
     where p.number = new.number
       and p.id <> new.id
       and p.revision < new.revision
       and p.status in ('effective', 'awaiting_om', 'awaiting_ceo');
  end if;
  return new;
end $$;

drop trigger if exists policy_docs_supersede on policy_documents;
create trigger policy_docs_supersede
  after insert or update of status on policy_documents
  for each row execute function policy_supersede_previous();
