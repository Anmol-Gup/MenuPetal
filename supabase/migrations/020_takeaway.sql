-- Public payment destination, independent of the platform subscription payee.
alter table public.restaurants add column takeaway_upi text
 check (takeaway_upi ~ '^[A-Za-z0-9][A-Za-z0-9._-]{1,127}@[A-Za-z0-9]{2,64}$');

create function menuzest_private.guard_takeaway() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.takeaway_upi is distinct from old.takeaway_upi and not public.has_menu_access(new.id,true)
 then raise exception 'Active Plus access required.'; end if;
 return new;
end $$;
create trigger guard_takeaway before insert or update of takeaway_upi on public.restaurants
 for each row execute function menuzest_private.guard_takeaway();

create table menuzest_private.takeaways (
 id uuid primary key default gen_random_uuid(),
 ticket uuid unique not null default gen_random_uuid(),
 restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 created_at timestamptz not null default now(),
 quote jsonb not null,
 customer text not null check(length(customer) between 1 and 80),
 phone text not null check(phone ~ '^[+][1-9][0-9]{6,14}$'),
 preferred text check(length(preferred)<=20),
 instructions text check(length(instructions)<=400),
 upi text not null,
 utr text not null check(utr ~ '^[0-9]{12}$'),
 proof bytea check(octet_length(proof)<=1048576),
 mime text,
 status text not null default 'pending_verification' check(status in ('pending_verification','confirmed','rejected')),
 reviewed_by uuid, reviewed_at timestamptz, reason text, order_number uuid unique
);
create unique index takeaway_reference on menuzest_private.takeaways(restaurant_id,utr) where status<>'rejected';
alter table menuzest_private.takeaways enable row level security;
revoke all on menuzest_private.takeaways from public,anon,authenticated;

create function public.submit_takeaway(rid uuid, quantities jsonb, expected jsonb, vpa text,
 buyer text, contact text, preferred_time text, notes text, reference_code text,
 image_data text default null,image_type text default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare q jsonb; picture bytea; result uuid;
begin
 perform from public.restaurants where id=rid and takeaway_upi=vpa and currency_code='INR'
   and published and ordering_enabled and pickup_enabled and public.has_menu_access(id,true) for share;
 if not found then raise exception 'Takeaway unavailable or payment destination changed.';end if;
 q:=public.menu_quote(rid,'pickup',quantities,false);
 if q is distinct from expected or (q->>'total')::numeric<=0 then raise exception 'Menu or price changed.';end if;
 if coalesce(trim(reference_code),'') !~ '^[0-9]{12}$' then raise exception 'Enter the 12-digit UPI reference.';end if;
 if image_data is not null then
   if length(image_data)>1398104 then raise exception 'Proof exceeds 1 MB.';end if;
   picture:=decode(image_data,'base64');
   if octet_length(picture)>1048576 or not (case image_type
     when 'image/jpeg' then substring(picture,1,3)=decode('ffd8ff','hex')
     when 'image/png' then substring(picture,1,8)=decode('89504e470d0a1a0a','hex')
     else false end) then raise exception 'Choose a PNG or JPEG up to 1 MB.';end if;
 end if;
 insert into menuzest_private.takeaways(restaurant_id,quote,customer,phone,preferred,instructions,upi,utr,proof,mime)
 values(rid,q,trim(buyer),contact,preferred_time,notes,vpa,trim(reference_code),picture,image_type)
 returning ticket into result;
 return result;
exception when unique_violation then raise exception 'Reference already submitted. Contact the business.';
end $$;

-- A random capability in the URL fragment grants access to one redacted receipt.
create function public.takeaway_receipt(secret uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('quote',quote,'status',status,'number',order_number,'reason',reason,
 'created',created_at,'reviewed',reviewed_at,'preferred',preferred)
 from menuzest_private.takeaways where ticket=secret
$$;

create function public.pending_takeaways(rid uuid) returns setof jsonb
language sql stable security definer set search_path='' as $$
 select to_jsonb(t) - array['proof','ticket','mime'] || jsonb_build_object('has_proof',t.proof is not null)
 from menuzest_private.takeaways t join public.restaurants r on r.id=t.restaurant_id
 where r.id=rid and r.owner_id=auth.uid() and public.has_menu_access(r.id,true)
 and t.status='pending_verification' order by t.created_at
$$;
create function public.takeaway_proof(request_id uuid) returns text
language sql stable security definer set search_path='' as $$
 select 'data:'||mime||';base64,'||encode(proof,'base64')
 from menuzest_private.takeaways t join public.restaurants r on r.id=t.restaurant_id
 where t.id=request_id and r.owner_id=auth.uid() and public.has_menu_access(r.id,true)
$$;
create function public.review_takeaway(request_id uuid,approved boolean,rejection text) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if approved is null or (not approved and coalesce(length(trim(rejection)),0) not between 1 and 250)
 then raise exception 'Give a short rejection reason.';end if;
 update menuzest_private.takeaways t set reviewed_at=now(),reviewed_by=auth.uid(),
 status=case when approved then 'confirmed' else 'rejected' end,
 reason=case when not approved then trim(rejection) end,
 proof=null,mime=null,order_number=case when approved then gen_random_uuid() end
 from public.restaurants r where t.id=request_id and t.restaurant_id=r.id and r.owner_id=auth.uid()
 and public.has_menu_access(r.id,true) and t.status='pending_verification'
 returning t.order_number into result;
 if not found then raise exception 'Already reviewed or unavailable.';end if;
 return result;
end $$;
revoke all on function public.pending_takeaways(uuid),public.takeaway_proof(uuid),public.review_takeaway(uuid,boolean,text) from public,anon;
grant execute on function public.pending_takeaways(uuid),public.takeaway_proof(uuid),public.review_takeaway(uuid,boolean,text) to authenticated;
revoke all on function public.submit_takeaway(uuid,jsonb,jsonb,text,text,text,text,text,text,text,text),public.takeaway_receipt(uuid) from public;
grant execute on function public.submit_takeaway(uuid,jsonb,jsonb,text,text,text,text,text,text,text,text),public.takeaway_receipt(uuid) to anon,authenticated;

-- Keep users without a business visible, with no assignable restaurant.
create or replace function public.plan_directory_page(search_term text, status_filter text, page_number integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select from menuzest_private.admins where user_id=auth.uid()) then
    raise exception 'Admin access required';
  end if;
  return (
    with directory as (
      select r.id,u.id as account_id,r.created_at,coalesce(r.name,'Business not set up') as business,u.email::text,v.plan,v.expires,a.suspended,v.starts,a.complimentary,a.source,a.starter_until,v.credit,v.starter_end,v.cancel_at_end,v.prepaid_seconds,
        case when a.plan is null then 'Free draft'
             when a.suspended then 'Suspended'
             when v.starts>now() then 'Scheduled'
             when v.expires <= now() and v.cancel_at_end then 'Cancelled'
             when v.expires <= now() then 'Expired'
             when v.expires <= now()+interval '168 hours' then 'Due soon'
             else 'Active' end as status
      from auth.users u left join public.restaurants r on u.id=r.owner_id
      left join menuzest_private.access a on a.restaurant_id=r.id
      left join lateral jsonb_to_record(menuzest_private.access_info(a)) as v(plan text,expires timestamptz, starts timestamptz,credit numeric,starter_end timestamptz,cancel_at_end boolean,prepaid_seconds numeric) on true
      where u.id::text=trim(search_term) or r.id::text=trim(search_term) or r.name ilike '%'||trim(search_term)||'%'
         or u.email ilike '%'||trim(search_term)||'%'
    ), matches as (
      select * from directory where status_filter='All' or status=status_filter
    ), counts as (
      select count(*) as total from matches
    ), bounds as (
      select total, greatest(1,least(page_number,(total+9)/10)) as page from counts
    ), slice as (
      select * from matches order by created_at desc nulls last,id,account_id limit 10 offset (select (page-1)*10 from bounds)
    )
    select jsonb_build_object('total',total,'page',page,'rows',
      coalesce((select jsonb_agg(to_jsonb(s)-'created_at' order by s.created_at desc nulls last,s.id,s.account_id) from slice s),'[]'::jsonb))
    from bounds
  );
end $$;
