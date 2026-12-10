-- Step 6b: the hourly check that files retention requests and carries out deletions that are due.
-- It only asks the run-retention function to look. The function (and the database) decide whether anything is due,
-- and the function does nothing destructive unless its RETENTION_EXECUTE setting is "yes".
-- Uses the same private password as the reminder job.
select cron.schedule(
  'run-retention-hourly',
  '17 * * * *',
  $job$
  select net.http_post(
    url     := 'https://evfeagncvcwquhnlgruh.supabase.co/functions/v1/run-retention',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-token', (select value from public.cron_settings where key = 'reminder_token')
    ),
    body    := '{}'::jsonb
  );
  $job$
);
