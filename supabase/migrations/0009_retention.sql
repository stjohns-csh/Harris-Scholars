-- Step 6: closing a cycle, keeping records, and deleting personal data.
--
-- What this adds:
--   1. A cycle can be CLOSED by the chair. A closed cycle is read-only for every signed-in person (reviewers, the chair,
--      students). The chair can REOPEN it until its personal data has been deleted.
--   2. The chair records that the cycle has been EXPORTED (spreadsheets and PDF packets saved to the diocese's records).
--      Deleting a whole cycle is refused until that is recorded.
--   3. Deletion is always a REQUEST that waits 24 hours before it can run, and can be cancelled until it has run.
--      The 24 hours is enforced here in the database, not in a web page. Only the scheduled server function can run a
--      request, and only after the wait.
--   4. When a cycle's retention period ends, the scheduled function files the same kind of request (also with the 24-hour wait).
--
-- What a cycle cleanup keeps: the cycle, each application's number, track, status and dates, scores (numbers only),
-- rankings, decisions, and the recipients list. It removes: answers, essays, pledge names, parent emails, uploaded files,
-- letter and transcript requests, reviewer comments, counselor and recommender records, and messages about the applicant.
-- Files in private storage are removed by the server function BEFORE the database rows are changed.

------------------------------------------------------------------ cycle columns
alter table public.cycles
  add column closed_at              timestamptz,
  add column closed_by              uuid references public.profiles (id) on delete set null,
  add column retention_months       integer check (retention_months between 1 and 120),
  add column purge_delete_accounts  boolean not null default false,  -- also delete student sign-ins that have no other application
  add column exported_at            timestamptz,
  add column exported_by            uuid references public.profiles (id) on delete set null,
  add column purged_at              timestamptz,
  add column overdue_notice_at      timestamptz;

alter table public.applications add column purged_at timestamptz;

-- A purged application no longer has a student behind it.
alter table public.applications drop constraint portal_apps_have_student;
alter table public.applications add constraint portal_apps_have_student
  check (source = 'mailed' or student_id is not null or purged_at is not null);

-- A message about one applicant goes when that applicant's records go.
alter table public.messages drop constraint messages_application_id_fkey;
alter table public.messages add constraint messages_application_id_fkey
  foreign key (application_id) references public.applications (id) on delete cascade;

------------------------------------------------------------------ the lock
-- Any signed-in person (including the chair) is refused when they try to change something that belongs to a closed cycle.
-- Server functions (no signed-in person) are not affected: they send reminders and run cleanups.
create function public.guard_closed_cycle() returns trigger
  language plpgsql security definer set search_path = public as
$$
declare
  r jsonb;
  cyc uuid;
begin
  if auth.uid() is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'DELETE' then r := to_jsonb(old); else r := to_jsonb(new); end if;
  cyc := nullif(r ->> 'cycle_id', '')::uuid;
  if cyc is null and nullif(r ->> 'application_id', '') is not null then
    select cycle_id into cyc from public.applications where id = (r ->> 'application_id')::uuid;
  end if;
  if cyc is not null and exists (select 1 from public.cycles where id = cyc and closed_at is not null) then
    raise exception 'This cycle is closed. The chair can reopen it.' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end
$$;

create trigger closed_guard before insert or update or delete on public.applications  for each row execute function public.guard_closed_cycle();
create trigger closed_guard before insert or update or delete on public.scores        for each row execute function public.guard_closed_cycle();
create trigger closed_guard before insert or update or delete on public.rankings      for each row execute function public.guard_closed_cycle();
create trigger closed_guard before insert or update or delete on public.assignments   for each row execute function public.guard_closed_cycle();
create trigger closed_guard before insert or update or delete on public.conflicts     for each row execute function public.guard_closed_cycle();
create trigger closed_guard before insert or update or delete on public.files         for each row execute function public.guard_closed_cycle();
create trigger closed_guard before insert or update or delete on public.upload_requests for each row execute function public.guard_closed_cycle();
create trigger closed_guard before insert or update or delete on public.decisions     for each row execute function public.guard_closed_cycle();
create trigger closed_guard before insert or update or delete on public.notices       for each row execute function public.guard_closed_cycle();
create trigger closed_guard before insert or update or delete on public.recipients    for each row execute function public.guard_closed_cycle();

------------------------------------------------------------------ deletion requests
create table public.deletion_requests (
  id               uuid primary key default gen_random_uuid(),
  scope            text not null check (scope in ('cycle', 'applicant')),
  cycle_id         uuid references public.cycles (id),
  application_id   uuid,                       -- no link on purpose: the application is gone once this has run
  applicant_label  text,                       -- for example "Applicant #0012". Never a name.
  delete_account   boolean not null default false,
  reason           text,                       -- cleared when the request has run
  source           text not null default 'chair' check (source in ('chair', 'schedule')),
  requested_by     uuid references public.profiles (id) on delete set null,
  requested_at     timestamptz not null default now(),
  execute_after    timestamptz not null,
  notified_at      timestamptz,
  cancelled_at     timestamptz,
  cancelled_by     uuid references public.profiles (id) on delete set null,
  executed_at      timestamptz,
  attempts         integer not null default 0,
  last_error       text,
  constraint deletion_target check (
    (scope = 'cycle' and cycle_id is not null) or (scope = 'applicant' and application_id is not null)
  )
);
create unique index deletion_one_open_per_cycle on public.deletion_requests (cycle_id)
  where scope = 'cycle' and cancelled_at is null and executed_at is null;
create unique index deletion_one_open_per_applicant on public.deletion_requests (application_id)
  where scope = 'applicant' and cancelled_at is null and executed_at is null;

alter table public.deletion_requests enable row level security;
revoke all on public.deletion_requests from anon;
revoke insert, update, delete on public.deletion_requests from authenticated;
create policy deletion_requests_chair_read on public.deletion_requests
  for select using (public.is_chair_or_admin());

------------------------------------------------------------------ chair actions (checked inside, callable when signed in)
create function public.close_cycle(p_cycle uuid, p_retention_months integer, p_delete_accounts boolean default false)
  returns void language plpgsql security definer set search_path = public as
$$
declare c public.cycles;
begin
  if not public.is_chair_or_admin() then raise exception 'Only the chair can do this' using errcode = '42501'; end if;
  select * into c from public.cycles where id = p_cycle for update;
  if not found then raise exception 'No such cycle'; end if;
  if c.closed_at is not null then raise exception 'This cycle is already closed'; end if;
  if p_retention_months is null or p_retention_months < 1 or p_retention_months > 120 then
    raise exception 'Choose how many months to keep the records (1 to 120)';
  end if;
  update public.cycles
     set closed_at = now(), closed_by = auth.uid(), is_open = false,
         retention_months = p_retention_months, purge_delete_accounts = coalesce(p_delete_accounts, false),
         exported_at = null, exported_by = null, overdue_notice_at = null
   where id = p_cycle;
  insert into public.activity_log (actor_id, action, detail)
  values (auth.uid(), 'cycle_closed', jsonb_build_object('year', c.year, 'retention_months', p_retention_months));
end
$$;

create function public.reopen_cycle(p_cycle uuid) returns void
  language plpgsql security definer set search_path = public as
$$
declare c public.cycles;
begin
  if not public.is_chair_or_admin() then raise exception 'Only the chair can do this' using errcode = '42501'; end if;
  select * into c from public.cycles where id = p_cycle for update;
  if not found then raise exception 'No such cycle'; end if;
  if c.closed_at is null then raise exception 'This cycle is not closed'; end if;
  if c.purged_at is not null then raise exception 'This cycle''s personal data has been deleted and it cannot be reopened'; end if;
  if exists (select 1 from public.deletion_requests where cycle_id = p_cycle and cancelled_at is null and executed_at is null) then
    raise exception 'Cancel the scheduled deletion first';
  end if;
  update public.cycles set closed_at = null, closed_by = null, exported_at = null, exported_by = null, overdue_notice_at = null
   where id = p_cycle;
  insert into public.activity_log (actor_id, action, detail)
  values (auth.uid(), 'cycle_reopened', jsonb_build_object('year', c.year));
end
$$;

-- The chair says the records have been saved. The system cannot see where she saved them; this is her word.
create function public.record_cycle_export(p_cycle uuid) returns void
  language plpgsql security definer set search_path = public as
$$
declare c public.cycles;
begin
  if not public.is_chair_or_admin() then raise exception 'Only the chair can do this' using errcode = '42501'; end if;
  select * into c from public.cycles where id = p_cycle for update;
  if not found then raise exception 'No such cycle'; end if;
  if c.closed_at is null then raise exception 'Close the cycle first'; end if;
  update public.cycles set exported_at = now(), exported_by = auth.uid() where id = p_cycle;
  insert into public.activity_log (actor_id, action, detail)
  values (auth.uid(), 'cycle_export_recorded', jsonb_build_object('year', c.year));
end
$$;

create function public.request_cycle_deletion(p_cycle uuid, p_confirm text, p_delete_accounts boolean default false)
  returns uuid language plpgsql security definer set search_path = public as
$$
declare c public.cycles; new_id uuid;
begin
  if not public.is_chair_or_admin() then raise exception 'Only the chair can do this' using errcode = '42501'; end if;
  select * into c from public.cycles where id = p_cycle for update;
  if not found then raise exception 'No such cycle'; end if;
  if c.closed_at is null then raise exception 'Close the cycle first'; end if;
  if c.exported_at is null then raise exception 'Save the records and record the export first'; end if;
  if c.purged_at is not null then raise exception 'This cycle''s personal data has already been deleted'; end if;
  if p_confirm is distinct from ('DELETE ' || c.year::text) then
    raise exception 'The confirmation words did not match';
  end if;
  insert into public.deletion_requests (scope, cycle_id, delete_account, requested_by, execute_after)
  values ('cycle', p_cycle, coalesce(p_delete_accounts, false), auth.uid(), now() + interval '24 hours')
  returning id into new_id;
  insert into public.activity_log (actor_id, action, detail)
  values (auth.uid(), 'deletion_requested', jsonb_build_object('scope', 'cycle', 'year', c.year, 'request', new_id));
  return new_id;
end
$$;

create function public.request_applicant_deletion(p_app uuid, p_confirm text, p_delete_account boolean default false, p_reason text default null)
  returns uuid language plpgsql security definer set search_path = public as
$$
declare a public.applications; label text; new_id uuid;
begin
  if not public.is_chair_or_admin() then raise exception 'Only the chair can do this' using errcode = '42501'; end if;
  select * into a from public.applications where id = p_app;
  if not found then raise exception 'No such application'; end if;
  label := 'Applicant #' || lpad(a.applicant_number::text, 4, '0');
  if p_confirm is distinct from ('DELETE ' || label) then
    raise exception 'The confirmation words did not match';
  end if;
  insert into public.deletion_requests (scope, cycle_id, application_id, applicant_label, delete_account, reason, requested_by, execute_after)
  values ('applicant', a.cycle_id, p_app, label, coalesce(p_delete_account, false), left(p_reason, 500), auth.uid(), now() + interval '24 hours')
  returning id into new_id;
  insert into public.activity_log (actor_id, action, application_id, detail)
  values (auth.uid(), 'deletion_requested', p_app, jsonb_build_object('scope', 'applicant', 'request', new_id));
  return new_id;
end
$$;

create function public.cancel_deletion(p_request uuid) returns void
  language plpgsql security definer set search_path = public as
$$
declare d public.deletion_requests;
begin
  if not public.is_chair_or_admin() then raise exception 'Only the chair can do this' using errcode = '42501'; end if;
  select * into d from public.deletion_requests where id = p_request for update;
  if not found then raise exception 'No such request'; end if;
  if d.executed_at is not null then raise exception 'This deletion has already been carried out'; end if;
  if d.cancelled_at is not null then return; end if;
  update public.deletion_requests set cancelled_at = now(), cancelled_by = auth.uid() where id = p_request;
  insert into public.activity_log (actor_id, action, detail)
  values (auth.uid(), 'deletion_cancelled', jsonb_build_object('scope', d.scope, 'request', p_request));
end
$$;

------------------------------------------------------------------ server-only actions (service role)
-- Files requests for cycles whose retention period has ended. Each still waits 24 hours.
-- Returns the cycles that are past retention but have no recorded export, so the chair can be reminded.
create function public.schedule_due_purges() returns table (cycle_id uuid, year integer, outcome text)
  language plpgsql security definer set search_path = public as
$$
declare c record;
begin
  for c in
    select * from public.cycles
     where closed_at is not null and purged_at is null and retention_months is not null
       and closed_at + make_interval(months => retention_months) <= now()
       and not exists (select 1 from public.deletion_requests d
                        where d.cycle_id = cycles.id and d.scope = 'cycle' and d.cancelled_at is null and d.executed_at is null)
  loop
    if c.exported_at is null then
      cycle_id := c.id; year := c.year; outcome := 'needs_export';
      return next;
    else
      insert into public.deletion_requests (scope, cycle_id, delete_account, source, execute_after)
      values ('cycle', c.id, c.purge_delete_accounts, 'schedule', now() + interval '24 hours');
      insert into public.activity_log (action, detail) values ('deletion_requested', jsonb_build_object('scope', 'cycle', 'year', c.year, 'source', 'schedule'));
      cycle_id := c.id; year := c.year; outcome := 'scheduled';
      return next;
    end if;
  end loop;
end
$$;

-- Requests that are due: not cancelled, not run, and past their 24 hours.
create function public.due_deletions() returns setof public.deletion_requests
  language sql stable security definer set search_path = public as
$$
  select * from public.deletion_requests
   where cancelled_at is null and executed_at is null and execute_after <= now()
   order by execute_after
$$;

-- Blanks a closed cycle's personal data. Call only after the cycle's files have been removed from storage.
-- Refuses unless this request is genuine, due, not cancelled, and the cycle is closed and exported.
create function public.purge_cycle(p_request uuid) returns jsonb
  language plpgsql security definer set search_path = public as
$$
declare
  d public.deletion_requests;
  c public.cycles;
  app_ids uuid[];
  student_ids uuid[];
  gone_students uuid[] := '{}';
  n_apps integer;
begin
  select * into d from public.deletion_requests where id = p_request for update;
  if not found or d.scope <> 'cycle' then raise exception 'No such cycle deletion request'; end if;
  if d.cancelled_at is not null then raise exception 'That deletion was cancelled'; end if;
  if d.executed_at is not null then raise exception 'That deletion has already been carried out'; end if;
  if d.execute_after > now() then raise exception 'The 24-hour wait is not over'; end if;
  select * into c from public.cycles where id = d.cycle_id for update;
  if c.closed_at is null or c.exported_at is null then raise exception 'The cycle must be closed and exported first'; end if;
  if c.purged_at is not null then raise exception 'This cycle has already been cleaned up'; end if;

  select coalesce(array_agg(id), '{}'), coalesce(array_agg(student_id) filter (where student_id is not null), '{}')
    into app_ids, student_ids
    from public.applications where cycle_id = c.id;
  n_apps := coalesce(array_length(app_ids, 1), 0);

  delete from public.upload_requests where application_id = any (app_ids);
  delete from public.files           where application_id = any (app_ids);
  delete from public.notices         where application_id = any (app_ids);
  delete from public.conflicts       where application_id = any (app_ids);
  delete from public.messages        where application_id = any (app_ids);
  update public.scores set comment = null where application_id = any (app_ids);
  update public.activity_log set detail = '{}'::jsonb where application_id = any (app_ids);
  update public.applications
     set answers = '{}'::jsonb, essay = null, pledge_name = null, pledge_signed_at = null,
         guardian_email = null, problem_message = null, student_id = null, purged_at = now()
   where cycle_id = c.id;
  -- Counselors and recommenders who no longer have any request pending anywhere.
  delete from public.uploaders u where not exists (select 1 from public.upload_requests r where r.uploader_id = u.id)
    and not exists (select 1 from public.files f where f.uploaded_by_uploader = u.id);

  if d.delete_account then
    select coalesce(array_agg(p.id), '{}') into gone_students
      from public.profiles p
     where p.id = any (student_ids) and p.role = 'student'
       and not exists (select 1 from public.applications a where a.student_id = p.id);
  end if;

  update public.cycles set purged_at = now() where id = c.id;
  update public.deletion_requests set executed_at = now(), last_error = null, reason = null where id = d.id;
  insert into public.activity_log (action, detail)
  values ('cycle_purged', jsonb_build_object('year', c.year, 'applications', n_apps, 'request', d.id));
  return jsonb_build_object('applications', n_apps, 'student_accounts_to_delete', to_jsonb(gone_students));
end
$$;

-- Removes one applicant completely. Call only after their files have been removed from storage.
create function public.purge_applicant(p_request uuid) returns jsonb
  language plpgsql security definer set search_path = public as
$$
declare
  d public.deletion_requests;
  a public.applications;
  gone_student uuid;
begin
  select * into d from public.deletion_requests where id = p_request for update;
  if not found or d.scope <> 'applicant' then raise exception 'No such applicant deletion request'; end if;
  if d.cancelled_at is not null then raise exception 'That deletion was cancelled'; end if;
  if d.executed_at is not null then raise exception 'That deletion has already been carried out'; end if;
  if d.execute_after > now() then raise exception 'The 24-hour wait is not over'; end if;

  select * into a from public.applications where id = d.application_id;
  if found then
    delete from public.messages where application_id = a.id;
    update public.activity_log set detail = '{}'::jsonb where application_id = a.id;
    delete from public.applications where id = a.id;  -- files, requests, scores, rankings, decision, notices and assignments follow
    delete from public.uploaders u where not exists (select 1 from public.upload_requests r where r.uploader_id = u.id)
    and not exists (select 1 from public.files f where f.uploaded_by_uploader = u.id);
    if d.delete_account and a.student_id is not null
       and exists (select 1 from public.profiles p where p.id = a.student_id and p.role = 'student')
       and not exists (select 1 from public.applications x where x.student_id = a.student_id) then
      gone_student := a.student_id;
    end if;
  end if;

  update public.deletion_requests set executed_at = now(), last_error = null, reason = null where id = d.id;
  insert into public.activity_log (action, detail)
  values ('applicant_deleted', jsonb_build_object('label', d.applicant_label, 'request', d.id));
  return jsonb_build_object('student_account_to_delete', gone_student);
end
$$;

------------------------------------------------------------------ who may call what
revoke execute on function public.guard_closed_cycle() from public, anon, authenticated;

revoke execute on function
  public.close_cycle(uuid, integer, boolean),
  public.reopen_cycle(uuid),
  public.record_cycle_export(uuid),
  public.request_cycle_deletion(uuid, text, boolean),
  public.request_applicant_deletion(uuid, text, boolean, text),
  public.cancel_deletion(uuid)
  from public, anon;
grant execute on function
  public.close_cycle(uuid, integer, boolean),
  public.reopen_cycle(uuid),
  public.record_cycle_export(uuid),
  public.request_cycle_deletion(uuid, text, boolean),
  public.request_applicant_deletion(uuid, text, boolean, text),
  public.cancel_deletion(uuid)
  to authenticated;

revoke execute on function
  public.schedule_due_purges(),
  public.due_deletions(),
  public.purge_cycle(uuid),
  public.purge_applicant(uuid)
  from public, anon, authenticated;
grant execute on function
  public.schedule_due_purges(),
  public.due_deletions(),
  public.purge_cycle(uuid),
  public.purge_applicant(uuid)
  to service_role;
