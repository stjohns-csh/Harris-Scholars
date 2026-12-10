-- Step 7: approved reviewers (and, later, the chair) are listed by email BEFORE they have an account.
-- The first time someone signs in with a listed email, their profile gets the listed role instead of "student".
-- Nothing is emailed by this. Sign-in is still by emailed link, sent only when the person asks for it.
--
-- Safety: the role comes from the email the sign-in system has CONFIRMED (auth.users), never from what the browser says,
-- so typing someone else's address into a profile does nothing. Only students are promoted; no one is ever demoted.

create table public.staff_invites (
  email       text primary key check (email = lower(email)),
  role        app_role not null check (role in ('reviewer', 'chair', 'administrator')),
  full_name   text,
  created_at  timestamptz not null default now()
);
alter table public.staff_invites enable row level security;
revoke all on public.staff_invites from anon;
create policy staff_invites_read on public.staff_invites for select using (public.is_chair_or_admin());
-- Changes are made by the database owner (or an administrator through a future screen), not by the chair's browser.
create policy staff_invites_admin_all on public.staff_invites for all using (public.is_admin()) with check (public.is_admin());

-- The role guard lets this one function change a role, and only while it runs.
create or replace function public.guard_profile_role() returns trigger
  language plpgsql security definer set search_path = public as
$$
begin
  if new.role is distinct from old.role and not public.is_admin() and auth.uid() is not null
     and coalesce(current_setting('app.staff_invite', true), '') <> 'on' then
    raise exception 'Only an administrator can change a role' using errcode = '42501';
  end if;
  return new;
end
$$;

-- Promotes one profile if its CONFIRMED sign-in email is on the list. Returns true if it changed anything.
create function public.promote_from_invite(p_user uuid) returns boolean
  language plpgsql security definer set search_path = public as
$$
declare
  confirmed text;
  inv public.staff_invites;
  changed integer;
begin
  select lower(email) into confirmed from auth.users where id = p_user and email_confirmed_at is not null;
  if confirmed is null then return false; end if;
  select * into inv from public.staff_invites where email = confirmed;
  if not found then return false; end if;
  perform set_config('app.staff_invite', 'on', true);
  update public.profiles
     set role = inv.role, full_name = coalesce(full_name, inv.full_name), email = confirmed
   where id = p_user and role = 'student';
  get diagnostics changed = row_count;
  perform set_config('app.staff_invite', 'off', true);
  if changed > 0 then
    insert into public.activity_log (action, detail) values ('staff_invite_applied', jsonb_build_object('role', inv.role));
  end if;
  return changed > 0;
end
$$;

-- The role a CONFIRMED sign-in email has been approved for, or null.
create function public.invited_role(p_user uuid) returns app_role
  language sql stable security definer set search_path = public as
$$
  select i.role from public.staff_invites i
    join auth.users u on lower(u.email) = i.email
   where u.id = p_user and u.email_confirmed_at is not null
$$;

-- A new profile for an approved email is created with its approved role (so the first screen is already the right one).
create function public.profiles_apply_invite() returns trigger
  language plpgsql security definer set search_path = public as
$$
declare inv public.staff_invites;
begin
  select i.* into inv from public.staff_invites i
    join auth.users u on lower(u.email) = i.email
   where u.id = new.id and u.email_confirmed_at is not null;
  if found then
    new.role := inv.role;
    new.email := inv.email;
    new.full_name := coalesce(new.full_name, inv.full_name);
  end if;
  return new;
end
$$;
create trigger profiles_invite before insert on public.profiles
  for each row execute function public.profiles_apply_invite();

alter policy profiles_insert_own on public.profiles
  with check (id = auth.uid() and (role = 'student' or role = public.invited_role(auth.uid())));

-- For people who already have a profile when they are added to the list.
create function public.apply_staff_invites() returns integer
  language plpgsql security definer set search_path = public as
$$
declare n integer := 0; p record;
begin
  for p in select id from public.profiles where role = 'student' loop
    if public.promote_from_invite(p.id) then n := n + 1; end if;
  end loop;
  return n;
end
$$;

revoke execute on function public.promote_from_invite(uuid), public.profiles_apply_invite(), public.apply_staff_invites() from public, anon, authenticated;
revoke execute on function public.invited_role(uuid) from public, anon;
grant execute on function public.invited_role(uuid) to authenticated;
grant execute on function public.apply_staff_invites() to service_role;
