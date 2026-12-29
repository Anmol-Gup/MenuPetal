-- Short order numbers, pickup stages, and payments that survive menu changes.
alter table menuzest_private.takeaways
 add column number text, add column ready_at timestamptz,
 add column collected_at timestamptz, add column changed boolean not null default false;

create table menuzest_private.takeaway_counters (
 restaurant_id uuid primary key references public.restaurants(id) on delete cascade,
 last int not null
);
-- The server's quote at the moment the payment QR was shown.
create table menuzest_private.takeaway_holds (
 id uuid primary key default gen_random_uuid(),
 restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 quantities jsonb not null, quote jsonb not null, upi text not null,
 created_at timestamptz not null default now()
);
alter table menuzest_private.takeaway_counters enable row level security;
alter table menuzest_private.takeaway_holds enable row level security;
revoke all on menuzest_private.takeaway_counters,menuzest_private.takeaway_holds from public,anon,authenticated;

create function menuzest_private.number_takeaway() returns trigger
language plpgsql security definer set search_path='' as $$
declare n int;
begin
 if new.status='confirmed' and old.status<>'confirmed' then
  insert into menuzest_private.takeaway_counters as c values(new.restaurant_id,1001)
  on conflict (restaurant_id) do update set last=c.last+1 returning last into n;
  new.number:='MP-'||n;
 end if;
 return new;
end $$;
create trigger number_takeaway before update on menuzest_private.takeaways
 for each row execute function menuzest_private.number_takeaway();

create function public.start_takeaway(rid uuid, quantities jsonb, vpa text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare q jsonb; hold uuid;
begin
 perform from public.restaurants where id=rid and takeaway_upi=vpa and currency_code='INR'
   and published and ordering_enabled and pickup_enabled and public.has_menu_access(id,true);
 if not found then raise exception 'Takeaway unavailable or payment destination changed.';end if;
 q:=public.menu_quote(rid,'pickup',quantities,false);
 delete from menuzest_private.takeaway_holds where created_at<now()-interval '1 day';
 insert into menuzest_private.takeaway_holds(restaurant_id,quantities,quote,upi)
 values(rid,quantities,q,vpa) returning id into hold;
 return jsonb_build_object('hold',hold,'quote',q);
end $$;

create function public.submit_held_takeaway(hold_id uuid,
 buyer text, contact text, preferred_time text, notes text, reference_code text,
 image_data text default null,image_type text default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare h menuzest_private.takeaway_holds%rowtype; picture bytea; result uuid; moved boolean:=false;
begin
 select * into h from menuzest_private.takeaway_holds where id=hold_id for update;
 if not found then raise exception 'This payment session expired. Contact the business before paying again.';end if;
 if coalesce(trim(reference_code),'') !~ '^[0-9]{12}$' then raise exception 'Enter the 12-digit UPI reference.';end if;
 if image_data is not null then
   if length(image_data)>1398104 then raise exception 'Proof exceeds 1 MB.';end if;
   picture:=decode(image_data,'base64');
   if octet_length(picture)>1048576 or not (case image_type
     when 'image/jpeg' then substring(picture,1,3)=decode('ffd8ff','hex')
     when 'image/png' then substring(picture,1,8)=decode('89504e470d0a1a0a','hex')
     else false end) then raise exception 'Choose a PNG or JPEG up to 1 MB.';end if;
 end if;
 -- The customer has already paid: record it, and flag any change for the owner.
 begin
  moved:=public.menu_quote(h.restaurant_id,'pickup',h.quantities,false) is distinct from h.quote;
 exception when raise_exception then moved:=true;
 end;
 insert into menuzest_private.takeaways(restaurant_id,quote,customer,phone,preferred,instructions,upi,utr,proof,mime,changed)
 values(h.restaurant_id,h.quote,trim(buyer),contact,preferred_time,notes,h.upi,trim(reference_code),picture,image_type,moved)
 returning ticket into result;
 delete from menuzest_private.takeaway_holds where id=h.id;
 return result;
exception when unique_violation then raise exception 'Reference already submitted. Contact the business.';
end $$;

create or replace function public.takeaway_receipt(secret uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('quote',t.quote,'status',t.status,
 'number',coalesce(t.number,upper(left(t.order_number::text,8))),'reason',t.reason,
 'created',t.created_at,'reviewed',t.reviewed_at,'preferred',t.preferred,
 'ready',t.ready_at,'collected',t.collected_at,'changed',t.changed,
 'customer',t.customer,'phone_end',right(t.phone,4),
 'restaurant',r.id,'logo',r.logo_url,'contact',coalesce(nullif(r.phone,''),r.order_whatsapp),
 'review',case when t.collected_at is not null and r.google_review_enabled then r.google_review_url end)
 from menuzest_private.takeaways t join public.restaurants r on r.id=t.restaurant_id
 where t.ticket=secret
$$;

-- Everything waiting or in the kitchen, plus the latest finished orders.
create function public.owner_takeaways(rid uuid) returns setof jsonb
language sql stable security definer set search_path='' as $$
 with mine as (
  select t.*, case when t.status='pending_verification' then 'pending'
    when t.status='rejected' then 'rejected'
    when t.collected_at is not null then 'completed' else 'confirmed' end as stage
  from menuzest_private.takeaways t join public.restaurants r on r.id=t.restaurant_id
  where r.id=rid and r.owner_id=auth.uid() and public.has_menu_access(r.id,true)
 ), ranked as (
  select *, row_number() over (partition by stage order by created_at desc) as place from mine
 )
 select to_jsonb(k) - array['proof','mime','place','reviewed_by']
  || jsonb_build_object('has_proof',k.proof is not null,
     'number',coalesce(k.number,upper(left(k.order_number::text,8))))
 from ranked k where k.stage in ('pending','confirmed') or k.place<=50 order by k.created_at
$$;

create function public.advance_takeaway(request_id uuid, step text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if step is null or step not in ('ready','collected') then raise exception 'Unknown step.';end if;
 update menuzest_private.takeaways t set
   ready_at=coalesce(t.ready_at,now()),
   collected_at=case when step='collected' then coalesce(t.collected_at,now()) else t.collected_at end
 from public.restaurants r where t.id=request_id and t.restaurant_id=r.id and r.owner_id=auth.uid()
   and public.has_menu_access(r.id,true) and t.status='confirmed';
 if not found then raise exception 'Order unavailable.';end if;
end $$;

revoke all on function public.owner_takeaways(uuid),public.advance_takeaway(uuid,text) from public,anon;
grant execute on function public.owner_takeaways(uuid),public.advance_takeaway(uuid,text) to authenticated;
revoke all on function public.start_takeaway(uuid,jsonb,text),public.submit_held_takeaway(uuid,text,text,text,text,text,text,text) from public;
grant execute on function public.start_takeaway(uuid,jsonb,text),public.submit_held_takeaway(uuid,text,text,text,text,text,text,text) to anon,authenticated;
