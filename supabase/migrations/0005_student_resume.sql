-- Applied to the Harris Scholars project on November 8, 2026 (approved by Gideon).
-- A student may attach a résumé as well as a transcript, only to their own application and only while it can
-- still be edited. Letters stay off limits: the student can never add or see one.
-- Students can already read their own files that are not letters, so they can see their own résumé.
drop policy files_student_insert on files;
create policy files_student_insert on files for insert
  with check (public.owns_application(application_id) and public.student_can_edit(application_id)
              and kind in ('transcript', 'resume') and student_uploaded and uploaded_by_user = auth.uid());
