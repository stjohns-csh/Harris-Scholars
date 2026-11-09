-- Applied to the Harris Scholars project on November 8, 2026 (approved by Gideon).
-- Storage half of 0005: allow the folder "resume" next to "transcript" for a student's own application.
-- Not covered by the local test (it needs the storage schema); still needs a real upload test.
drop policy files_student_upload on storage.objects;
create policy files_student_upload on storage.objects for insert
  with check (
    bucket_id = 'application-files'
    and public.student_can_edit(((storage.foldername(name))[1])::uuid)
    and (storage.foldername(name))[2] in ('transcript', 'resume')
  );
