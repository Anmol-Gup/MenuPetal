-- Run after registering. Replace the email with your own account email.
do $$
declare
 owner uuid;
 restaurant uuid;
 starters uuid;
begin
 select id into owner from auth.users where email='owner@example.com';
 if owner is null then raise notice 'Register and set the seed email first'; return; end if;
 insert into public.restaurants(owner_id,name,slug,tagline)
 values(owner,'Basil & Bloom','basil-'||left(owner::text,8),'Seasonal plates all day')
 returning id into restaurant;
 insert into public.categories(restaurant_id,name) values(restaurant,'Favourites') returning id into starters;
 insert into public.menu_items(restaurant_id,category_id,dish_name,price,diet_label,available,sort_order)
 values(restaurant,starters,'Margherita',395,'Veg',true,1),
       (restaurant,starters,'Chicken pesto',345,'Non-Veg',true,2),
       (restaurant,starters,'Egg toast',215,'Egg',false,3);
end $$;
