-- A policy or procedure number is a prefix and at least one part after it:
-- POL-SEC-01 names a document, "POL-" names nothing. The form already refuses
-- it; this makes the database refuse it too, whatever writes the row.
alter table policy_documents drop constraint if exists policy_documents_number_shape;
alter table policy_documents add constraint policy_documents_number_shape
  check (number ~ '^[A-Z]{2,6}-[A-Z0-9]+(-[A-Z0-9]+)*$');
