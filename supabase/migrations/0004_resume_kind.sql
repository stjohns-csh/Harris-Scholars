-- Applied to the Harris Scholars project on November 8, 2026 (approved by Gideon).
-- A new kind of file: the résumé a student may attach in part 4 instead of typing in their jobs.
-- This is its own migration because a new enum value cannot be used in the same transaction that adds it.
alter type file_kind add value if not exists 'resume';
