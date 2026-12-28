begin;
create schema if not exists menuzest_private;
revoke all on schema menuzest_private from public,anon,authenticated;
create table if not exists menuzest_private.admins(user_id uuid primary key references auth.users on delete cascade);
create table if not exists menuzest_private.access (
 restaurant_id uuid primary key references public.restaurants on delete cascade,
 plan text not null check(plan in ('digital','whatsapp','legacy')),
 expires_at timestamptz, suspended boolean not null default false,
 check ((plan='legacy')=(expires_at is null))
);
create table if not exists menuzest_private.payments (
 reference text primary key, restaurant_id uuid references public.restaurants on delete set null,
 verified_by uuid references auth.users on delete set null, verified_at timestamptz not null default now(),
 plan text not null, months int not null, amount int not null, expires_at timestamptz not null
);
revoke all on all tables in schema menuzest_private from public,anon,authenticated;
alter table menuzest_private.admins enable row level security;
alter table menuzest_private.access enable row level security;
alter table menuzest_private.payments enable row level security;

-- Preserve QR links that were live before subscription enforcement.
insert into menuzest_private.access(restaurant_id,plan)
 select id,'legacy' from public.restaurants where published on conflict (restaurant_id) do nothing;

create or replace function public.has_menu_access(rid uuid, ordering boolean default false)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from menuzest_private.access where restaurant_id=rid and not suspended
 and (expires_at is null or expires_at>now()) and (not ordering or plan in ('whatsapp','legacy')))
$$;
revoke all on function public.has_menu_access(uuid,boolean) from public;
grant execute on function public.has_menu_access(uuid,boolean) to anon,authenticated;
alter policy live on public.restaurants using(published and public.has_menu_access(id));

create or replace function menuzest_private.guard_plan() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and new.id<>old.id then raise exception 'Restaurant ID cannot change.';end if;
 if new.published and (tg_op='INSERT' or not old.published) and not public.has_menu_access(new.id) then
   raise exception 'Activate a plan before publishing.';
 end if;
 if new.published and new.ordering_enabled and
    (tg_op='INSERT' or not old.published or not old.ordering_enabled)
    and not public.has_menu_access(new.id,true) then
   raise exception 'Activate the WhatsApp plan or select Digital menu only.';
 end if;
 return new;
end $$;
create or replace trigger enforce_plan before insert or update on public.restaurants for each row execute function menuzest_private.guard_plan();

create or replace function public.my_menu_access() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('admin',exists(select from menuzest_private.admins where user_id=auth.uid()),
 'plans',coalesce((select jsonb_object_agg(a.restaurant_id,jsonb_build_object('plan',plan,'expires',expires_at,'suspended',suspended))
 from menuzest_private.access a join public.restaurants r on r.id=a.restaurant_id where r.owner_id=auth.uid()),'{}'::jsonb))
$$;

create or replace function public.plan_directory(search_term text default '') returns table(id uuid,business text,email text,plan text,expires timestamptz,suspended boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select from menuzest_private.admins where user_id=auth.uid()) then raise exception 'Admin access required';end if;
 return query select r.id,r.name,u.email::text,a.plan,a.expires_at,a.suspended
 from public.restaurants r join auth.users u on u.id=r.owner_id
 left join menuzest_private.access a on a.restaurant_id=r.id
 where r.id::text=trim(search_term) or r.name ilike '%'||trim(search_term)||'%' or u.email ilike '%'||trim(search_term)||'%'
 order by r.created_at desc limit 100;
end $$;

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
 or coalesce(months,0) not in (1,12) or coalesce(amount,0)<=0 or coalesce(trim(utr),'') !~ '^[A-Za-z0-9-]{6,64}$'
 then raise exception 'Check plan, amount and transaction reference.'; end if;
 select * into current_access from menuzest_private.access where restaurant_id=rid;
 until_date:=(case when current_access.plan=tier then greatest(now(),current_access.expires_at) else now() end)+make_interval(months=>months);
 insert into menuzest_private.payments(reference,restaurant_id,verified_by,plan,months,amount,expires_at)
 values(upper(trim(utr)),rid,auth.uid(),tier,months,amount,until_date);
 insert into menuzest_private.access(restaurant_id,plan,expires_at) values(rid,tier,until_date)
 on conflict(restaurant_id) do update set plan=excluded.plan,expires_at=excluded.expires_at,suspended=false;
 if tier='digital' then update public.restaurants set ordering_enabled=false where id=rid;end if;
end $$;
revoke all on function public.my_menu_access(),public.plan_directory(text),public.manage_plan(uuid,text,text,int,int,text) from public,anon;
grant execute on function public.my_menu_access(),public.plan_directory(text),public.manage_plan(uuid,text,text,int,int,text) to authenticated;

-- Owners can read their own expired menus via RLS. Quotes still require live access.
create or replace function public.menu_quote(
  restaurant uuid, fulfillment text, quantities jsonb, custom_request boolean
) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare
  seller public.restaurants%rowtype;
  lines jsonb;
  subtotal numeric;
  fee numeric;
  result jsonb;
begin
  select * into seller from public.restaurants
    where id=restaurant and public.has_menu_access(id,true) and published and ordering_enabled;
  if not found then raise exception 'This business is not accepting orders.'; end if;
  if fulfillment is null or fulfillment not in ('pickup','delivery','custom')
     or (not coalesce(custom_request,false) and (fulfillment='custom'
     or (fulfillment='delivery' and not seller.delivery_enabled)
     or (fulfillment='pickup' and not seller.pickup_enabled)))
  then raise exception 'This fulfillment option is no longer available.'; end if;
  result := jsonb_build_object('business',seller.name,'phone',seller.order_whatsapp,
    'currency',seller.currency_code,'zone',seller.time_zone,'address',seller.address);
  if custom_request then
    if not seller.custom_orders then raise exception 'Custom orders are unavailable.'; end if;
    return result;
  end if;
  if jsonb_typeof(quantities) is distinct from 'object' or quantities='{}' then
    raise exception 'Add products to your cart.';
  end if;
  if exists (select from jsonb_each(quantities) where jsonb_typeof(value)<>'number'
            or value::text !~ '^[1-9][0-9]?$') then
    raise exception 'Use whole quantities from 1 to 99.';
  end if;
  select jsonb_agg(jsonb_build_object('id',i.id,'name',i.dish_name,'quantity',q.value::int,
      'price',i.price,'amount',i.price*q.value::int) order by c.sort_order,i.sort_order,i.id),
      sum(i.price*q.value::int)
    into lines,subtotal
    from jsonb_each_text(quantities) q
    join public.menu_items i on i.id::text=q.key and i.restaurant_id=restaurant
    join public.categories c on c.restaurant_id=restaurant and c.id=i.category_id
    where c.active and i.active and i.available;
  if lines is null or jsonb_array_length(lines)<>(select count(*) from jsonb_each(quantities)) then
    raise exception 'One or more products are no longer available.';
  end if;
  if subtotal<seller.minimum_order then raise exception 'The minimum order amount has not been met.'; end if;
  fee := case when fulfillment='delivery' then seller.delivery_fee else 0 end;
  return result || jsonb_build_object('lines',lines,'subtotal',subtotal,'fee',fee,'total',subtotal+fee);
end $$;
revoke all on function public.menu_quote(uuid,text,jsonb,boolean) from public;
grant execute on function public.menu_quote(uuid,text,jsonb,boolean) to anon,authenticated;
notify pgrst, 'reload schema';
commit;
