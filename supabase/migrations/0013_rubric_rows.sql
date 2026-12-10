-- The two scoring rubrics, as data. Academic is the committee's rubric from last cycle; vocational is the April 2024 draft.
-- Points follow the rubric's own column numbers (1 to 5). How the points are weighted or totaled is still an open decision for the committee,
-- so every row here is a plain count and the screen says the total is provisional.
-- "Qualifiers" (descent, heritage, citizenship, diploma) are recorded on the score but are not counted yet.
-- Rows are per cycle: copy these for a new cycle with the same insert.

create or replace function public.seed_rubric_rows(p_cycle uuid) returns void
  language plpgsql security definer set search_path = public as
$$
begin
  insert into public.rubric_rows (cycle_id, track, key, label, hint, options, points, max_points, sort, is_draft) values
  (p_cycle, 'academic', 'essay',        'Essay', '1: no organization or logic, little evidence of a position, unreadable. 3: a position with some competence, with some major flaws. 5: insightful, precise, well articulated, mastery of effective writing.',
     '["1","2","3","4","5"]', null, 5, 10, false),
  (p_cycle, 'academic', 'gpa',          'Academic average', 'Choose the nearest grade the applicant has reached. 2.0 is a C, 3.0 a B, 4.0 an A.',
     '["2.0","2.5","3.0","3.5","4.0"]', '{"2.0":1,"2.5":2,"3.0":3,"3.5":4,"4.0":5}', 5, 20, false),
  (p_cycle, 'academic', 'recs',         'Recommendations', 'Score each letter you have read. 1 or 2.',
     '["1","2"]', null, 2, 30, false),
  (p_cycle, 'academic', 'school',       'School activities', 'How many school activities the applicant lists (1 to 5).',
     '["1","2","3","4","5"]', null, 5, 40, false),
  (p_cycle, 'academic', 'community',    'Community and faith service', 'How many community or faith-based services the applicant performed (1 to 5).',
     '["1","2","3","4","5"]', null, 5, 50, false),
  (p_cycle, 'academic', 'achievements', 'Educational achievements', 'How many honors or achievements (1 to 5).',
     '["1","2","3","4","5"]', null, 5, 60, false),
  (p_cycle, 'academic', 'work',         'Work experience or military service', 'None, minimal, contributed, significant, or outstanding. Points follow the rubric columns, 1 for none to 5 for outstanding.',
     '["none","minimal","contributed","significant","outstanding"]', '{"none":1,"minimal":2,"contributed":3,"significant":4,"outstanding":5}', 5, 70, false),

  (p_cycle, 'vocational', 'essay',        'Essay', '1: little or no organization, little evidence of a position. 3: shows a position and competence in analysis and writing. 5: insightful, organized, persuasive, mastery of effective writing.',
     '["1","2","3","4","5"]', null, 5, 10, true),
  (p_cycle, 'vocational', 'gpa',          'Grade average', 'Choose the nearest average the applicant has reached, from 2.0 to 4.0.',
     '["2.0","2.5","3.0","3.5","3.75-4.0"]', '{"2.0":1,"2.5":2,"3.0":3,"3.5":4,"3.75-4.0":5}', 5, 20, true),
  (p_cycle, 'vocational', 'recs',         'References and support letters', 'Score each letter you have read. 1 or 2.',
     '["1","2"]', null, 2, 30, true),
  (p_cycle, 'vocational', 'school',       'School activities', 'How many school activities the applicant lists (1 to 5).',
     '["1","2","3","4","5"]', null, 5, 40, true),
  (p_cycle, 'vocational', 'community',    'Community and faith service', 'How many community or faith-based services the applicant performed (1 to 5).',
     '["1","2","3","4","5"]', null, 5, 50, true),
  (p_cycle, 'vocational', 'achievements', 'Educational and occupational achievements', 'How many achievements (1 to 5).',
     '["1","2","3","4","5"]', null, 5, 60, true),
  (p_cycle, 'vocational', 'work',         'Work experience or military service', 'The rubric offers 1 (some contribution) or 2 (significant contribution). "None" is added here, worth 0, so a reviewer can record no experience.',
     '["none","some","significant"]', '{"none":0,"some":1,"significant":2}', 2, 70, true)
  on conflict (cycle_id, track, key) do nothing;
end
$$;
revoke all on function public.seed_rubric_rows(uuid) from public, anon, authenticated;
grant execute on function public.seed_rubric_rows(uuid) to service_role;

select public.seed_rubric_rows(id) from public.cycles;
