-- Seed for the 2027 cycle. DRAFT. Dates and rubric rows come from the plan document and the two rubric PDFs
-- as summarized there. Check every row against the PDFs before real use.
-- The vocational rubric is an April 2024 draft: every vocational row is marked is_draft.

insert into cycles (year, opens_at, deadline_at, fix_window_ends_at, is_open)
values (
  2027,
  '2027-01-01 00:00:00 America/New_York',                  -- applications open Friday, January 1, 2027
  '2027-04-16 23:59:00 America/New_York',                  -- Friday, April 16, 2027, 11:59 p.m. Eastern
  '2027-04-23 23:59:00 America/New_York',                  -- Friday, April 23, 2027, five business days later
  false
);

-- Academic: 7 rows, 32 points at most (before qualifiers, whose scoring is an open decision)
insert into rubric_rows (cycle_id, track, key, label, hint, options, points, max_points, sort)
select c.id, 'academic', v.key, v.label, v.hint, v.options::jsonb, v.points::jsonb, v.max_points, v.sort
from cycles c,
(values
  ('essay',                   'Essay',                      'Essay of up to 500 words',                  '["1","2","3","4","5"]',                  null,                                                                  5, 1),
  ('academic_average',        'Academic average',           '2.0 (C) to 4.0 (A), in half-point steps',   '["2.0","2.5","3.0","3.5","4.0"]',        '{"2.0":1,"2.5":2,"3.0":3,"3.5":4,"4.0":5}',                           5, 2),
  ('recommendations',         'Recommendations',            'One or two',                                '["1","2"]',                              null,                                                                  2, 3),
  ('school_activities',       'School activities',          'One to five activities',                    '["1","2","3","4","5"]',                  null,                                                                  5, 4),
  ('community_service',       'Community and faith service','One to five activities',                    '["1","2","3","4","5"]',                  null,                                                                  5, 5),
  ('educational_achievements','Educational achievements',   'One to five achievements',                  '["1","2","3","4","5"]',                  null,                                                                  5, 6),
  ('work_military',           'Work or military service',   'None, minimal, contributed, significant, outstanding', '["1","2","3","4","5"]',     null,                                                                  5, 7)
) as v(key, label, hint, options, points, max_points, sort)
where c.year = 2027;

-- Vocational: DRAFT rows from the plan document's summary. 29 points at most.
insert into rubric_rows (cycle_id, track, key, label, hint, options, max_points, sort, is_draft)
select c.id, 'vocational', v.key, v.label, v.hint, v.options::jsonb, v.max_points, v.sort, true
from cycles c,
(values
  ('essay',                   'Essay',                          'Essay of up to 500 words',                                     '["1","2","3","4","5"]', 5, 1),
  ('grades',                  'Grades (GPA band)',              'Band labels will come from the final vocational rubric',       '["1","2","3","4","5"]', 5, 2),
  ('references',              'References',                     'One or two',                                                   '["1","2"]',             2, 3),
  ('school_activities',       'School activities',              'One to five activities',                                       '["1","2","3","4","5"]', 5, 4),
  ('community_service',       'Community and faith service',    'One to five activities',                                       '["1","2","3","4","5"]', 5, 5),
  ('achievements',            'Educational and occupational achievements', 'One to five achievements',                         '["1","2","3","4","5"]', 5, 6),
  ('work_military',           'Work or military service',       '1 some contribution, 2 significant contribution',              '["1","2"]',             2, 7)
) as v(key, label, hint, options, max_points, sort)
where c.year = 2027;
