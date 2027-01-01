-- A procedure's steps are replaced when the document is saved again, so the
-- app needs to remove the old lines as well as add the new ones.
grant delete on public.policy_steps to authenticated;
drop policy if exists policy_steps_delete on public.policy_steps;
create policy policy_steps_delete on public.policy_steps for delete to authenticated
  using (public.smao_is_staff());
