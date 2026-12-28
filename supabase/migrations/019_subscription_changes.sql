begin;

-- A verified downgrade stores the next Starter term with its actual start
-- and end. Plus remains effective until that start, even without a cron job.
alter table menuzest_private.access
  add column plus_started timestamptz,
  add column cancel_at_end boolean not null default false,
  add column term_version bigint not null default 0;
alter table menuzest_private.payments alter column amount type numeric(12,2);
alter table menuzest_private.payment_requests
  alter column amount type numeric(12,2),
  add column term_version bigint,
  add column starter_credit numeric(12,2) not null default 0;
create index if not exists payment_terms on menuzest_private.payments(restaurant_id,plan,expires_at);

-- Credit only the current verified Starter period. Future prepaid periods
-- resume as Starter after the new Plus month.
create function menuzest_private.starter_value(a menuzest_private.access)
returns jsonb language plpgsql stable set search_path='' set timezone='Asia/Kolkata' as $$
declare
  term_end timestamptz;
  term_start timestamptz;
  paid numeric;
  credit numeric;
begin
  if a.plan is distinct from 'digital' or a.source<>'upi_verified' or a.complimentary
    or a.starts_at is null or a.starts_at>now() or a.expires_at<=now() then
    return '{"credit":0}'::jsonb;
  end if;
  select p.expires_at,p.amount into term_end,paid from menuzest_private.payments p
    where p.restaurant_id=a.restaurant_id and p.plan='digital'
      and p.expires_at>now() and p.expires_at<=a.expires_at
      and (p.verified_at>=a.starts_at or p.expires_at=a.expires_at or p.expires_at=a.starts_at+interval '1 month')
    order by p.expires_at limit 1;
  if not found then return '{"credit":0}'::jsonb;end if;
  select greatest(a.starts_at,max(p.expires_at)) into term_start
    from menuzest_private.payments p where p.restaurant_id=a.restaurant_id and p.plan='digital'
    and p.expires_at<=now() and (p.verified_at>=a.starts_at or p.expires_at=a.starts_at+interval '1 month');
  credit:=round(least(paid,menuzest_private.price('digital',1)) *
    (term_end::date-current_date)::numeric / greatest(1,term_end::date-term_start::date),2);
  return jsonb_build_object('credit',credit,'prepaid_seconds',extract(epoch from a.expires_at-term_end));
end $$;

create or replace function menuzest_private.access_info(a menuzest_private.access)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object(
    'plan',case when queued then 'whatsapp' else a.plan end,
    'starts',case when queued then a.plus_started else a.starts_at end,
    'expires',case when queued then a.starts_at else a.expires_at end,
    'starter_end',case when queued then a.expires_at end,
    'cancel_at_end',a.cancel_at_end,'source',a.source,'complimentary',a.complimentary,
    'suspended',a.suspended,'starter_until',a.starter_until) || menuzest_private.starter_value(a)
  from (select a.plus_started is not null and a.starts_at>now() as queued) s
$$;

create or replace function public.has_menu_access(rid uuid, ordering boolean default false)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from menuzest_private.access where restaurant_id=rid and not suspended and
   ((not ordering and starter_until>now()) or
    (plus_started is not null and plus_started<=now() and starts_at>now()) or
    ((starts_at is null or starts_at<=now()) and (expires_at is null or expires_at>now())
     and (not ordering or plan='whatsapp'))))
$$;

create function public.set_plan_cancellation(rid uuid,cancel boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform from public.restaurants where id=rid and owner_id=auth.uid() for update;
 if not found then raise exception 'Business owner required';end if;
 if exists(select from menuzest_private.payment_requests where restaurant_id=rid and status='pending_verification')
 then raise exception 'Wait for payment review first.'; end if;
 update menuzest_private.access set cancel_at_end=cancel
 where restaurant_id=rid and source='upi_verified' and not suspended and expires_at>now()
 and (starts_at is null or starts_at<=now()) and cancel_at_end<>cancel;
 if not found then raise exception 'Plan changed. Refresh Billing & Plan.';end if;
end $$;
revoke all on function public.set_plan_cancellation(uuid,boolean) from public,anon;
grant execute on function public.set_plan_cancellation(uuid,boolean) to authenticated;

-- Freeze the server-calculated amount at submission. Recheck the underlying
-- term before applying it, including when verification happens on another day.
create function menuzest_private.amount_due(rid uuid,tier text,duration int,ref text)
returns numeric language plpgsql stable set search_path='' as $$
declare a menuzest_private.access%rowtype; q menuzest_private.payment_requests%rowtype;
begin
 select * into a from menuzest_private.access where restaurant_id=rid;
 if a.plus_started is not null and a.starts_at>now() then
   raise exception 'Starter is already scheduled. Wait for the change before paying again.';
 end if;
 if ref is not null then
   select * into q from menuzest_private.payment_requests
     where restaurant_id=rid and reference=ref and status='verified' and plan=tier and months=duration;
   if found then
     if q.term_version is not null and q.term_version<>coalesce(a.term_version,0)
     then raise exception 'Plan changed since payment submission. Reconcile before approval.';end if;
     return q.amount;
   end if;
 end if;
 return menuzest_private.price(tier,duration) -
   case when tier='whatsapp' then (menuzest_private.starter_value(a)->>'credit')::numeric else 0 end;
end $$;
revoke all on function menuzest_private.amount_due(uuid,text,int,text),
 menuzest_private.starter_value(menuzest_private.access) from public,anon,authenticated;

create or replace function menuzest_private.log_access_change() returns trigger
language plpgsql security definer set search_path='' as $$
declare event text;
begin
 if auth.uid() is null then return new;end if;
 event:=case when tg_op='UPDATE' and new.cancel_at_end<>old.cancel_at_end and new.term_version=old.term_version then case when new.cancel_at_end then 'Cancellation scheduled' else 'Cancellation withdrawn' end when tg_op='UPDATE' and new.suspended<>old.suspended and
   (to_jsonb(new)-'suspended')=(to_jsonb(old)-'suspended') then
     case when new.suspended then 'Suspended' else 'Resumed' end
   when new.source='upi_verified' then 'Payment verified'
   when new.expires_at<=now() then 'Expired'
   when new.complimentary then 'Complimentary grant'
   else 'Plan assigned' end;
 insert into menuzest_private.subscription_changes(restaurant_id,actor,action,source,previous_access,assigned_access,note)
 values(new.restaurant_id,auth.uid(),event,new.source,
   case when tg_op='UPDATE' then menuzest_private.access_info(old) end,menuzest_private.access_info(new),
   case when event not in ('Suspended','Resumed') then new.admin_note end);
 return new;
end $$;


create or replace function public.grant_subscription(rid uuid,tier text,starts timestamptz,expires timestamptz,
 complimentary boolean,internal_note text,confirmed boolean)
returns void language plpgsql security definer set search_path='' as $$
declare current_access menuzest_private.access%rowtype; base_end timestamptz;
begin
 if not exists(select from menuzest_private.admins where user_id=auth.uid()) then raise exception 'Admin access required';end if;
 if confirmed is not true then raise exception 'Confirm the subscription change.';end if;
 if coalesce(tier,'') not in ('digital','whatsapp') or starts is null or not isfinite(starts)
    or complimentary is null or (expires is null and not complimentary)
    or (expires is not null and (not isfinite(expires) or expires<=starts))
    or length(internal_note)>1000 then raise exception 'Check plan, dates and note.';end if;
 perform from public.restaurants where id=rid for update;
 if not found then raise exception 'Unknown business';end if;
 select * into current_access from menuzest_private.access where restaurant_id=rid;
 if current_access.plus_started is not null and current_access.starts_at>now() then raise exception 'A paid Starter term is scheduled.';end if;
 if current_access.suspended then raise exception 'Resume suspended access before assigning a plan.';end if;
 -- A timed test upgrade must not erase an independently valid Starter term.
 if tier='whatsapp' then
   base_end:=case when current_access.plan='digital' and current_access.starts_at<=now()
     and current_access.expires_at>now() then current_access.expires_at
     when current_access.starter_until>now() then current_access.starter_until end;
 end if;
 insert into menuzest_private.access(restaurant_id,plan,source,complimentary,starts_at,expires_at,starter_until,admin_note)
 values(rid,tier,'admin_granted',complimentary,starts,expires,base_end,nullif(trim(internal_note),''))
 on conflict(restaurant_id) do update set plan=excluded.plan,source=excluded.source,
 complimentary=excluded.complimentary,starts_at=excluded.starts_at,expires_at=excluded.expires_at,
 starter_until=excluded.starter_until,admin_note=excluded.admin_note,plus_started=null,cancel_at_end=false,term_version=current_access.term_version+1;
end $$;


create or replace function menuzest_private.queue_subscription_emails() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and old.expires_at is not distinct from new.expires_at and old.plan=new.plan and old.source=new.source then return new;end if;
 delete from menuzest_private.subscription_emails where restaurant_id=new.restaurant_id and sent_at is null;
 if new.source='upi_verified' then
   perform menuzest_private.schedule_subscription(new.restaurant_id,new.expires_at,
    case when new.plus_started is not null then null when tg_op='UPDATE' and old.source='upi_verified' and old.plan=new.plan then 'renewed' else 'activated' end);
   if new.plus_started is not null then
     insert into menuzest_private.subscription_emails(restaurant_id,expires_at,event,due_at)
       values(new.restaurant_id,new.expires_at,'activated',new.starts_at) on conflict do nothing;
   end if;
 end if;
 return new;
end $$;


create or replace function public.claim_subscription_email()
returns table(job bigint,token uuid,event_name text,recipient text,business text,tier text,expiry timestamptz)
language sql security definer set search_path='' as $$
 with candidate as (
  select q.id,u.email,r.name,a.plan
  from menuzest_private.subscription_emails q
  join menuzest_private.access a on a.restaurant_id=q.restaurant_id and a.expires_at=q.expires_at
  join public.restaurants r on r.id=q.restaurant_id
  join auth.users u on u.id=r.owner_id
  where not a.suspended and (not a.cancel_at_end or q.event in ('expired','renewed','activated')) and q.sent_at is null and q.attempts<5
    and q.due_at<=now() and q.due_at>now()-interval '24 hours'
    and (q.event='expired' or q.expires_at>now())
    and coalesce(q.retry_at,q.due_at)<=now() and nullif(trim(u.email),'') is not null
  order by q.due_at,q.id limit 1 for update of q skip locked
 )
 update menuzest_private.subscription_emails q set attempts=q.attempts+1,lease=gen_random_uuid(),retry_at=now()+interval '15 minutes'
 from candidate c where q.id=c.id
 returning q.id,q.lease,q.event,c.email::text,c.name,c.plan,q.expires_at
$$;


create or replace function menuzest_private.check_credit() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.amount is distinct from menuzest_private.amount_due(new.restaurant_id,new.plan,new.months,new.reference) then
   raise exception 'Payment does not match the plan price.';
 end if;
 if exists(select from menuzest_private.payment_requests q where q.restaurant_id=new.restaurant_id and q.status='pending_verification') then
   raise exception 'Review the pending payment for this business first.';
 end if;
 return new;
end $$;


drop function public.submit_payment(uuid,text,int,int,text,text,text,text);

create or replace function public.submit_payment(rid uuid,tier text,duration int,quoted numeric,utr text,vpa text,
  image_data text default null,image_type text default null) returns void
language plpgsql security definer set search_path='' as $$
declare
 price numeric;
 ref text:=upper(trim(utr));
 picture bytea;
begin
 perform from public.restaurants where id=rid and owner_id=auth.uid() for update;
 if not found then raise exception 'Business owner required'; end if;
 if not exists(select from menuzest_private.billing_settings where upi=vpa) then raise exception 'Payment settings changed. Refresh before continuing.'; end if;
 price:=menuzest_private.amount_due(rid,tier,duration,null);
 if price is null or price is distinct from quoted then raise exception 'Invalid plan or amount. Refresh and try again.'; end if;
 if coalesce(ref,'') !~ '^[A-Z0-9-]{6,64}$' then raise exception 'Check the transaction reference.'; end if;
 if exists(select from menuzest_private.access where restaurant_id=rid and suspended) then raise exception 'Contact support to restore access.'; end if;
 if exists(select from menuzest_private.payments where reference=ref) then raise exception 'This reference has already been verified.'; end if;
 if exists(select from menuzest_private.payment_requests where restaurant_id=rid and status='pending_verification') then raise exception 'Payment is already awaiting verification.'; end if;
 if image_data is not null then
   if length(image_data)>1398104 then raise exception 'Proof exceeds 1 MB.'; end if;
   picture:=decode(image_data,'base64');
   if octet_length(picture)>1048576 or not (case image_type
       when 'image/jpeg' then substring(picture,1,3)=decode('ffd8ff','hex')
       when 'image/png' then substring(picture,1,8)=decode('89504e470d0a1a0a','hex')
       else false end) then raise exception 'Choose a PNG or JPEG up to 1 MB.'; end if;
 end if;
 insert into menuzest_private.payment_requests(restaurant_id,plan,months,amount,reference,upi,proof,mime,term_version,starter_credit)
 values(rid,tier,duration,price,ref,vpa,picture,case when picture is not null then image_type end,
   coalesce((select term_version from menuzest_private.access where restaurant_id=rid),0),
   menuzest_private.price(tier,duration)-price);
end $$;


drop function public.manage_plan(uuid,text,text,int,int,text);

create or replace function public.manage_plan(rid uuid,operation text,tier text default null,months int default null,amount numeric default null,utr text default null)
returns void language plpgsql security definer set search_path='' set timezone='Asia/Kolkata' as $$
declare
 current_access menuzest_private.access%rowtype;
 until_date timestamptz; start_date timestamptz; previous_plus timestamptz;
 prepaid numeric; next_tier text:=tier; renewed boolean;
begin
 if not exists(select from menuzest_private.admins where user_id=auth.uid()) then raise exception 'Admin access required';end if;
 perform from public.restaurants where id=rid for update;
 if not found then raise exception 'Unknown business';end if;
 if operation in ('suspend','resume') then
   update menuzest_private.access set suspended=(operation='suspend') where restaurant_id=rid;
   if not found then raise exception 'No plan found';end if;
   return;
 end if;
 if operation is distinct from 'activate' or coalesce(tier,'') not in ('digital','whatsapp')
 or months is distinct from 1 or amount is null or amount is distinct from menuzest_private.amount_due(rid,tier,months,upper(trim(utr))) or coalesce(trim(utr),'') !~ '^[A-Za-z0-9-]{6,64}$'
 then raise exception 'Check plan, amount and transaction reference.'; end if;
 select * into current_access from menuzest_private.access where restaurant_id=rid;
 renewed:=current_access.plan=tier and current_access.source='upi_verified' and current_access.expires_at>now();
 start_date:=now();
 if renewed then
   start_date:=current_access.expires_at;
 elsif current_access.plan='whatsapp' and tier='digital' and current_access.source='upi_verified' and current_access.expires_at>now() then
   previous_plus:=coalesce(current_access.starts_at,now());
   start_date:=current_access.expires_at;
 end if;
 until_date:=start_date+interval '1 month';
 insert into menuzest_private.payments(reference,restaurant_id,verified_by,plan,months,amount,expires_at)
 values(upper(trim(utr)),rid,auth.uid(),tier,months,amount,until_date);
 if tier='whatsapp' and current_access.plan='digital' then
   prepaid:=(menuzest_private.starter_value(current_access)->>'prepaid_seconds')::numeric;
   if prepaid>0 then
     previous_plus:=now();
     start_date:=until_date;
     until_date:=until_date+prepaid*interval '1 second';
     next_tier:='digital';
   end if;
 end if;
 insert into menuzest_private.access(restaurant_id,plan,source,complimentary,starts_at,expires_at,plus_started,term_version)
 values(rid,next_tier,'upi_verified',false,case when renewed then coalesce(current_access.starts_at,now()) else start_date end,
 until_date,previous_plus,coalesce(current_access.term_version,0)+1)
 on conflict(restaurant_id) do update set plan=excluded.plan,expires_at=excluded.expires_at,source=excluded.source,
 starts_at=excluded.starts_at,suspended=false,complimentary=false,starter_until=null,admin_note=null,
 plus_started=excluded.plus_started,cancel_at_end=false,term_version=excluded.term_version;
end $$;

revoke all on function public.manage_plan(uuid,text,text,int,numeric,text),public.submit_payment(uuid,text,int,numeric,text,text,text,text) from public,anon;
grant execute on function public.manage_plan(uuid,text,text,int,numeric,text),public.submit_payment(uuid,text,int,numeric,text,text,text,text) to authenticated;

create or replace function public.plan_directory_page(search_term text, status_filter text, page_number integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select from menuzest_private.admins where user_id=auth.uid()) then
    raise exception 'Admin access required';
  end if;
  return (
    with directory as (
      select r.id,r.created_at,r.name as business,u.email::text,v.plan,v.expires,a.suspended,v.starts,a.complimentary,a.source,a.starter_until,v.credit,v.starter_end,v.cancel_at_end,v.prepaid_seconds,
        case when a.plan is null then 'Free draft'
             when a.suspended then 'Suspended'
             when v.starts>now() then 'Scheduled'
             when v.expires <= now() then 'Expired'
             when v.expires <= now()+interval '168 hours' then 'Due soon'
             else 'Active' end as status
      from public.restaurants r join auth.users u on u.id=r.owner_id
      left join menuzest_private.access a on a.restaurant_id=r.id
      left join lateral jsonb_to_record(menuzest_private.access_info(a)) as v(plan text,expires timestamptz, starts timestamptz,credit numeric,starter_end timestamptz,cancel_at_end boolean,prepaid_seconds numeric) on true
      where r.id::text=trim(search_term) or r.name ilike '%'||trim(search_term)||'%'
         or u.email ilike '%'||trim(search_term)||'%'
    ), matches as (
      select * from directory where status_filter='All' or status=status_filter
    ), counts as (
      select count(*) as total from matches
    ), bounds as (
      select total, greatest(1,least(page_number,(total+9)/10)) as page from counts
    ), slice as (
      select * from matches order by created_at desc,id limit 10 offset (select (page-1)*10 from bounds)
    )
    select jsonb_build_object('total',total,'page',page,'rows',
      coalesce((select jsonb_agg(to_jsonb(s)-'created_at' order by s.created_at desc,s.id) from slice s),'[]'::jsonb))
    from bounds
  );
end $$;


create or replace function public.billing_queue(page_number int default 1) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select from menuzest_private.admins where user_id=auth.uid()) then raise exception 'Admin access required';end if;
 return jsonb_build_object(
  'settings',(select jsonb_build_object('upi',upi,'payee',payee) from menuzest_private.billing_settings),
  'total',(select count(*) from menuzest_private.payment_requests where status='pending_verification'),
  'rows',(select coalesce(jsonb_agg(to_jsonb(s) order by s.submitted_at,s.id),'[]'::jsonb) from (
    select q.id,r.name as business,u.email,q.restaurant_id,q.plan,q.months,q.amount,q.reference,q.upi,
           q.submitted_at,q.proof is not null as has_proof,q.starter_credit,a.expires_at as current_expiry,a.source as current_source,a.plan as current_plan,a.suspended
    from menuzest_private.payment_requests q join public.restaurants r on r.id=q.restaurant_id
    join auth.users u on u.id=r.owner_id left join menuzest_private.access a on a.restaurant_id=r.id
    where q.status='pending_verification' order by q.submitted_at,q.id
    limit 10 offset (greatest(1,page_number)-1)::bigint*10
  ) s)
 );
end $$;


notify pgrst,'reload schema';
commit;
