-- The chair can hold a reader's assignments by email for someone who has not signed in yet (0012 made the table, readable only).
-- Only an address that is on the staff list may be used, so a typo cannot park work under a stranger's email.
-- The first sign-in of that person turns these into real assignments (trigger profiles_assign, 0012).

create policy pending_assignments_chair_insert on public.pending_assignments
  for insert with check (
    public.is_chair_or_admin()
    and exists (select 1 from public.staff_invites i where i.email = pending_assignments.reviewer_email)
  );

create policy pending_assignments_chair_delete on public.pending_assignments
  for delete using (public.is_chair_or_admin());

revoke update on public.pending_assignments from anon, authenticated;
