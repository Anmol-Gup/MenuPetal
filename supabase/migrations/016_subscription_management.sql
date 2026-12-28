begin;
-- Keep the two internal tier IDs stable for historical payments and existing links.
alter table menuzest_private.access
  add column if not exists source text not null default 'legacy',
  add column if not exists complimentary boolean not null default false,
  add column if not exists starts_at timestamptz,
  add column if not exists starter_until timestamptz,
  add column if not exists admin_note text;
alter table menuzest_private.access drop constraint if exists access_check;
alter table menuzest_private.access drop constraint if exists access_terms;
alter table menuzest_private.access add constraint access_terms check(
  source in ('admin_granted','upi_verified','legacy')
  and (not complimentary or source='admin_granted')
  and (expires_at is not null or complimentary or plan='legacy')
  and (plan<>'legacy' or source='legacy')
);
-- Only real verified ledger entries identify previously paid access.
update menuzest_private.access a set source='upi_verified',starts_at=(
 select min(p.verified_at) from menuzest_private.payments p
 where p.restaurant_id=a.restaurant_id and p.plan=a.plan and p.verified_at>coalesce(
 (select max(q.verified_at) from menuzest_private.payments q where q.restaurant_id=a.restaurant_id and q.plan<>a.plan),'-infinity'))
 where a.source='legacy' and a.plan<>'legacy' and exists(
 select from menuzest_private.payments p where p.restaurant_id=a.restaurant_id and p.plan=a.plan);

create table if not exists menuzest_private.subscription_changes(
 id bigint generated always as identity primary key,
 restaurant_id uuid not null, actor uuid not null, changed_at timestamptz not null default clock_timestamp(),
 action text not null, source text not null, previous_access jsonb, assigned_access jsonb not null, note text
);
create index if not exists changes_by_business on menuzest_private.subscription_changes(restaurant_id,id desc);
alter table menuzest_private.subscription_changes enable row level security;
revoke all on menuzest_private.subscription_changes from public,anon,authenticated;

create or replace function menuzest_private.access_info(a menuzest_private.access)
returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('plan',a.plan,'expires',a.expires_at,'starts',a.starts_at,'source',a.source,
 'complimentary',a.complimentary,'suspended',a.suspended,'starter_until',a.starter_until)
$$;

create or replace function menuzest_private.log_access_change() returns trigger
language plpgsql security definer set search_path='' as $$
declare event text;
begin
 if auth.uid() is null then return new;end if;
 event:=case when tg_op='UPDATE' and new.suspended<>old.suspended and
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
create or replace trigger audit_access after insert or update on menuzest_private.access
for each row execute function menuzest_private.log_access_change();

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
 starter_until=excluded.starter_until,admin_note=excluded.admin_note;
end $$;

create or replace function public.has_menu_access(rid uuid, ordering boolean default false)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from menuzest_private.access where restaurant_id=rid and not suspended and
   ((not ordering and starter_until>now()) or
    ((starts_at is null or starts_at<=now()) and (expires_at is null or expires_at>now())
     and (not ordering or plan in ('whatsapp','legacy')))))
$$;

create or replace function menuzest_private.guard_plan() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and new.id<>old.id then raise exception 'Restaurant ID cannot change.';end if;
 if new.published and (tg_op='INSERT' or not old.published) and not public.has_menu_access(new.id) then
   raise exception 'Activate a plan before publishing.';
 end if;
 -- Keep the saved preference while locked. Unassigned drafts can still test private previews.
 if tg_op='UPDATE' and exists(select from menuzest_private.access where restaurant_id=new.id)
 and not public.has_menu_access(new.id,true) and
 row(new.ordering_enabled,new.order_whatsapp,new.delivery_enabled,new.pickup_enabled,new.delivery_fee,new.minimum_order,new.custom_orders)
 is distinct from row(old.ordering_enabled,old.order_whatsapp,old.delivery_enabled,old.pickup_enabled,old.delivery_fee,old.minimum_order,old.custom_orders)
 then raise exception 'Active MenuPetal Plus access is required to change WhatsApp settings.';end if;
 return new;
end $$;

create or replace function menuzest_private.price(tier text,duration int) returns int
language sql immutable set search_path='' as $$
 select case when duration=1 then case tier when 'digital' then 49 when 'whatsapp' then 149 end end
$$;

-- Grants never send payment confirmations or renewal emails.
create or replace function menuzest_private.queue_subscription_emails() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and old.expires_at is not distinct from new.expires_at and old.plan=new.plan and old.source=new.source then return new;end if;
 delete from menuzest_private.subscription_emails where restaurant_id=new.restaurant_id and sent_at is null;
 if new.source='upi_verified' then
   perform menuzest_private.schedule_subscription(new.restaurant_id,new.expires_at,
    case when tg_op='UPDATE' and old.source='upi_verified' and old.plan=new.plan then 'renewed' else 'activated' end);
 end if;
 return new;
end $$;
-- Monthly paid activations use the existing verified ledger.
create or replace function public.manage_plan(rid uuid,operation text,tier text default null,months int default null,amount int default null,utr text default null)
returns void language plpgsql security definer set search_path='' as $$
declare
 current_access menuzest_private.access%rowtype;
 until_date timestamptz;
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
 or months is distinct from 1 or amount is distinct from menuzest_private.price(tier,months) or coalesce(trim(utr),'') !~ '^[A-Za-z0-9-]{6,64}$'
 then raise exception 'Check plan, amount and transaction reference.'; end if;
 select * into current_access from menuzest_private.access where restaurant_id=rid;
 until_date:=(case when current_access.plan=tier and current_access.source='upi_verified' then greatest(now(),current_access.expires_at) else now() end)+make_interval(months=>months);
 insert into menuzest_private.payments(reference,restaurant_id,verified_by,plan,months,amount,expires_at)
 values(upper(trim(utr)),rid,auth.uid(),tier,months,amount,until_date);
 insert into menuzest_private.access(restaurant_id,plan,expires_at,source,starts_at)
 values(rid,tier,until_date,'upi_verified',case when current_access.plan=tier and current_access.source='upi_verified'
 and current_access.expires_at>now() then coalesce(current_access.starts_at,now()) else now() end)
 on conflict(restaurant_id) do update set plan=excluded.plan,expires_at=excluded.expires_at,suspended=false,
 starts_at=excluded.starts_at,source=excluded.source,admin_note=null,complimentary=false,starter_until=null;
end $$;

create or replace function public.my_menu_access() returns jsonb language sql stable security definer set search_path='' as $$
 with owned as (select id from public.restaurants where owner_id=auth.uid())
 select jsonb_build_object(
   'admin',exists(select from menuzest_private.admins where user_id=auth.uid()),
   'plans',coalesce((select jsonb_object_agg(restaurant_id,menuzest_private.access_info(a))
     from menuzest_private.access a join owned on owned.id=restaurant_id),'{}'::jsonb),
   'rejections',coalesce((select jsonb_object_agg(owned.id,q.reason) from owned
      cross join lateral (select status,reason,submitted_at from menuzest_private.payment_requests
        where restaurant_id=owned.id order by submitted_at desc limit 1) q
      where q.status='rejected' and not exists(select from menuzest_private.payments p
        where p.restaurant_id=owned.id and p.verified_at>=q.submitted_at)),'{}'::jsonb))
$$;

create or replace function menuzest_private.billing_info(rid uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 return jsonb_build_object(
   'access',(select menuzest_private.access_info(a) from menuzest_private.access a where restaurant_id=rid),
   'history',(select coalesce(jsonb_agg(to_jsonb(h) order by h.submitted_at desc,h.reference),'[]'::jsonb) from (
     select p.reference,p.plan,p.months,p.amount,coalesce(q.submitted_at,p.verified_at) as submitted_at,
       'verified' as status,p.verified_at as reviewed_at,null::text as reason
     from menuzest_private.payments p left join menuzest_private.payment_requests q
       on q.restaurant_id=p.restaurant_id and q.reference=p.reference and q.status='verified'
     where p.restaurant_id=rid
     union all
     select reference,plan,months,amount,submitted_at,status,reviewed_at,reason
     from menuzest_private.payment_requests where restaurant_id=rid and status<>'verified'
   ) h)
 );
end $$;


revoke all on function menuzest_private.billing_info(uuid) from public,anon,authenticated;

create or replace function public.business_billing(rid uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select from public.restaurants where id=rid and owner_id=auth.uid()) then raise exception 'Business owner required'; end if;
 return menuzest_private.billing_info(rid)||jsonb_build_object(
   'settings',(select jsonb_build_object('upi',upi,'payee',payee) from menuzest_private.billing_settings),
   'grants',(select coalesce(jsonb_agg(jsonb_build_object('at',changed_at,'action',action,'access',assigned_access) order by id desc),'[]')
              from menuzest_private.subscription_changes where restaurant_id=rid and source='admin_granted'));
end $$;

create or replace function public.admin_subscription(rid uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select from menuzest_private.admins where user_id=auth.uid()) then raise exception 'Admin access required';end if;
 return menuzest_private.billing_info(rid)||jsonb_build_object('changes',
   (select coalesce(jsonb_agg(to_jsonb(c) order by id desc),'[]') from menuzest_private.subscription_changes c where restaurant_id=rid));
end $$;
revoke all on function public.admin_subscription(uuid),public.grant_subscription(uuid,text,timestamptz,timestamptz,boolean,text,boolean) from public,anon;
grant execute on function public.admin_subscription(uuid),public.grant_subscription(uuid,text,timestamptz,timestamptz,boolean,text,boolean) to authenticated;

create or replace function public.plan_directory_page(search_term text, status_filter text, page_number integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select from menuzest_private.admins where user_id=auth.uid()) then
    raise exception 'Admin access required';
  end if;
  return (
    with directory as (
      select r.id,r.created_at,r.name as business,u.email::text,a.plan,a.expires_at as expires,a.suspended,a.starts_at as starts,a.complimentary,a.source,a.starter_until,
        case when a.plan is null then 'Free draft'
             when a.suspended then 'Suspended'
             when a.starts_at>now() then 'Scheduled'
             when a.expires_at <= now() then 'Expired'
             when a.expires_at <= now()+interval '168 hours' then 'Due soon'
             else 'Active' end as status
      from public.restaurants r join auth.users u on u.id=r.owner_id
      left join menuzest_private.access a on a.restaurant_id=r.id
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
revoke all on function public.plan_directory_page(text,text,integer) from public,anon;
grant execute on function public.plan_directory_page(text,text,integer) to authenticated;
notify pgrst,'reload schema';
commit;
