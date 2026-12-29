# MenuPetal subscription email setup

1. Run [check-plans.sql](scripts/check-plans.sql) in the Supabase SQL Editor. The first seven columns check migration 012. If all seven are true, skip 012. If the previous run stopped at "admins already exists" and any of those checks are false, run the complete updated [012_manual_plans.sql](migrations/012_manual_plans.sql) after migration 011. It preserves existing subscriptions and admin assignments. Never drop the admin table to fix that error.
2. Run [013_subscription_emails.sql](migrations/013_subscription_emails.sql) in SQL Editor. Existing active paid terms get upcoming reminders only. The last two columns of the check should now be true.
3. Enable Cron (pg_cron) and pg_net in Supabase. In Vault, create `menu_project_url` containing your https://PROJECT_REF.supabase.co URL without a trailing slash, and `menu_cron_secret` containing a fresh random secret. Generate one locally with `openssl rand -hex 32`.
4. Add the following **Edge Function secrets** to the same project. Keep these out of Vite, Git and chat. Supabase Auth SMTP settings are separate.

| Secret | Value |
| --- | --- |
| MENU_CRON_SECRET | Exact same random string as Vault menu_cron_secret |
| MENU_GMAIL_USER | contact.agbusinesssolutions@gmail.com or your sending Gmail account |
| MENU_GMAIL_APP_PASSWORD | Gmail app password for that mailbox, without spaces |
| MENU_SALES_WHATSAPP | 919250301128 including country code |

5. From the project root deploy with the Supabase CLI, substituting your project reference. The worker checks its own secret header before accessing the database. Supabase provides the internal URL and service role secret to the hosted function.

```sh
supabase functions deploy subscription-emails --project-ref YOUR_PROJECT_REF --no-verify-jwt
```

6. Run [schedule-subscription-emails.sql](scripts/schedule-subscription-emails.sql) in SQL Editor when ready to send. This enables real email delivery. The named Cron job checks for due messages every five minutes. It only invokes the function if work is due. For a smoke test use a separate test project and an account you control. Activate a test subscription through Plan administration and check that only one email arrives. Review the function logs and inspect the queue in SQL Editor.

```sql
select event, due_at, attempts, retry_at, sent_at
from menuzest_private.subscription_emails
order by due_at desc limit 50;
```

The registered owner's email receives activation and renewal confirmations and notices 7 days, 3 days and 24 hours before expiry, then at expiry. Emails show the exact expiry in India time. Same-tier payments count as renewals. Plan changes count as activations. Suspended and legacy access are excluded. Recovery after a missed run is limited to 24 hours per event. Unsent old reminders are removed when a new term starts. The worker claims up to ten messages per invocation, retries failures every 15 minutes up to five attempts, and records SMTP acceptance. Acceptance cannot guarantee inbox delivery. A crash after SMTP acceptance but before recording success can cause a duplicate.

To pause notification delivery run `select cron.unschedule('menupetal-subscription-emails');` and rerun the schedule file to resume. Redeploy after pricing changes. No customer food order details or payment references are sent.
