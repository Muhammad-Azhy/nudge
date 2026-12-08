-- Run once in Supabase: SQL Editor -> paste -> Run.
-- Replace YOUR_CRON_SECRET with the CRON_SECRET value (same one you add under Edge Function secrets).
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule('nudge-reminders') where exists (select 1 from cron.job where jobname = 'nudge-reminders');
select cron.schedule('nudge-reminders', '* * * * *', $$
  select net.http_post(
    url := 'https://jikvspcfdaytvaofijjb.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', 'YOUR_CRON_SECRET'),
    body := '{}'::jsonb)
$$);
