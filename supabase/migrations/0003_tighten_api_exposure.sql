-- Applied to the Harris Scholars project on November 6, 2026.
-- Trigger functions never need to be callable through the API.
revoke execute on function public.guard_application_status() from public, anon, authenticated;
revoke execute on function public.guard_profile_role()       from public, anon, authenticated;
revoke execute on function public.guard_decision_lock()      from public, anon, authenticated;

-- Signed-out visitors may read only the public things: cycle dates and published recipients.
revoke all on all tables in schema public from anon;
grant select on cycles, recipients to anon;
alter default privileges in schema public revoke all on tables from anon;
