-- Read only. Run in the Supabase SQL Editor.
select to_regclass('menuzest_private.admins') is not null as admins,
 to_regclass('menuzest_private.access') is not null as plan_access,
 to_regclass('menuzest_private.payments') is not null as payments,
 to_regprocedure('public.manage_plan(uuid,text,text,integer,integer,text)') is not null as manage_plan,
 to_regprocedure('public.my_menu_access()') is not null as my_menu_access,
 to_regprocedure('public.plan_directory(text)') is not null as plan_directory,
 exists(select from pg_trigger where tgname='enforce_plan' and tgrelid='public.restaurants'::regclass and tgenabled<>'D') as enforcement,
 to_regclass('menuzest_private.subscription_emails') is not null as email_queue,
 to_regprocedure('public.claim_subscription_email()') is not null as email_worker,
 to_regprocedure('public.business_billing(uuid)') is not null as owner_billing,
 to_regprocedure('public.review_payment(uuid,boolean,text)') is not null as payment_review;
