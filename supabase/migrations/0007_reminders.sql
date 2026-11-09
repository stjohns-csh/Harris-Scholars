-- Step 4: the daily reminder job for counselors and recommenders.
-- Nothing here is visible to students or the public: both new tables have no access rules for signed-in users,
-- so only the server functions (service role) can read or write them.

-- Scheduling and web-call extensions that come with Supabase.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

-- A private place for the one shared password between the daily schedule and the send-reminders function.
-- It is created here, inside the database, and is never shown in chat or put in a file.
create table public.cron_settings (
  key   text primary key,
  value text not null
);
alter table public.cron_settings enable row level security;
revoke all on public.cron_settings from anon, authenticated;
insert into public.cron_settings (key, value)
values ('reminder_token', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (key) do nothing;

-- Which reminder each person has already been sent (0 = a week after the first email; 1 = 14 days before the
-- deadline; 2 = 3 days before). One row each, so a reminder can never go out twice.
create table public.reminders_sent (
  id           uuid primary key default gen_random_uuid(),
  uploader_id  uuid not null references uploaders (id) on delete cascade,
  milestone    smallint not null check (milestone in (0, 1, 2)),
  sent_at      timestamptz not null default now(),
  unique (uploader_id, milestone)
);
alter table public.reminders_sent enable row level security;
revoke all on public.reminders_sent from anon, authenticated;

-- The daily schedule: 13:00 UTC (8 a.m. Eastern in winter, 9 a.m. in summer). It only asks the function to look;
-- the function decides whether anything is due.
select cron.schedule(
  'send-reminders-daily',
  '0 13 * * *',
  $job$
  select net.http_post(
    url     := 'https://evfeagncvcwquhnlgruh.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-token', (select value from public.cron_settings where key = 'reminder_token')
    ),
    body    := '{}'::jsonb
  );
  $job$
);
