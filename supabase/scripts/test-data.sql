-- MenuPetal test data. Register an account in the app first, put its email below, run once in the Supabase SQL editor.
-- If the owner already has an empty draft, add dishes only and leave it private.
-- Otherwise create a published sample. Use on a test project only.
-- Optionally set draft_email to another registered account with no restaurant.
do $$
declare
 owner_email constant text := 'owner@example.com';   -- <-- CHANGE to your registered email
 draft_email constant text := null;
 created_sample boolean := false;
 draft_owner uuid; o uuid; r uuid; r2 uuid; c uuid;
begin
 select id into o from auth.users where email=owner_email;
 if o is null then raise exception 'Register % in the app first, then re-run', owner_email; end if;


 select id into r from public.restaurants where owner_id=o;
 if r is not null then
   if (select count(*) from public.restaurants where owner_id=o)<>1
     or exists(select from public.restaurants where id=r and published)
     or exists(select from public.categories where restaurant_id=r) then
     raise exception 'Use an account with no restaurant or one empty unpublished draft. Nothing was changed.';
   end if;
   raise notice 'Adding sample dishes to your empty draft. Use Overview > Preview menu.';
 else
 created_sample := true;
 -- 1) Published, fully filled-in restaurant
 insert into public.restaurants(owner_id,name,slug,tagline,address,phone,email,website_url,instagram_url,facebook_url,
   theme_color,currency_code,published,cuisines,city,state,postal_code,country,time_zone,opening_hours)
 values(o,'Spice Route Kitchen','spice-route-test','North Indian, Indo-Chinese & fresh juices',
   '12 MG Road, Sector 14',null,'hello@spiceroute.test','https://spiceroute.test','https://instagram.com/spiceroute.test','https://facebook.com/spiceroute.test',
   '#c44408','INR',false,array['North Indian','Indo-Chinese','Beverages'],'Gurugram','Haryana','122001','IN','Asia/Kolkata',
   '{"Monday":["11:00","23:00"],"Tuesday":["11:00","23:00"],"Wednesday":["11:00","23:00"],"Thursday":["11:00","23:00"],"Friday":["11:00","23:30"],"Saturday":["11:00","23:30"],"Sunday":["12:00","22:30"]}'::jsonb)
 returning id into r;
 end if;

 insert into public.categories(restaurant_id,name,description,sort_order) values(r,'Starters','Small plates to begin',1) returning id into c;
 insert into public.menu_items(restaurant_id,category_id,dish_name,description,price,diet_label,available,sort_order) values
  (r,c,'Paneer Tikka','Charred cottage cheese, mint chutney',289,'Veg',true,1),
  (r,c,'Hara Bhara Kebab','Spinach and green pea patties',229,'Veg',true,2),
  (r,c,'Chicken Malai Tikka','Creamy cashew marinade, tandoor grilled',329,'Non-Veg',true,3),
  (r,c,'Fish Amritsari','Crisp fried fish with ajwain',379,'Non-Veg',false,4),   -- sold out
  (r,c,'Masala Omelette Bites','Spiced egg, onions, coriander',179,'Egg',true,5);

 insert into public.categories(restaurant_id,name,description,sort_order) values(r,'Main Course','Served with salad and papad',2) returning id into c;
 insert into public.menu_items(restaurant_id,category_id,dish_name,description,price,diet_label,available,sort_order) values
  (r,c,'Dal Makhani','Slow-cooked black lentils, butter, cream',259,'Veg',true,1),
  (r,c,'Shahi Paneer','Rich tomato-cashew gravy',299,'Veg',true,2),
  (r,c,'Butter Chicken','Classic tomato-butter gravy',349,'Non-Veg',true,3),
  (r,c,'Mutton Rogan Josh','Kashmiri chillies, whole spices',449,'Non-Veg',true,4),
  (r,c,'Egg Curry','Boiled eggs in onion-tomato masala',239,'Egg',true,5),
  (r,c,'Chef''s Special Thali','Seasonal specials, ask your server',499,'Other',true,6);

 insert into public.categories(restaurant_id,name,description,sort_order) values(r,'Breads & Rice',null,3) returning id into c;
 insert into public.menu_items(restaurant_id,category_id,dish_name,description,price,diet_label,available,sort_order) values
  (r,c,'Butter Naan',null,59,'Veg',true,1),
  (r,c,'Garlic Naan',null,69,'Veg',true,2),
  (r,c,'Jeera Rice',null,159,'Veg',true,3),
  (r,c,'Chicken Dum Biryani','Basmati, saffron, raita on the side',369,'Non-Veg',true,4);

 insert into public.categories(restaurant_id,name,description,sort_order) values(r,'Desserts & Drinks','',4) returning id into c;
 insert into public.menu_items(restaurant_id,category_id,dish_name,description,price,diet_label,available,sort_order) values
  (r,c,'Gulab Jamun (2 pcs)','Warm, with rabri',119,'Veg',true,1),
  (r,c,'Mango Lassi','Thick, chilled',99,'Veg',true,2),
  (r,c,'Fresh Lime Soda','Sweet / salted',79,'Veg',true,3),
  (r,c,'Dark Chocolate Brownie with Vanilla Ice Cream and Salted Caramel Sauce','Served warm with toasted almonds, a scoop of vanilla ice cream and house-made caramel sauce.',1234.50,'Other',true,5);

 -- Hidden category: must NOT appear on the public menu
 insert into public.categories(restaurant_id,name,description,sort_order,active) values(r,'Seasonal (hidden)','Inactive category',5,false) returning id into c;
 insert into public.menu_items(restaurant_id,category_id,dish_name,price,diet_label,sort_order) values(r,c,'Hidden Winter Soup',150,'Veg',1);

 if created_sample then
   update public.restaurants set published=true where id=r;
 end if;
 if draft_email is null then
   raise notice 'Sample menu ready. Open Overview > Preview menu.';
   return;
 end if;
 select id into draft_owner from auth.users where email=draft_email;
 if draft_owner is null or draft_owner=o then raise exception 'Use a separate registered draft owner'; end if;
 -- 2) Unpublished draft: /menu/draft-cafe-test must show "not available" to guests, visible only in the dashboard
 insert into public.restaurants(owner_id,name,slug,tagline,currency_code,published,theme_color)
 values(draft_owner,'Draft Cafe','draft-cafe-test','Coming soon','INR',false,'#2563eb') returning id into r2;
 insert into public.categories(restaurant_id,name,sort_order) values(r2,'Coffee',1) returning id into c;
 insert into public.menu_items(restaurant_id,category_id,dish_name,price,diet_label,sort_order) values
  (r2,c,'Cold Coffee',149,'Veg',1),(r2,c,'Cappuccino',129,'Veg',2);

 raise notice 'Both test menus are ready.';
end $$;
