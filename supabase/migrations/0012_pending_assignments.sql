-- Reviewer assignments made before the reviewer has an account are held by email address.
-- The first time that person signs in (their profile is created), the held assignments become real ones.
-- The email is read from the confirmed sign-in record, never from anything the browser sends.

create table public.pending_assignments (
  application_id uuid not null references public.applications (id) on delete cascade,
  reviewer_email text not null check (reviewer_email = lower(reviewer_email)),
  round          smallint not null default 1 check (round in (1, 2)),
  created_at     timestamptz not null default now(),
  primary key (application_id, reviewer_email, round)
);
alter table public.pending_assignments enable row level security;
create policy pending_assignments_chair_read on public.pending_assignments
  for select using (public.is_chair_or_admin());

create function public.apply_pending_assignments(p_user uuid) returns integer
  language plpgsql security definer set search_path = public, auth as
$$
declare
  who text;
  n integer;
begin
  select lower(email) into who from auth.users where id = p_user;
  if who is null then return 0; end if;
  if not exists (select 1 from public.profiles where id = p_user and role in ('reviewer', 'chair', 'administrator')) then
    return 0;
  end if;
  insert into public.assignments (application_id, reviewer_id, round)
    select pa.application_id, p_user, pa.round from public.pending_assignments pa where pa.reviewer_email = who
    on conflict do nothing;
  get diagnostics n = row_count;
  delete from public.pending_assignments where reviewer_email = who;
  return n;
end
$$;
revoke all on function public.apply_pending_assignments(uuid) from public, anon, authenticated;
grant execute on function public.apply_pending_assignments(uuid) to service_role;

create function public.profiles_after_insert_assign() returns trigger
  language plpgsql security definer set search_path = public, auth as
$$
begin
  perform public.apply_pending_assignments(new.id);
  return new;
end
$$;
revoke all on function public.profiles_after_insert_assign() from public, anon, authenticated;
create trigger profiles_assign after insert on public.profiles
  for each row execute function public.profiles_after_insert_assign();
