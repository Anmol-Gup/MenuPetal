-- Run ONLY after deploying the function and configuring Vault.
begin;
do $$
begin
 if not exists(select from vault.decrypted_secrets where name='menu_cron_secret' and length(decrypted_secret)>=32)
 or not exists(select from vault.decrypted_secrets where name='menu_project_url' and decrypted_secret ~ '^https://[a-z0-9]+[.]supabase[.]co$')
 then raise exception 'Configure menu_project_url and menu_cron_secret in Vault first.'; end if;
end $$;
select cron.schedule('menupetal-subscription-emails','*/5 * * * *',$task$
 select net.http_post(
   url:=(select decrypted_secret from vault.decrypted_secrets where name='menu_project_url')||'/functions/v1/subscription-emails',
   headers:=jsonb_build_object('Content-Type','application/json','x-menu-cron',
    (select decrypted_secret from vault.decrypted_secrets where name='menu_cron_secret')),
   body:='{}'::jsonb,timeout_milliseconds:=90000
 ) where exists(
   select from menuzest_private.subscription_emails q
   join menuzest_private.access a on a.restaurant_id=q.restaurant_id and a.expires_at=q.expires_at
   where not a.suspended and q.sent_at is null and q.attempts<5
    and q.due_at<=now() and q.due_at>now()-interval '24 hours'
    and coalesce(q.retry_at,q.due_at)<=now()
 );
$task$);
commit;
