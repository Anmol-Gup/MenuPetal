-- MenuPetal bakery test data. Register an account in the app first, put its email below, run once in the Supabase SQL editor.
-- Works for an account with no restaurant, or one empty unpublished draft (dishes are added to the draft, which stays private).
-- Use on a test project only.
do $$
declare
 owner_email constant text := 'owner@example.com';   -- <-- CHANGE to your registered email
 created_sample boolean := false;
 o uuid; r uuid; c uuid;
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
   raise notice 'Adding bakery dishes to your empty draft. Use Overview > Preview menu.';
 else
   created_sample := true;
   insert into public.restaurants(owner_id,name,slug,tagline,address,phone,email,website_url,instagram_url,facebook_url,
     theme_color,currency_code,published,cuisines,city,state,postal_code,country,time_zone,opening_hours)
   values(o,'Golden Crumb Bakery','golden-crumb-test','Fresh bakes, cakes & coffee, every morning',
     '8 Park Street, Near City Mall',null,'hello@goldencrumb.test','https://goldencrumb.test','https://instagram.com/goldencrumb.test','https://facebook.com/goldencrumb.test',
     '#b45309','INR',false,array['Bakery','Desserts','Beverages'],'Pune','Maharashtra','411001','IN','Asia/Kolkata',
     '{"Monday":["08:00","21:00"],"Tuesday":["08:00","21:00"],"Wednesday":["08:00","21:00"],"Thursday":["08:00","21:00"],"Friday":["08:00","22:00"],"Saturday":["08:00","22:00"],"Sunday":["09:00","21:00"]}'::jsonb)
   returning id into r;
 end if;

 insert into public.categories(restaurant_id,name,description,sort_order) values(r,'Breads & Buns','Baked fresh every morning',1) returning id into c;
 insert into public.menu_items(restaurant_id,category_id,dish_name,description,price,diet_label,available,sort_order) values
  (r,c,'Multigrain Loaf','Oats, flax and sunflower seeds, 400 g',89,'Veg',true,1),
  (r,c,'Garlic Bread','Butter, garlic and parsley, 6 slices',99,'Veg',true,2),
  (r,c,'Pav (6 pcs)','Soft Mumbai-style dinner rolls',39,'Veg',true,3),
  (r,c,'Brioche Bun','Buttery and slightly sweet, 2 pcs',79,'Egg',true,4),
  (r,c,'Sourdough Boule','48-hour ferment, sells out by noon',189,'Veg',false,5);   -- sold out

 insert into public.categories(restaurant_id,name,description,sort_order) values(r,'Cakes','Order 24 hours ahead for custom cakes',2) returning id into c;
 insert into public.menu_items(restaurant_id,category_id,dish_name,description,price,diet_label,available,sort_order) values
  (r,c,'Eggless Chocolate Truffle (500 g)','Dark chocolate ganache, 3 layers',649,'Veg',true,1),
  (r,c,'Red Velvet (500 g)','Cream cheese frosting',699,'Egg',true,2),
  (r,c,'Pineapple Cake (500 g)','Fresh cream and pineapple chunks',499,'Egg',true,3),
  (r,c,'Black Forest Pastry','Single slice, cherries and whipped cream',95,'Egg',true,4),
  (r,c,'Butterscotch Cake (1 kg)','Caramel crunch, whipped cream',1099,'Egg',true,5),
  (r,c,'Wedding Tier Cake (custom, 3 kg and above)','Fondant finish. Call to discuss flavour, design and delivery. Price shown is per kg.',1850.50,'Other',true,6);

 insert into public.categories(restaurant_id,name,description,sort_order) values(r,'Pastries & Cookies',null,3) returning id into c;
 insert into public.menu_items(restaurant_id,category_id,dish_name,description,price,diet_label,available,sort_order) values
  (r,c,'Butter Croissant','Flaky, laminated, baked hourly',89,'Egg',true,1),
  (r,c,'Almond Croissant','Frangipane filling, toasted almonds',129,'Egg',true,2),
  (r,c,'Chocolate Chip Cookie',null,59,'Egg',true,3),
  (r,c,'Oatmeal Raisin Cookie (eggless)',null,55,'Veg',true,4),
  (r,c,'Fudge Brownie','Walnut, served warm on request',109,'Egg',true,5),
  (r,c,'Cheese Puff','Savoury, with mixed herbs',45,'Veg',true,6);

 insert into public.categories(restaurant_id,name,description,sort_order) values(r,'Savoury Bites','Hot from the oven',4) returning id into c;
 insert into public.menu_items(restaurant_id,category_id,dish_name,description,price,diet_label,available,sort_order) values
  (r,c,'Veg Puff','Spiced potato and peas',35,'Veg',true,1),
  (r,c,'Paneer Patty','Masala paneer in flaky pastry',55,'Veg',true,2),
  (r,c,'Chicken Puff','Peppery chicken filling',55,'Non-Veg',true,3),
  (r,c,'Chicken Sandwich','Grilled, with mayo and lettuce',139,'Non-Veg',true,4),
  (r,c,'Veg Pizza Slice','Capsicum, onion, sweet corn',89,'Veg',true,5);

 insert into public.categories(restaurant_id,name,description,sort_order) values(r,'Coffee & Cold Drinks','',5) returning id into c;
 insert into public.menu_items(restaurant_id,category_id,dish_name,description,price,diet_label,available,sort_order) values
  (r,c,'Cappuccino',null,129,'Veg',true,1),
  (r,c,'Cold Coffee','With vanilla ice cream',149,'Veg',true,2),
  (r,c,'Masala Chai','Ginger and cardamom',49,'Veg',true,3),
  (r,c,'Hot Chocolate','Thick, with marshmallows',159,'Veg',true,4);

 -- Hidden category: must NOT appear on the public menu
 insert into public.categories(restaurant_id,name,description,sort_order,active) values(r,'Festival Specials (hidden)','Inactive category',6,false) returning id into c;
 insert into public.menu_items(restaurant_id,category_id,dish_name,price,diet_label,sort_order) values(r,c,'Diwali Dry Fruit Cake',799,'Veg',1);

 if created_sample then
   update public.restaurants set published=true where id=r;
   raise notice 'Bakery menu published at /menu/golden-crumb-test';
 else
   raise notice 'Bakery dishes added to your draft. Use Overview > Preview menu.';
 end if;
end $$;
