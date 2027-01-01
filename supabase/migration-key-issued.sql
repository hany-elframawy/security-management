-- A key record carries the day it was issued, beside the day its next
-- inspection or service falls due, so the register can say what is about to
-- lapse. Rows made before this column existed take the day they were saved.
alter table keys_register add column if not exists issued_on date;
update keys_register set issued_on = created_at::date where issued_on is null;
