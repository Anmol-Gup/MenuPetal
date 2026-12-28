begin;
alter table public.restaurants
  add column if not exists dine_in_enabled boolean not null default false,
  add column if not exists google_review_enabled boolean not null default false,
  add column if not exists google_review_url text check(length(google_review_url)<=2048 and google_review_url ~* '^https://(g[.]page|maps[.]app[.]goo[.]gl|goo[.]gl/maps|((www|maps|search|business)[.])?google[.]com/(maps|local/writereview))[/?][^[:space:]\\]+$');
alter table public.restaurants drop constraint if exists review_configuration;
alter table public.restaurants add constraint review_configuration check(not google_review_enabled or google_review_url is not null);

alter table public.restaurants drop constraint if exists ordering_configuration;
alter table public.restaurants add constraint ordering_configuration
  check (not ordering_enabled or (order_whatsapp is not null and (delivery_enabled or pickup_enabled or dine_in_enabled or custom_orders)));

-- No customer details, client-supplied prices, or persisted orders.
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
    where id=restaurant and published and ordering_enabled;
  if not found then raise exception 'This business is not accepting orders.'; end if;
  if not coalesce(custom_request,false) and (fulfillment is null or fulfillment not in ('pickup','delivery','dine_in')
     or (fulfillment='dine_in' and not seller.dine_in_enabled)
     or (fulfillment='delivery' and not seller.delivery_enabled)
     or (fulfillment='pickup' and not seller.pickup_enabled))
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
