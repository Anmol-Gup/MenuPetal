-- Empty arrays keep the existing single-price checkout.
alter table public.menu_items add column portions jsonb not null default '[]';

create function public.validate_dish_portions() returns trigger
language plpgsql set search_path='' as $$
declare p jsonb;
begin
  if jsonb_typeof(new.portions)<>'array' or jsonb_array_length(new.portions)>20 then
    raise exception 'Use up to 20 portions.';
  end if;
  if new.portions='[]' then return new; end if;
  for p in select value from jsonb_array_elements(new.portions) loop
    if jsonb_typeof(p->'id') is distinct from 'string'
      or (p->>'id') !~ '^[a-zA-Z0-9-]{1,64}$'
      or jsonb_typeof(p->'name') is distinct from 'string'
      or length(btrim(p->>'name')) not between 1 and 40
      or (p->>'name') ~ '[[:cntrl:]]'
      or jsonb_typeof(p->'available') is distinct from 'boolean'
      or jsonb_typeof(p->'price') is distinct from 'number'
      or (p->>'price')::numeric not between 0 and 9999999999.99
      or round((p->>'price')::numeric,2) <> (p->>'price')::numeric
    then raise exception 'Check portion names, prices and availability.'; end if;
  end loop;
  if exists (select from jsonb_array_elements(new.portions) group by value->>'id' having count(*)>1)
    or exists (select from jsonb_array_elements(new.portions) group by lower(btrim(value->>'name')) having count(*)>1)
  then raise exception 'Use distinct portion names and IDs.'; end if;
  select min((value->>'price')::numeric) into new.price from jsonb_array_elements(new.portions);
  return new;
end $$;
create trigger validate_dish_portions before insert or update of portions,price on public.menu_items
for each row execute function public.validate_dish_portions();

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
  -- A portion key is dish UUID:portion ID. Never accept a client price.
  with chosen as (
    select q.key, q.value::int as qty, c.sort_order as category_order,i.sort_order,
      i.dish_name || coalesce(' (' || (p.value->>'name') || ')','') as name,
      coalesce((p.value->>'price')::numeric,i.price) as price
    from jsonb_each_text(quantities) q
    join public.menu_items i on i.id::text=split_part(q.key,':',1) and i.restaurant_id=restaurant
    join public.categories c on c.restaurant_id=restaurant and c.id=i.category_id
    left join lateral jsonb_array_elements(i.portions) p on q.key=i.id::text || ':' || (p.value->>'id')
    where c.active and i.active and i.available and
      ((i.portions='[]' and q.key=i.id::text) or (p.value->>'available')::boolean)
  )
  select jsonb_agg(jsonb_build_object('id',key,'name',name,'quantity',qty,
    'price',price,'amount',price*qty) order by category_order,sort_order,key),
    sum(price*qty) into lines,subtotal from chosen;
  if lines is null or jsonb_array_length(lines)<>(select count(*) from jsonb_each(quantities)) then
    raise exception 'One or more products are no longer available.';
  end if;
  if subtotal<seller.minimum_order then raise exception 'The minimum order amount has not been met.'; end if;
  fee := case when fulfillment='delivery' then seller.delivery_fee else 0 end;
  return result || jsonb_build_object('lines',lines,'subtotal',subtotal,'fee',fee,'total',subtotal+fee);
end $$;
