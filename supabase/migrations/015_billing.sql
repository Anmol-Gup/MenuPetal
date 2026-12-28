begin;

-- Keep untrusted claims out of the verified ledger and email triggers.
create table if not exists menuzest_private.billing_settings (
  singleton boolean primary key default true check(singleton),
  upi text not null check (upi ~ '^[A-Za-z0-9][A-Za-z0-9._-]{1,127}@[A-Za-z0-9]{2,64}$'),
  payee text not null check (length(trim(payee)) between 2 and 100)
);
create table if not exists menuzest_private.payment_requests (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants on delete cascade,
  plan text not null check(plan in ('digital','whatsapp')),
  months int not null check(months in (1,12)), amount int not null check(amount>0),
  reference text not null check(reference ~ '^[A-Z0-9-]{6,64}$'),
  upi text not null, submitted_at timestamptz not null default now(),
  status text not null default 'pending_verification' check(status in ('pending_verification','verified','rejected')),
  reviewed_at timestamptz, reviewed_by uuid references auth.users on delete set null,
  reason text, proof bytea check(octet_length(proof)<=1048576), mime text
);
create unique index if not exists one_pending_payment on menuzest_private.payment_requests(restaurant_id) where status='pending_verification';
create index if not exists payment_request_history on menuzest_private.payment_requests(restaurant_id,submitted_at desc);
alter table menuzest_private.billing_settings enable row level security;
alter table menuzest_private.payment_requests enable row level security;
revoke all on menuzest_private.billing_settings,menuzest_private.payment_requests from public,anon,authenticated;

-- Mirrors the existing plan catalogue. The database decides the amount.
create or replace function menuzest_private.price(tier text, duration int) returns int
language sql immutable set search_path='' as $$
  select case when tier='digital' and duration=1 then 49
              when tier='digital' and duration=12 then 499
              when tier='whatsapp' and duration=1 then 149
              when tier='whatsapp' and duration=12 then 999 end
$$;

create or replace function menuzest_private.check_credit() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.amount is distinct from menuzest_private.price(new.plan,new.months) then
   raise exception 'Payment does not match the plan price.';
 end if;
 if exists(select from menuzest_private.payment_requests q where q.restaurant_id=new.restaurant_id and q.status='pending_verification') then
   raise exception 'Review the pending payment for this business first.';
 end if;
 return new;
end $$;
create or replace trigger check_credit before insert on menuzest_private.payments
for each row execute function menuzest_private.check_credit();

create or replace function public.set_billing_payee(vpa text, recipient text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from menuzest_private.admins where user_id=auth.uid()) then raise exception 'Admin access required'; end if;
 insert into menuzest_private.billing_settings(upi,payee) values(trim(vpa),trim(recipient))
 on conflict(singleton) do update set upi=excluded.upi,payee=excluded.payee;
end $$;

-- Report only unresolved rejections belonging to this signed-in owner's businesses.
create or replace function public.my_menu_access() returns jsonb language sql stable security definer set search_path='' as $$
 with owned as (select id from public.restaurants where owner_id=auth.uid())
 select jsonb_build_object(
   'admin',exists(select from menuzest_private.admins where user_id=auth.uid()),
   'plans',coalesce((select jsonb_object_agg(restaurant_id,jsonb_build_object('plan',plan,'expires',expires_at,'suspended',suspended))
     from menuzest_private.access join owned on owned.id=restaurant_id),'{}'::jsonb),
   'rejections',coalesce((select jsonb_object_agg(owned.id,q.reason) from owned
      cross join lateral (select status,reason,submitted_at from menuzest_private.payment_requests
        where restaurant_id=owned.id order by submitted_at desc limit 1) q
      where q.status='rejected' and not exists(select from menuzest_private.payments p
        where p.restaurant_id=owned.id and p.verified_at>=q.submitted_at)),'{}'::jsonb))
$$;

create or replace function public.business_billing(rid uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select from public.restaurants where id=rid and owner_id=auth.uid()) then raise exception 'Business owner required'; end if;
 return jsonb_build_object(
   'settings',(select jsonb_build_object('upi',upi,'payee',payee) from menuzest_private.billing_settings),
   'activated_at',(select min(verified_at) from menuzest_private.payments p
     join menuzest_private.access a on a.restaurant_id=p.restaurant_id and a.plan=p.plan
     where p.restaurant_id=rid and p.verified_at>coalesce((select max(other.verified_at)
       from menuzest_private.payments other where other.restaurant_id=rid and other.plan<>a.plan),'-infinity'::timestamptz)),
   'access',(select jsonb_build_object('plan',plan,'expires',expires_at,'suspended',suspended)
             from menuzest_private.access where restaurant_id=rid),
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

create or replace function public.submit_payment(rid uuid,tier text,duration int,quoted int,utr text,vpa text,
  image_data text default null,image_type text default null) returns void
language plpgsql security definer set search_path='' as $$
declare
 price int:=menuzest_private.price(tier,duration);
 ref text:=upper(trim(utr));
 picture bytea;
begin
 perform from public.restaurants where id=rid and owner_id=auth.uid() for update;
 if not found then raise exception 'Business owner required'; end if;
 if not exists(select from menuzest_private.billing_settings where upi=vpa) then raise exception 'Payment settings changed. Refresh before continuing.'; end if;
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
 insert into menuzest_private.payment_requests(restaurant_id,plan,months,amount,reference,upi,proof,mime)
 values(rid,tier,duration,price,ref,vpa,picture,case when picture is not null then image_type end);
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
           q.submitted_at,q.proof is not null as has_proof,a.plan as current_plan,a.suspended
    from menuzest_private.payment_requests q join public.restaurants r on r.id=q.restaurant_id
    join auth.users u on u.id=r.owner_id left join menuzest_private.access a on a.restaurant_id=r.id
    where q.status='pending_verification' order by q.submitted_at,q.id
    limit 10 offset (greatest(1,page_number)-1)::bigint*10
  ) s)
 );
end $$;

create or replace function public.billing_proof(request_id uuid) returns text
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select from menuzest_private.admins where user_id=auth.uid()) then raise exception 'Admin access required';end if;
 return (select 'data:'||mime||';base64,'||encode(proof,'base64') from menuzest_private.payment_requests
         where id=request_id and status='pending_verification');
end $$;

create or replace function public.review_payment(request_id uuid,approve boolean,rejection_reason text default null)
returns void language plpgsql security definer set search_path='' as $$
declare q menuzest_private.payment_requests%rowtype;
begin
 if not exists(select from menuzest_private.admins where user_id=auth.uid()) then raise exception 'Admin access required';end if;
 select * into q from menuzest_private.payment_requests where id=request_id for update;
 if not found or q.status<>'pending_verification' then raise exception 'Payment already reviewed or unavailable.';end if;
 if approve is null or (not approve and length(trim(coalesce(rejection_reason,''))) not between 1 and 500) then
   raise exception 'Enter a rejection reason.'; end if;
 perform from public.restaurants where id=q.restaurant_id for update;
 if approve and exists(select from menuzest_private.access where restaurant_id=q.restaurant_id and suspended)
 then raise exception 'Review the account suspension before approving.';end if;
 update menuzest_private.payment_requests set status=case when approve then 'verified' else 'rejected' end,
 reviewed_by=auth.uid(),reviewed_at=now(),reason=case when not approve then trim(rejection_reason) end,
 proof=null,mime=null where id=request_id;
 -- Atomic with the ledger insert, unique UTR, subscription update and existing email triggers.
 if approve then perform public.manage_plan(q.restaurant_id,'activate',q.plan,q.months,q.amount,q.reference);end if;
end $$;

revoke all on function public.set_billing_payee(text,text),public.business_billing(uuid),
 public.submit_payment(uuid,text,int,int,text,text,text,text),public.billing_queue(int),
 public.billing_proof(uuid),public.review_payment(uuid,boolean,text) from public,anon;
grant execute on function public.set_billing_payee(text,text),public.business_billing(uuid),
 public.submit_payment(uuid,text,int,int,text,text,text,text),public.billing_queue(int),
 public.billing_proof(uuid),public.review_payment(uuid,boolean,text) to authenticated;
notify pgrst,'reload schema';
commit;
