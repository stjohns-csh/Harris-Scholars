-- Private file storage. Applied November 6, 2026. Not covered by the local test (it needs the storage schema); the file-access rules still need a real upload test.
-- Test it on a real Supabase project before relying on it.
--
-- Path convention: <application_id>/<folder>/<file name>
--   folder is one of: transcript, letters, scans, other
-- Counselors and recommenders upload through a server function (service role), not through these policies.

insert into storage.buckets (id, name, public)
values ('application-files', 'application-files', false)
on conflict (id) do nothing;

-- Chair and administrator: everything
create policy files_chair_all on storage.objects for all
  using (bucket_id = 'application-files' and public.is_chair_or_admin())
  with check (bucket_id = 'application-files' and public.is_chair_or_admin());

-- Reviewer: only assigned, Ready-for-review applications
create policy files_reviewer_read on storage.objects for select
  using (bucket_id = 'application-files' and public.reviewer_can_see(((storage.foldername(name))[1])::uuid));

-- Student: read their own, never letters; upload only a transcript to their own application
create policy files_student_read on storage.objects for select
  using (
    bucket_id = 'application-files'
    and public.owns_application(((storage.foldername(name))[1])::uuid)
    and (storage.foldername(name))[2] <> 'letters'
  );
create policy files_student_upload on storage.objects for insert
  with check (
    bucket_id = 'application-files'
    and public.student_can_edit(((storage.foldername(name))[1])::uuid)
    and (storage.foldername(name))[2] = 'transcript'
  );
