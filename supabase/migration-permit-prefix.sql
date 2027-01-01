-- A permit always prints a prefixed serial. A row whose prefix was never
-- stored (made before the prefix was written, or inserted by hand) gets the
-- prefix of its own kind, so the sheet reads MI-9001 and never "-9001".

create or replace function perm_prefix_fill() returns trigger
language plpgsql as $$
begin
  if NEW.prefix is null or btrim(NEW.prefix) = '' then
    NEW.prefix := case NEW.kind
      when 'entry'   then 'MI'
      when 'exit'    then 'ME'
      when 'labour'  then 'LP'
      when 'vehicle' then 'VE'
      else NEW.prefix
    end;
  end if;
  return NEW;
end $$;

drop trigger if exists perm_prefix_fill on permissions;
create trigger perm_prefix_fill
  before insert or update on permissions
  for each row execute function perm_prefix_fill();

update permissions set prefix = case kind
    when 'entry' then 'MI' when 'exit' then 'ME'
    when 'labour' then 'LP' when 'vehicle' then 'VE' end
  where (prefix is null or btrim(prefix) = '')
    and kind in ('entry','exit','labour','vehicle');

-- The one test permit was inserted by hand without its prefix.
update permissions set prefix = 'MI' where kind = 'entry' and serial = 9001
  and (prefix is null or btrim(prefix) = '');
