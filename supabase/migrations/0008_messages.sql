-- Step 5: messages the chair writes inside the portal (to one applicant, all applicants, or the reviewers).
-- A record of what was sent and to how many people. Only the chair and administrator can read or write it.
-- The send-message function (service role) does the actual sending.

create table public.messages (
  id               uuid primary key default gen_random_uuid(),
  sent_by          uuid references profiles (id),
  audience         text not null check (audience in ('applicant', 'applicants', 'incomplete_applicants', 'reviewers')),
  application_id   uuid references applications (id),   -- set only when audience = 'applicant'
  subject          text not null,
  body             text not null,
  recipient_count  integer not null default 0,
  guardians_copied integer not null default 0,
  created_at       timestamptz not null default now()
);

alter table public.messages enable row level security;
revoke all on public.messages from anon;
create policy messages_chair_all on public.messages
  for all using (public.is_chair_or_admin()) with check (public.is_chair_or_admin());
