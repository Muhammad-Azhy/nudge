# Nudge

Your day, planned for you. A local-first web app: tasks and events are stored on the phone and synced to the cloud when online. Installable from Chrome as a full-screen app.

`schema.sql` sets up the cloud table. The sync code is entered on the device and is never stored in this repo.

## Reminders (15 min before)
The app uploads the next 3 days of reminders; a Supabase cron job runs `supabase/send-reminders.ts` every minute and sends Web Push. Setup: add the 4 secrets (VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, CRON_SECRET), deploy the function as `send-reminders` with Verify JWT off, run `supabase/notify.sql`, then tap "Turn on reminders" in the app. Keys are never stored in this repo.
