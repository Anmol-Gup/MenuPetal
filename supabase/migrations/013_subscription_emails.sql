begin;
create table if not exists menuzest_private.subscription_emails(
 id bigint generated always as identity primary key,
 restaurant_id uuid not null references menuzest_private.access on delete cascade,
 expires_at timestamptz not null,
 event text not null check(event in ('activated','renewed','week','three','tomorrow','expired')),
 due_at timestamptz not null,
 attempts int not null default 0,
 retry_at timestamptz,
 lease uuid,
 sent_at timestamptz,
 unique(restaurant_id,expires_at,event)
);
alter table menuzest_private.subscription_emails enable row level security;
revoke all on menuzest_private.subscription_emails from public,anon,authenticated;
create index if not exists subscription_due on menuzest_private.subscription_emails(due_at) where sent_at is null;

create or replace function menuzest_private.schedule_subscription(rid uuid, expiry timestamptz, receipt text)
returns void language sql set search_path='' as $$
 insert into menuzest_private.subscription_emails(restaurant_id,expires_at,event,due_at)
 select rid,expiry,kind,due from (values
 (receipt,now()),('week',expiry-interval '168 hours'),('three',expiry-interval '72 hours'),
 ('tomorrow',expiry-interval '24 hours'),('expired',expiry)
 ) as events(kind,due)
 where kind is not null and due>now()-interval '24 hours' and expiry is not null
 on conflict do nothing
$$;

create or replace function menuzest_private.queue_subscription_emails()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and old.expires_at is not distinct from new.expires_at and old.plan=new.plan then return new;end if;
 delete from menuzest_private.subscription_emails where restaurant_id=new.restaurant_id and sent_at is null;
 perform menuzest_private.schedule_subscription(new.restaurant_id,new.expires_at,
   case when tg_op='UPDATE' and old.plan=new.plan then 'renewed' else 'activated' end);
 return new;
end $$;
create or replace trigger schedule_subscription_emails after insert or update of expires_at,plan on menuzest_private.access
for each row execute function menuzest_private.queue_subscription_emails();

-- Schedule current terms without sending retrospective payment confirmations.
select menuzest_private.schedule_subscription(restaurant_id,expires_at,null)
 from menuzest_private.access where expires_at>now();

create or replace function public.claim_subscription_email()
returns table(job bigint,token uuid,event_name text,recipient text,business text,tier text,expiry timestamptz)
language sql security definer set search_path='' as $$
 with candidate as (
  select q.id,u.email,r.name,a.plan
  from menuzest_private.subscription_emails q
  join menuzest_private.access a on a.restaurant_id=q.restaurant_id and a.expires_at=q.expires_at
  join public.restaurants r on r.id=q.restaurant_id
  join auth.users u on u.id=r.owner_id
  where not a.suspended and q.sent_at is null and q.attempts<5
    and q.due_at<=now() and q.due_at>now()-interval '24 hours'
    and (q.event='expired' or q.expires_at>now())
    and coalesce(q.retry_at,q.due_at)<=now() and nullif(trim(u.email),'') is not null
  order by q.due_at,q.id limit 1 for update of q skip locked
 )
 update menuzest_private.subscription_emails q set attempts=q.attempts+1,lease=gen_random_uuid(),retry_at=now()+interval '15 minutes'
 from candidate c where q.id=c.id
 returning q.id,q.lease,q.event,c.email::text,c.name,c.plan,q.expires_at
$$;

create or replace function public.finish_subscription_email(job bigint,token uuid,delivered boolean)
returns void language sql security definer set search_path='' as $$
 update menuzest_private.subscription_emails set lease=null,sent_at=case when delivered then now() end
 where id=job and lease=token and sent_at is null
$$;
revoke all on function public.claim_subscription_email(),public.finish_subscription_email(bigint,uuid,boolean) from public,anon,authenticated;
grant execute on function public.claim_subscription_email(),public.finish_subscription_email(bigint,uuid,boolean) to service_role;
notify pgrst,'reload schema';
commit;
