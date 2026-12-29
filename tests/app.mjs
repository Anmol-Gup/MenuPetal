import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { PNG } from "pngjs";
import decode from "jsqr";
import { generate } from "../src/generate.js";
test("scans different restaurant exports at each resolution", async () => {
  for (const id of [
    "aaaaaaaa-1111-1111-1111-111111111111",
    "bbbbbbbb-2222-2222-2222-222222222222",
  ])
    for (const size of [1024, 1600, 2400]) {
      const url = "https://example.org/r/" + id;
      const png = PNG.sync.read(
        Buffer.from((await generate(url, size)).split(",")[1], "base64"),
      );
      assert.ok(png.width >= size && png.height === png.width);
      assert.equal(
        decode(new Uint8ClampedArray(png.data), png.width, png.height)?.data,
        url,
      );
    }
});
test("migration, publication and tenant isolation", async () => {
  const db = new PGlite();
  const a = "aaaaaaaa-1111-1111-1111-111111111111",
    b = "bbbbbbbb-2222-2222-2222-222222222222";
  await db.exec(`create role anon;create role authenticated;create role service_role;
 create schema auth;create schema storage;
 create table auth.users(id uuid primary key,email text, raw_user_meta_data jsonb);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.uid',true),'')::uuid$$;
 create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
 create table storage.objects(bucket_id text,name text,owner_id text default auth.uid()::text);
 alter table storage.objects enable row level security;
 grant usage on schema auth,storage to anon,authenticated;
 grant select,insert on storage.objects to anon,authenticated;`);
  await db.exec(await readFile("supabase/migrations/001_menu.sql", "utf8"));
  const count = async (t) => (await db.query("select * from " + t)).rows.length;
  await db.exec(`insert into auth.users(id) values('${a}'),('${b}');
 set role authenticated;set app.uid='${a}';
 insert into restaurants(id,name,slug) values('${a}','One','one');
 insert into categories(id,restaurant_id,name) values('${a}','${a}','Soup');
 insert into menu_items(restaurant_id,category_id,dish_name,price,diet_label) values('${a}','${a}','Pea',0,'Veg');
 insert into storage.objects values('menu-media','${a}/logo');
 update restaurants set logo_url='${a}/logo';
 set app.uid='${b}';`);
  await db.exec("reset role");
  await db.exec(
    await readFile("supabase/migrations/002_restaurant_profile.sql", "utf8"),
  );
  await db.exec("set role authenticated");
  assert.equal(await count("restaurants"), 0);
  assert.equal(await count("restaurant_slugs"), 0);
  assert.equal(await count("restaurants where slug='one'"), 0);
  const allowed = async (slug, id) =>
    (await db.query("select menu_slug_available($1,$2) ok", [slug, id])).rows[0]
      .ok;
  assert.equal(await allowed("one", a), false);
  assert.equal(await allowed("fresh", null), true);
  await db.exec(
    `insert into restaurants(id,name,slug) values('${b}','Two','two')`,
  );
  await assert.rejects(db.exec(`update restaurants set owner_id='${a}'`));
  await assert.rejects(
    db.exec(`insert into storage.objects values('menu-media','${a}/bad')`),
  );
  await assert.rejects(
    db.exec(
      `insert into menu_items(restaurant_id,category_id,dish_name,price,diet_label) values('${b}','${a}','Pea',0,'Veg')`,
    ),
  );
  await db.exec("reset app.uid;set role anon");
  assert.equal(await count("menu_items"), 0);
  assert.equal(await count("storage.objects"), 0);
  await db.exec(
    `set role authenticated;set app.uid='${a}';update restaurants set published=true;reset app.uid;set role anon`,
  );
  assert.equal(await count("menu_items"), 1);
  assert.equal(await count("storage.objects"), 1);
  await assert.rejects(db.exec("delete from restaurants"));
  await db.exec(
    `set role authenticated;set app.uid='${b}';update menu_items set price=10;set app.uid='${a}'`,
  );
  assert.equal(await count("menu_items where price=0"), 1);
  await db.exec(
    "update categories set active=false;reset app.uid;set role anon",
  );
  assert.equal(await count("menu_items"), 0);
  await db.exec(
    `reset role; update auth.users set email='owner@example.com' where id='${a}'`,
  );
  await db.exec(await readFile("supabase/scripts/seed.sql", "utf8"));
  assert.equal(await count("menu_items"), 4);
  await db.exec(`set role authenticated; set app.uid='${a}'`);
  await assert.rejects(
    db.exec("insert into restaurants(name,slug) values('Duplicate','two')"),
  );
  await assert.rejects(db.exec("update menu_items set price=-1"));
  await db.exec(
    "update categories set active=true; update menu_items set active=false;reset app.uid;set role anon",
  );
  assert.equal(await count("menu_items"), 0);
  assert.equal(await count("restaurants"), 1);
  assert.equal(await count("restaurant_slugs"), 1);
  await assert.rejects(db.exec("select menu_slug_available('one',null)"));
  await db.exec(`set role authenticated; set app.uid='${a}'`);
  await assert.rejects(
    db.exec(
      `update restaurants set id=gen_random_uuid() where slug like 'basil-%'`,
    ),
  );
  await assert.rejects(
    db.exec(`update restaurants set cover_url='${b}/private' where id='${a}'`),
  );
  await db.exec(`insert into storage.objects values('menu-media','${a}/cover');
    update restaurants set slug='renamed',cover_url='${a}/cover',cuisines=array['Italian'],country='IN' where id='${a}';`);
  await assert.rejects(
    db.exec(
      `update restaurants set opening_hours='{"Sunday":["28:00","18:00"]}'`,
    ),
  );
  await db.exec(
    `update restaurants set opening_hours='{"Sunday":["09:00","18:00"]}'`,
  );
  assert.equal(await allowed("one", a), true);
  await db.exec(`set app.uid='${b}'`);
  await assert.rejects(
    db.exec("update restaurants set slug='one' where slug='two'"),
  );
  await assert.rejects(db.exec("delete from restaurant_slugs"));
  await db.exec("reset app.uid;set role anon");
  assert.equal(await count("storage.objects"), 2);
  assert.equal(
    await count(
      `restaurant_slugs s join restaurants r on r.id=s.restaurant_id where s.slug='one' and r.slug='renamed' and r.id='${a}'`,
    ),
    1,
  );
  await db.exec(
    `set role authenticated;set app.uid='${a}';update restaurants set published=false;reset app.uid;set role anon`,
  );
  assert.equal(await count("restaurant_slugs"), 0);
  assert.equal(await count("storage.objects"), 0);
  await db.exec("reset role");
  await db.exec(
    await readFile(
      "supabase/migrations/003_hours_and_account_limit.sql",
      "utf8",
    ),
  );
  const c = "cccccccc-3333-3333-3333-333333333333";
  await db.exec(
    `insert into auth.users(id) values('${c}'); set role authenticated; set app.uid='${a}'`,
  );
  assert.equal(await count("restaurants"), 2);
  await db.exec(
    "update restaurants set opening_hours='{}', open_24_hours=true",
  );
  assert.equal(await count("restaurants where open_24_hours"), 2);
  await assert.rejects(
    db.exec(
      `update restaurants set opening_hours='{"Monday":["09:00","18:00"]}'`,
    ),
  );
  const extra = "insert into restaurants(name,slug) values('Extra','extra')";
  await assert.rejects(db.exec(extra), /already has a restaurant/);
  await db.exec(`set app.uid='${c}'`);
  await assert.rejects(
    db.exec(
      "insert into restaurants(name,slug) values('Three','three'),('Four','four')",
    ),
    /already has a restaurant/,
  );
  await db.exec("insert into restaurants(name,slug) values('Three','three')");
  await assert.rejects(db.exec(extra), /already has a restaurant/);
  await db.exec("update restaurants set published=true");
  await assert.rejects(db.exec(extra), /already has a restaurant/);
  await db.exec("reset role");
  const controls = await readFile(
    "supabase/migrations/004_category_controls.sql",
    "utf8",
  );
  await db.exec(controls);
  // Recovery must also work on projects that already ran this migration.
  await db.exec(controls);
  await db.exec(`set role authenticated;set app.uid='${a}';
    insert into categories(id,restaurant_id,name) values ('${b}','${a}','Custom');
    update categories set name='Drinks',description='Cold drinks' where id='${b}';
    select reorder_categories(ordered_ids => array['${b}','${a}']::uuid[], restaurant => '${a}');
    update restaurants set published=true where id='${a}'`);
  assert.deepEqual(
    (
      await db.query(
        `select name from categories where restaurant_id='${a}' order by sort_order`,
      )
    ).rows.map((x) => x.name),
    ["Drinks", "Soup"],
  );
  await assert.rejects(
    db.exec(`select reorder_categories('${a}',array['${b}','${b}']::uuid[])`),
  );
  await assert.rejects(db.exec(`delete from categories where id='${a}'`), {
    code: "23503",
  });
  assert.equal(await count(`menu_items where category_id='${a}'`), 1);
  await db.exec(
    `update categories set active=false where id='${b}';set app.uid='${b}'`,
  );
  await assert.rejects(
    db.exec(`select reorder_categories('${a}',array['${a}','${b}']::uuid[])`),
    { code: "42501" },
  );
  await assert.rejects(db.exec(`select account_media_paths('${a}')`));
  await db.exec("reset app.uid;set role anon");
  assert.equal(await count("categories where name='Drinks'"), 0);
  await db.exec(
    `set role authenticated;set app.uid='${a}';update categories set active=true where id='${b}';reset app.uid;set role anon`,
  );
  assert.equal(await count("categories where name='Drinks'"), 1);
  await db.exec(
    `set role authenticated;set app.uid='${a}'; delete from categories where id='${b}'`,
  );
  assert.equal(await count("categories where name='Drinks'"), 0);
  await db.exec(`set role service_role`);
  assert.equal(await count(`account_media_paths('${a}')`), 2);
  await db.exec(`reset role;delete from auth.users where id='${a}'`);
  assert.equal(await count(`categories where restaurant_id='${a}'`), 0);
  await db.exec(
    await readFile("supabase/migrations/005_publication.sql", "utf8"),
  );
  await db.exec(`set role authenticated;set app.uid='${b}'`);
  const publish = "update restaurants set published=true where slug='two'";
  await assert.rejects(db.exec(publish), /profile/);
  await db.exec(
    "update restaurants set country='IN',time_zone='Asia/Kolkata' where slug='two'",
  );
  await assert.rejects(db.exec(publish), /visible dish/);
  await db.exec(
    `insert into categories(id,restaurant_id,name,active) values('${b}','${b}','Lunch',false)`,
  );
  await assert.rejects(db.exec(publish), /visible dish/);
  await db.exec(
    `insert into menu_items(restaurant_id,category_id,dish_name,price,diet_label) values('${b}','${b}','Thali',12,'Veg')`,
  );
  await assert.rejects(db.exec(publish), /visible dish/);
  await db.exec(
    "update categories set active=true;update menu_items set active=false",
  );
  await assert.rejects(db.exec(publish), /visible dish/);
  await db.exec("update menu_items set active=true");
  await db.exec(publish);
  await db.exec("reset app.uid;set role anon");
  assert.equal(await count("restaurants where slug='two'"), 1);
  await db.exec(
    `set role authenticated;set app.uid='${b}';update restaurants set published=false;reset app.uid;set role anon`,
  );
  assert.equal(await count("restaurants where slug='two'"), 0);
  const sample = await readFile("supabase/scripts/test-data.sql", "utf8");
  await db.exec(
    `reset role;insert into auth.users(id,email) values(gen_random_uuid(),'owner@example.com');`,
  );
  await db.exec(sample);
  const demoCount = () =>
    count(
      "menu_items i join restaurants r on i.restaurant_id=r.id where r.slug='spice-route-test'",
    );
  assert.equal(await demoCount(), 20);
  await assert.rejects(db.exec(sample), /empty unpublished draft/);
  await db.exec("set role anon");
  assert.equal(await demoCount(), 19);
  await db.exec(
    `reset role;update auth.users set email='draft@example.com' where id='${c}';update restaurants set published=false where owner_id='${c}'`,
  );
  await db.exec(sample.replace("owner@example.com", "draft@example.com"));
  assert.equal(
    await count(
      `menu_items i join restaurants r on i.restaurant_id=r.id where r.owner_id='${c}' and not r.published`,
    ),
    20,
  );
  await db.exec(
    await readFile("supabase/migrations/006_dish_order.sql", "utf8"),
  );
  await db.exec(`set role authenticated;set app.uid='${c}'`);
  const starters = async () =>
    (
      await db.query(
        "select i.id,i.restaurant_id,i.category_id from menu_items i join categories k on k.id=i.category_id where k.name='Starters' and i.restaurant_id=(select id from restaurants where owner_id=auth.uid()) order by i.sort_order",
      )
    ).rows;
  const dishes = await starters();
  assert.ok(dishes.length > 1);
  const reversed = dishes.map((d) => d.id).reverse();
  const reorderDishes = (ids) =>
    db.query("select reorder_dishes($1,$2,$3::uuid[])", [
      dishes[0].restaurant_id,
      dishes[0].category_id,
      "{" + ids.join(",") + "}",
    ]);
  await reorderDishes(reversed);
  assert.deepEqual(
    (await starters()).map((d) => d.id),
    reversed,
  );
  await assert.rejects(reorderDishes(reversed.slice(1)), /list has changed/);
  await db.exec(`set app.uid='${a}'`);
  await assert.rejects(reorderDishes(reversed), /Category unavailable/);
  await db.exec("reset app.uid;set role anon");
  await assert.rejects(reorderDishes(reversed), /permission denied/);
  await db.exec("reset role");
  await db.exec(
    await readFile("supabase/migrations/007_menu_appearance.sql", "utf8"),
  );
  await db.exec(
    await readFile("supabase/migrations/008_menu_fonts.sql", "utf8"),
  );
  await db.exec(`set role authenticated;set app.uid='${c}'`);
  const appearance = {
    font: "Elegant",
    background: "#fff3df",
    layout: "Grid",
    images: false,
  };
  const updateDesign = (design) =>
    db.query(
      "update restaurants set menu_appearance=$1 where id=$2 returning menu_appearance",
      [JSON.stringify(design), dishes[0].restaurant_id],
    );
  assert.deepEqual(
    (await updateDesign(appearance)).rows[0].menu_appearance,
    appearance,
  );
  assert.equal(
    (await updateDesign({ font: "google:Lora" })).rows[0].menu_appearance.font,
    "google:Lora",
  );
  for (const invalid of [
    { font: "google:bad&url" },
    { font: "invalid" },
    { images: "no" },
    { background: "red" },
    { layout: "unknown" },
  ])
    await assert.rejects(updateDesign(invalid), /check constraint/);
  await db.exec(`set app.uid='${a}'`);
  assert.equal((await updateDesign({})).rows.length, 0);
  await db.exec("reset role");
  await db.exec(
    await readFile("supabase/migrations/009_whatsapp_orders.sql", "utf8"),
  );
  await db.exec(
    await readFile("supabase/migrations/010_order_methods_reviews.sql", "utf8"),
  );
  const seller = (
    await db.query(
      "select id,owner_id from restaurants where slug='spice-route-test'",
    )
  ).rows[0];
  const products = (
    await db.query(
      "select id,price,available,active from menu_items where restaurant_id=$1",
      [seller.id],
    )
  ).rows;
  const product = products.find((p) => p.active && p.available);
  const cart = { [product.id]: 2 };
  const quote = async (method = "pickup", qty = cart, custom = false) =>
    (
      await db.query("select menu_quote($1,$2,$3::jsonb,$4) as result", [
        seller.id,
        method,
        JSON.stringify(qty),
        custom,
      ])
    ).rows[0].result;
  await db.exec("set role anon");
  await assert.rejects(quote(), /not accepting/);
  await db.exec(`set role authenticated;set app.uid='${a}'`);
  assert.equal(
    (
      await db.query(
        "update restaurants set order_whatsapp='+919876543210' where id=$1 returning id",
        [seller.id],
      )
    ).rows.length,
    0,
  );
  await db.exec(`set app.uid='${seller.owner_id}'`);
  await assert.rejects(
    db.exec("update restaurants set ordering_enabled=true"),
    /ordering_configuration/,
  );
  await db.exec(
    "update restaurants set ordering_enabled=true,order_whatsapp='+919876543210',delivery_fee=49.50;reset app.uid;set role anon",
  );
  assert.equal((await quote()).total, 2 * Number(product.price));
  await assert.rejects(quote("dine_in"), /fulfillment/);
  await db.exec(`set role authenticated;set app.uid='${a}'`);
  assert.equal(
    (
      await db.query(
        "update restaurants set google_review_enabled=true where id=$1 returning id",
        [seller.id],
      )
    ).rows.length,
    0,
  );
  await db.exec(`set app.uid='${seller.owner_id}'`);
  await assert.rejects(
    db.exec(
      "update restaurants set google_review_url='https://google.com.evil.test/maps/example'",
    ),
    /constraint/,
  );
  await db.exec(
    "update restaurants set google_review_url='https://g.page/r/example/review',google_review_enabled=true,dine_in_enabled=true,pickup_enabled=false; reset app.uid;set role anon",
  );
  await db.exec("reset role");
  const cleanup = await readFile(
    "supabase/migrations/011_remove_dine_in.sql",
    "utf8",
  );
  await db.exec(cleanup);
  await db.exec("set role anon");
  const migrated = (
    await db.query("select * from restaurants where id=$1", [seller.id])
  ).rows[0];
  assert.equal("dine_in_enabled" in migrated, false);
  assert.equal(migrated.ordering_enabled, false);
  assert.equal(migrated.google_review_enabled, true);
  assert.equal(migrated.order_whatsapp, "+919876543210");
  await assert.rejects(quote(), /not accepting/);
  await db.exec(
    `set role authenticated;set app.uid='${seller.owner_id}';update restaurants set custom_orders=true,ordering_enabled=true,google_review_url='https://maps.app.goo.gl/example';reset app.uid;set role anon`,
  );
  assert.equal((await quote("custom", {}, true)).total, undefined);
  await assert.rejects(quote("dine_in"), /fulfillment/);
  await assert.rejects(quote("dine_in", {}, true), /fulfillment/);
  await assert.rejects(quote("custom"), /fulfillment/);
  await db.exec(
    `set role authenticated;set app.uid='${seller.owner_id}';update restaurants set google_review_enabled=false,google_review_url=null,custom_orders=false,pickup_enabled=true;reset app.uid;set role anon`,
  );
  await assert.rejects(quote("delivery"), /fulfillment/);
  await assert.rejects(quote("pickup", {}, true), /Custom orders/);
  for (const invalid of [0, -1, 100, 0.1, "2"])
    await assert.rejects(
      quote("pickup", { [product.id]: invalid }),
      /quantities/,
    );
  for (const item of [
    ...products.filter((p) => !p.active || !p.available),
    dishes[0],
  ])
    await assert.rejects(
      quote("pickup", { ...cart, [item.id]: 1 }),
      /no longer available/,
    );
  await db.exec(
    `set role authenticated;set app.uid='${seller.owner_id}';update restaurants set custom_orders=true,delivery_enabled=true,minimum_order=100;update menu_items set price=50.25 where id='${product.id}';reset app.uid;set role anon`,
  );
  await assert.rejects(quote("delivery", { [product.id]: 1 }), /minimum/);
  const delivery = await quote("delivery");
  assert.equal(delivery.subtotal, 100.5);
  assert.equal(delivery.total, 150);
  assert.equal(delivery.lines[0].price, 50.25);
  assert.equal((await quote("pickup")).fee, 0);
  assert.equal((await quote("delivery", {}, true)).total, undefined);
  await db.exec(
    `set role authenticated;set app.uid='${seller.owner_id}';update categories set active=false`,
  );
  await assert.rejects(quote(), /no longer available/);
  await db.exec("update restaurants set published=false");
  await assert.rejects(quote("delivery", {}, true), /not accepting/);
  await db.exec(`update categories set active=true;reset role;reset app.uid;`);
  await db.exec(
    await readFile("supabase/migrations/012_manual_plans.sql", "utf8"),
  );
  await db.exec(
    `insert into auth.users(id) values('${a}') on conflict do nothing;insert into menuzest_private.admins values('${a}');set role authenticated;set app.uid='${seller.owner_id}'`,
  );
  await db.exec("reset role");
  await db.exec(
    await readFile("supabase/migrations/014_plan_directory_page.sql", "utf8"),
  );
  await db.exec("set role authenticated");
  const directory = async (page, filter = "All") =>
    (
      await db.query(
        "select plan_directory_page('Paging Business',$1,$2) as result",
        [filter, page],
      )
    ).rows[0].result;
  await assert.rejects(directory(1), /Admin access/);
  await db.exec(`begin;reset role;
    insert into auth.users(id) select md5('paging'||i)::uuid from generate_series(1,101) i;
    insert into restaurants(owner_id,name,slug) select md5('paging'||i)::uuid,'Paging Business '||i,'paging-'||i from generate_series(1,101) i;
    set role authenticated;set app.uid='${a}'`);
  const firstPage = await directory(1);
  assert.equal(firstPage.total, 101);
  assert.equal(firstPage.rows.length, 10);
  const lastPage = await directory(99, "Free draft");
  assert.equal(lastPage.page, 11);
  assert.equal(lastPage.rows.length, 1);
  assert.ok(!firstPage.rows.some((row) => row.id === lastPage.rows[0].id));
  assert.equal((await directory(1, "Active")).total, 0);
  await db.exec("rollback");
  const manage = (op, plan = "digital", ref = "TXN12345") =>
    db.query("select manage_plan($1,$2,$3,1,$5,$4)", [
      seller.id,
      op,
      plan,
      ref,
      plan === "whatsapp" ? 149 : 49,
    ]);
  const planPublish = () =>
    db.query("update restaurants set published=true where id=$1", [seller.id]);
  await assert.rejects(planPublish(), /Activate a plan/);
  await assert.rejects(manage("activate"), /Admin access/);
  await assert.rejects(
    db.exec("select * from plan_directory()"),
    /Admin access/,
  );
  await assert.rejects(
    db.exec("select * from menuzest_private.payments"),
    /permission denied/,
  );
  await db.exec(`set app.uid='${a}';select * from plan_directory()`);
  await manage("activate");
  await assert.rejects(manage("activate"), /duplicate key/);
  await db.exec(`set app.uid='${seller.owner_id}'`);
  await planPublish();
  await assert.rejects(
    db.exec("update restaurants set ordering_enabled=true"),
    /WhatsApp plan/,
  );
  const live = async () =>
    (await db.query("select * from restaurants where id=$1", [seller.id])).rows
      .length;
  await db.exec("reset app.uid;set role anon");
  assert.equal(await live(), 1);
  await db.exec(`set role authenticated;set app.uid='${a}'`);
  await manage("activate", "whatsapp", "TXN99999");
  await db.exec(
    `set app.uid='${seller.owner_id}';update restaurants set ordering_enabled=true;reset app.uid;set role anon`,
  );
  assert.equal((await quote("delivery")).total, 150);
  await db.exec(`set role authenticated;set app.uid='${a}'`);
  const expiry = async () =>
    (await db.query("select expires from plan_directory($1)", [seller.id]))
      .rows[0].expires;
  const initialExpiry = await expiry();
  await db.query(
    "select manage_plan($1,'activate','whatsapp',12,999,'ANNUAL999')",
    [seller.id],
  );
  assert((await expiry()) - initialExpiry >= 365 * 86400000);
  await manage("suspend");
  await db.exec("reset app.uid;set role anon");
  assert.equal(await live(), 0);
  await db.exec(`set role authenticated;set app.uid='${a}'`);
  await manage("resume");
  await db.exec(
    `reset role;update menuzest_private.access set expires_at=now()-interval '1 day' where restaurant_id='${seller.id}';reset app.uid;set role anon`,
  );
  assert.equal(await live(), 0);
  assert.equal(
    (
      await db.query("select * from menu_items where restaurant_id=$1", [
        seller.id,
      ])
    ).rows.length,
    0,
  );
  await db.exec(`set role authenticated;set app.uid='${seller.owner_id}'`);
  assert.equal(await live(), 1);
  await assert.rejects(quote("delivery"), /not accepting/);
  await db.exec(`set app.uid='${a}'`);
  await manage("activate", "digital", "RENEW123");
  await db.exec("reset app.uid;set role anon");
  assert.equal(await live(), 1);
  await assert.rejects(quote("delivery"), /not accepting/);
  await db.exec("reset role");
  for (const file of [
    "012_manual_plans",
    "013_subscription_emails",
    "013_subscription_emails",
    "015_billing",
  ])
    await db.exec(
      await readFile("supabase/migrations/" + file + ".sql", "utf8"),
    );
  assert(
    Object.values(
      (await db.exec(await readFile("supabase/scripts/check-plans.sql", "utf8")))[0]
        .rows[0],
    ).every(Boolean),
  );
  await db.exec(
    `update auth.users set email='test@example.org' where id='${seller.owner_id}';set role authenticated;set app.uid='${a}'`,
  );
  const claim = async () =>
    (await db.query("select * from claim_subscription_email()")).rows[0];
  await assert.rejects(claim(), /permission denied/);
  await manage("activate", "digital", "TXN111222");
  await db.exec("reset app.uid;set role service_role");
  const first = await claim();
  assert.equal(first.event_name, "renewed");
  assert.equal(first.recipient, "test@example.org");
  assert.equal(await claim(), undefined);
  const sent = async (job) =>
    db.query("select finish_subscription_email($1,$2,true)", [
      job.job,
      job.token,
    ]);
  await sent(first);
  await db.exec(`set role authenticated;set app.uid='${a}'`);
  await manage("activate", "whatsapp", "TXN222333");
  await db.exec("reset app.uid;set role service_role");
  const next = await claim();
  assert.equal(next.event_name, "activated");
  await sent(next);
  for (const [days, kind] of [
    [7, "week"],
    [3, "three"],
    [1, "tomorrow"],
    [0, "expired"],
  ]) {
    await db.exec(
      `reset role;update menuzest_private.access set expires_at=now()+interval '${days} days' where restaurant_id='${seller.id}';delete from menuzest_private.subscription_emails where event in ('activated','renewed');set role service_role`,
    );
    const job = await claim();
    assert.equal(job.event_name, kind);
    await sent(job);
    assert.equal(await claim(), undefined);
  }
  await db.exec("reset role;reset app.uid");
  await db.exec(await readFile("supabase/migrations/015_billing.sql", "utf8"));
  const catalog = await readFile("supabase/functions/_shared/plans.ts", "utf8");
  const { transformWithEsbuild } = await import("vite");
  const { code } = await transformWithEsbuild(catalog, "plans.ts");
  const { plans } = await import(
    "data:text/javascript;base64," + Buffer.from(code).toString("base64")
  );
  const login = (id) => db.exec(`set role authenticated;set app.uid='${id}'`);
  const owner = () => login(seller.owner_id);
  const admin = () => login(a);
  const history = async () =>
    (await db.query("select business_billing($1) as b", [seller.id])).rows[0].b;
  const queue = async () =>
    (await db.query("select billing_queue() as q")).rows[0].q.rows;
  const send = (ref, tier = "digital", months = 1, amount = 49, proof = null) =>
    db.query(
      "select submit_payment($1,$2,$3,$4,$5,'test@mock',$6,'image/png')",
      [seller.id, tier, months, amount, ref, proof],
    );
  const review = (id, ok = true, reason = null) =>
    db.query("select review_payment($1,$2,$3)", [id, ok, reason]);
  const payee = () =>
    db.exec("select set_billing_payee('test@mock','Test only')");
  await admin();
  await payee();
  await assert.rejects(history(), /owner required/);
  await assert.rejects(send("BAD123"), /owner required/);
  await db.exec(
    `reset role; delete from menuzest_private.access where restaurant_id='${seller.id}'`,
  );
  await owner();
  await assert.rejects(payee(), /Admin access/);
  await assert.rejects(queue(), /Admin access/);
  await assert.rejects(
    db.exec("select * from menuzest_private.payment_requests"),
    /permission denied/,
  );
  await assert.rejects(send("BAD123", "whatsapp", 1, 49), /Invalid plan/);
  await assert.rejects(send("BAD123", "digital", 1, 49, "YWJj"), /PNG/);
  await send("TEST001", "digital", 1, 49, "iVBORw0KGgo=");
  await assert.rejects(send("TEST002"), /already awaiting/);
  assert.equal((await history()).access, null);
  assert.equal((await history()).history[0].status, "pending_verification");
  await admin();
  const pending = (await queue())[0];
  const proof = () =>
    db.query("select billing_proof($1) as proof", [pending.id]);
  assert.match((await proof()).rows[0].proof, /^data:image/);
  await owner();
  await assert.rejects(review(pending.id), /Admin access/);
  await assert.rejects(proof(), /Admin access/);
  await admin();
  await assert.rejects(review(pending.id, false, ""), /rejection reason/);
  await review(pending.id, false, "No credit found");
  await owner();
  const rejections = async () =>
    (await db.query("select my_menu_access() as result")).rows[0].result
      .rejections;
  assert.equal((await rejections())[seller.id], "No credit found");
  await admin();
  assert.equal((await rejections())[seller.id], undefined);
  await owner();
  assert.equal((await history()).history[0].reason, "No credit found");
  assert.equal((await history()).access, null);
  await send("TEST002");
  assert.equal((await rejections())[seller.id], undefined);
  await admin();
  const id = (await queue())[0].id;
  await review(id);
  const end = await expiry();
  await assert.rejects(review(id), /already reviewed/);
  assert.equal(+(await expiry()), +end);
  await owner();
  assert.equal((await history()).access.plan, "digital");
  await assert.rejects(send("test002"), /already been verified/);
  await send("TEST003", "digital", 12, 499);
  await admin();
  await review((await queue())[0].id);
  assert((await expiry()) - end >= 365 * 86400000);
  await owner();
  await send("TEST004", "whatsapp", 1, 149);
  assert.equal((await history()).access.plan, "digital");
  await admin();
  await review((await queue())[0].id);
  await owner();
  const result = await history();
  assert.equal(result.access.plan, "whatsapp");
  assert.equal(
    result.history.filter((h) => h.reference === "TEST004").length,
    1,
  );
  assert.equal(result.history[0].status, "verified");
  await db.exec(
    `reset role;update menuzest_private.access set expires_at=now()-interval '1 day' where restaurant_id='${seller.id}';set role anon;reset app.uid`,
  );
  assert.equal(await live(), 0);
  await assert.rejects(history(), /permission denied/);
  await owner();
  assert.equal(await live(), 1);
  // Model an existing published business without any paid classification.
  await db.exec(`reset role;reset app.uid;
    update menuzest_private.access set plan='legacy',expires_at=null where restaurant_id='${seller.id}';update restaurants set ordering_enabled=true where id='${seller.id}'`);
  await db.exec(
    await readFile(
      "supabase/migrations/016_subscription_management.sql",
      "utf8",
    ),
  );
  await db.exec(
    await readFile("supabase/migrations/017_dish_portions.sql", "utf8"),
  );
  for (const plan of plans) {
    const amount = async (duration) =>
      (
        await db.query("select menuzest_private.price($1,$2) as price", [
          plan.id,
          duration,
        ])
      ).rows[0].price;
    assert.equal(await amount(1), plan.month);
    assert.equal(await amount(12), null);
  }
  const grant = (
    tier,
    comp = false,
    starts = "now()",
    expires = "now()+interval '1 month'",
    confirm = true,
  ) =>
    db.query(
      `select grant_subscription($1,$2,${starts},${expires},$3,'private trial',$4)`,
      [seller.id, tier, comp, confirm],
    );
  const details = async () =>
    (await db.query("select admin_subscription($1) as b", [seller.id])).rows[0]
      .b;
  const entitlements = async () =>
    (
      await db.query(
        "select has_menu_access($1) as menu,has_menu_access($1,true) as orders",
        [seller.id],
      )
    ).rows[0];
  const snapshot = async () =>
    (
      await db.query(
        `select to_jsonb(r) as business,
     (select jsonb_agg(i order by id) from menu_items i where restaurant_id=r.id) as items,
     (select jsonb_agg(c order by id) from categories c where restaurant_id=r.id) as categories
     from restaurants r where r.id=$1`,
        [seller.id],
      )
    ).rows[0];
  const other = async () =>
    (
      await db.query(
        "select * from menuzest_private.access where restaurant_id<>$1 order by restaurant_id",
        [seller.id],
      )
    ).rows;
  await db.exec(
    await readFile("supabase/migrations/018_plus_only_ordering.sql", "utf8"),
  );
  await db.exec(
    await readFile("supabase/migrations/019_subscription_changes.sql", "utf8"),
  );
  await db.exec(await readFile("supabase/migrations/020_takeaway.sql", "utf8"));
  const submitFood = async (expected, utr = "123456789012", proof = null) =>
    (
      await db.query(
        "select submit_takeaway($1,$2,$3,'shop@bank','Asha','+919876543210',null,null,$4,$5,'image/png') as token",
        [seller.id, JSON.stringify(cart), JSON.stringify(expected), utr, proof],
      )
    ).rows[0].token;
  const beforeOthers = await other();
  const baseline = await snapshot();
  await owner();
  assert.deepEqual(await entitlements(), { menu: true, orders: false });
  await assert.rejects(quote("delivery"), /not accepting/);
  await assert.rejects(
    db.query("update restaurants set delivery_fee=35 where id=$1", [seller.id]),
    /Plus access/,
  );
  const baselineHistory = (await history()).history;
  assert.equal((await history()).access.source, "legacy");
  await assert.rejects(grant("digital"), /Admin access/);
  await assert.rejects(details(), /Admin access/);
  await assert.rejects(
    db.exec("select * from menuzest_private.subscription_changes"),
    /permission denied/,
  );
  await assert.rejects(send("NEWYEAR", "digital", 12, 499), /Invalid plan/);
  await admin();
  await assert.rejects(grant("whatsapp", false, "now()", "null"), /Check plan/);
  await assert.rejects(
    grant("digital", false, "now()", "now()+interval '1 month'", false),
    /Confirm/,
  );
  await grant("digital");
  await owner();
  assert.deepEqual(await entitlements(), { menu: true, orders: false });
  await assert.rejects(
    db.query("update restaurants set takeaway_upi='shop@bank' where id=$1", [
      seller.id,
    ]),
    /Plus access/,
  );
  await assert.rejects(directory(1), /Admin access/);
  await db.exec("begin");
  await send("UPGRADETEST1", "whatsapp", 1, 149);
  assert.equal((await history()).history[0].status, "pending_verification");
  assert.equal((await entitlements()).orders, false);
  await admin();
  assert.equal(
    (
      await db.query("select plan_directory_page($1,'All',1) as page", [
        seller.id,
      ])
    ).rows[0].page.rows[0].id,
    seller.id,
  );
  const upgrade = (await queue()).find((x) => x.reference === "UPGRADETEST1");
  await review(upgrade.id);
  assert.equal((await entitlements()).orders, true);
  await db.exec("savepoint repeated");
  await assert.rejects(review(upgrade.id));
  await db.exec("rollback to repeated;rollback");
  await owner();
  const starter = (await history()).access;
  assert.equal(starter.source, "admin_granted");
  assert.equal(starter.plan, "digital");
  await owner();
  await assert.rejects(
    db.query(
      "update restaurants set ordering_enabled=not ordering_enabled where id=$1",
      [seller.id],
    ),
    /Plus access/,
  );
  await assert.rejects(quote("custom", {}, true), /not accepting/);

  assert(
    Date.parse(starter.expires) - Date.parse(starter.starts) >= 28 * 86400000,
  );
  await assert.rejects(
    db.query("update restaurants set delivery_fee=35 where id=$1", [seller.id]),
    /Plus access/,
  );
  await db.exec("reset app.uid;set role anon");
  assert.equal(await live(), 1);
  await assert.rejects(quote("delivery"), /not accepting/);
  await admin();
  await grant("whatsapp");
  assert.deepEqual(await entitlements(), { menu: true, orders: true });
  await db.exec("reset app.uid;set role anon");
  assert.equal((await quote("delivery")).total, 150);
  {
    await owner();
    await db.exec("begin");
    await db.query(
      "update restaurants set takeaway_upi='shop@bank',currency_code='INR' where id=$1",
      [seller.id],
    );
    await db.exec("reset app.uid;set role anon");
    const expected = await quote();
    const denied = async (fn, re) => {
      await db.exec("savepoint check_failed");
      await assert.rejects(fn(), re);
      await db.exec("rollback to check_failed");
    };
    await denied(() => submitFood({ ...expected, total: 1 }), /price changed/);
    await denied(() => submitFood(expected, "not-valid"), /12-digit/);
    await denied(() => submitFood(expected, "123456789012", "YQ=="), /PNG/);
    const ticket = await submitFood(expected, "123456789012", "iVBORw0KGgo=");
    await denied(() => submitFood(expected), /already submitted/);
    const receipt = async () =>
      (await db.query("select takeaway_receipt($1) as o", [ticket])).rows[0].o;
    assert.equal((await receipt()).status, "pending_verification");
    assert.equal((await receipt()).number, null);
    assert(!("utr" in (await receipt())));
    const queue = async () =>
      (await db.query("select pending_takeaways($1) as o", [seller.id])).rows;
    await denied(queue, /permission denied/);
    await denied(
      () => db.query("select * from menuzest_private.takeaways"),
      /permission denied/,
    );
    await owner();
    const pendingOrder = (await queue())[0].o;
    assert(!("ticket" in pendingOrder));
    const review = async () =>
      (
        await db.query("select review_takeaway($1,true,null) as n", [
          pendingOrder.id,
        ])
      ).rows[0].n;
    const proof = async () =>
      (await db.query("select takeaway_proof($1) as p", [pendingOrder.id]))
        .rows[0].p;
    assert.match(await proof(), /^data:image\/png/);
    await login(seller.owner_id === a ? b : a);
    assert.equal((await queue()).length, 0);
    assert.equal(await proof(), null);
    await denied(review, /unavailable/);
    await owner();
    const number = await review();
    assert(number);
    assert.equal((await receipt()).number, number);
    assert.equal(await proof(), null);
    await denied(review, /Already reviewed/);
    const rejectedTicket = await submitFood(expected, "123456789013");
    await db.query(
      "select review_takeaway($1,false,'No matching bank credit')",
      [(await queue())[0].o.id],
    );
    assert.equal(
      (
        await db.query("select takeaway_receipt($1)->>'status' as s", [
          rejectedTicket,
        ])
      ).rows[0].s,
      "rejected",
    );
    await admin();
    await grant("digital");
    await denied(() => submitFood(expected), /Takeaway unavailable/);
    await grant(
      "whatsapp",
      false,
      "now()-interval '2 days'",
      "now()-interval '1 day'",
    );
    await denied(() => submitFood(expected), /Takeaway unavailable/);
    await db.exec("rollback");
  }
  const portions = [
    { id: "half", name: "Half plate", price: 180, available: true },
    { id: "full", name: "Full plate", price: 320, available: true },
  ];
  const saveSizes = () =>
    db.query("update menu_items set portions=$1::jsonb where id=$2", [
      JSON.stringify(portions),
      product.id,
    ]);
  const sizesCart = { [product.id + ":half"]: 2, [product.id + ":full"]: 1 };
  await db.exec("begin");
  await saveSizes();
  await db.exec("reset app.uid;set role anon");
  const sizedQuote = await quote("delivery", sizesCart);
  assert.equal(sizedQuote.subtotal, 680);
  assert.equal(sizedQuote.total, 729.5);
  assert(
    sizedQuote.lines.some(
      (l) => l.name.endsWith("(Half plate)") && l.amount === 360,
    ),
  );
  await db.exec("savepoint stale");
  await assert.rejects(quote("delivery"), /no longer available/);
  await db.exec("rollback to stale");
  await owner();
  portions[0].available = false;
  await saveSizes();
  await db.exec("reset app.uid;set role anon;savepoint unavailable");
  await assert.rejects(quote("delivery", sizesCart), /no longer available/);
  await db.exec("rollback to unavailable");
  assert.equal(
    (await quote("delivery", { [product.id + ":full"]: 1 })).subtotal,
    320,
  );
  await db.exec("rollback");
  await owner();
  await db.exec("begin");
  await db.query("update restaurants set ordering_enabled=false where id=$1", [
    seller.id,
  ]);
  await db.exec("savepoint disabled_order");
  await assert.rejects(quote("delivery"), /not accepting/);
  await db.exec("rollback to disabled_order");
  await db.query("update restaurants set ordering_enabled=true where id=$1", [
    seller.id,
  ]);
  await db.exec("rollback");
  await admin();
  await grant(
    "whatsapp",
    false,
    "now()-interval '2 months'",
    "now()-interval '1 day'",
  );
  assert.deepEqual(await entitlements(), { menu: true, orders: false });
  await owner();
  await assert.rejects(
    db.query(
      "update restaurants set ordering_enabled=not ordering_enabled where id=$1",
      [seller.id],
    ),
    /Plus access/,
  );
  await assert.rejects(quote("custom", {}, true), /not accepting/);

  await db.exec("reset app.uid;set role anon");
  await assert.rejects(quote("delivery"), /not accepting/);
  await admin();
  await grant("digital", true, "now()", "null");
  assert.deepEqual(await entitlements(), { menu: true, orders: false });
  await grant("whatsapp", true, "now()", "null");
  assert.deepEqual(await entitlements(), { menu: true, orders: true });
  const trial = await details();
  assert.equal(trial.access.complimentary, true);
  assert.equal(trial.access.expires, null);
  assert.equal(trial.changes.length, 5);
  assert(
    trial.changes.every(
      (change) =>
        change.actor === a &&
        change.note === "private trial" &&
        change.source === "admin_granted",
    ),
  );
  await owner();
  assert(!JSON.stringify(await history()).includes("private trial"));
  assert.deepEqual((await history()).history, baselineHistory);
  await db.exec("reset role;reset app.uid");
  assert.deepEqual(await snapshot(), baseline);
  assert.deepEqual(await other(), beforeOthers);
  assert.equal(
    (
      await db.query(
        "select count(*) from menuzest_private.subscription_emails where restaurant_id=$1 and sent_at is null",
        [seller.id],
      )
    ).rows[0].count,
    0,
  );
  await admin();
  await assert.rejects(
    db.query(
      "select manage_plan($1,'activate','whatsapp',12,999,'ANNUAL123')",
      [seller.id],
    ),
    /Check plan/,
  );
  await manage("activate", "whatsapp", "AFTERTEST");
  assert.equal((await details()).access.source, "upi_verified");
  assert.equal((await details()).access.complimentary, false);
  const paidEnd = await expiry();
  await manage("activate", "whatsapp", "AFTERTEST2");
  assert((await expiry()) - paidEnd >= 28 * 86400000);
  await grant("digital");
  assert.deepEqual(await entitlements(), { menu: true, orders: false });
  await grant(
    "digital",
    false,
    "now()-interval '2 months'",
    "now()-interval '1 month'",
  );
  assert.deepEqual(await entitlements(), { menu: false, orders: false });
  await grant(
    "whatsapp",
    true,
    "now()+interval '1 day'",
    "now()+interval '2 days'",
  );
  assert.deepEqual(await entitlements(), { menu: false, orders: false });
  await db.exec("reset role;reset app.uid");
  assert.deepEqual(await snapshot(), baseline);
  await admin();
  await manage("activate", "digital", "STSTART");
  await db.exec(`reset role; reset app.uid;
  update menuzest_private.access set starts_at=now()-interval '15 days',expires_at=now()+interval '15 days' where restaurant_id='${seller.id}';
  update menuzest_private.payments set verified_at=now()-interval '15 days',expires_at=now()+interval '15 days' where reference='STSTART'`);
  const cancel = (v) =>
    db.query("select set_plan_cancellation($1,$2)", [seller.id, v]);
  await admin();
  await assert.rejects(cancel(true), /owner required/);
  await owner();
  assert.equal((await history()).access.credit, 24.5);
  await cancel(true);
  assert.equal((await history()).access.cancel_at_end, true);
  assert.deepEqual(await entitlements(), { menu: true, orders: false });
  await cancel(false);
  await assert.rejects(send("WRONG123", "whatsapp", 1, 100), /Invalid plan/);
  await send("PRORATE1", "whatsapp", 1, 124.5);
  await admin();
  const upgradeRequest = (await queue()).find(
    (q) => q.reference === "PRORATE1",
  );
  assert.equal(upgradeRequest.starter_credit, 24.5);
  // Simulate a later approval day. The reviewed UTR keeps the submitted amount.
  await db.exec(`reset role;reset app.uid;
    update menuzest_private.access set starts_at=starts_at-interval '1 day',expires_at=expires_at-interval '1 day' where restaurant_id='${seller.id}';
    update menuzest_private.payments set verified_at=verified_at-interval '1 day',expires_at=expires_at-interval '1 day' where reference='STSTART'`);
  await admin();
  assert.notEqual((await details()).access.credit, 24.5);
  await review(upgradeRequest.id);
  assert.deepEqual(await entitlements(), { menu: true, orders: true });
  const plusEnd = (await details()).access.expires;
  await manage("activate", "digital", "DOWN123");
  const queued = (await details()).access;
  assert.equal(queued.plan, "whatsapp");
  assert.equal(queued.expires, plusEnd);
  assert(Date.parse(queued.starter_end) > Date.parse(plusEnd));
  assert.deepEqual(await entitlements(), { menu: true, orders: true });
  await assert.rejects(
    manage("activate", "digital", "DOWN234"),
    /already scheduled/,
  );
  await db.exec(
    `reset role;reset app.uid; update menuzest_private.access set starts_at=now()-interval '1 second' where restaurant_id='${seller.id}'`,
  );
  await owner();
  assert.equal((await history()).access.plan, "digital");
  assert.deepEqual(await entitlements(), { menu: true, orders: false });
  await cancel(true);
  await db.exec(
    `reset role;reset app.uid; update menuzest_private.access set starts_at=now()-interval '1 month', expires_at=now()-interval '1 second' where restaurant_id='${seller.id}'`,
  );
  assert.deepEqual(await entitlements(), { menu: false, orders: false });
  await db.exec("set role anon");
  await assert.rejects(quote("delivery"), /not accepting/);
  await admin();
  await grant("digital", true, "now()", "null");
  assert.equal((await details()).access.credit, 0);
  await manage("activate", "digital", "EARLY001");
  const firstEnd = (await details()).access.expires;
  await manage("activate", "digital", "EARLY002");
  const renewed = (await details()).access;
  assert(Date.parse(renewed.expires) > Date.parse(firstEnd));
  assert.equal(renewed.credit, 49);
  assert(renewed.prepaid_seconds >= 28 * 86400);
  await db.query(
    "select manage_plan($1,'activate','whatsapp',1,100,'EARLY003')",
    [seller.id],
  );
  const carried = (await details()).access;
  assert.equal(carried.plan, "whatsapp");
  assert.equal(
    Date.parse(carried.starter_end) - Date.parse(carried.expires),
    renewed.prepaid_seconds * 1000,
  );
  await db.exec("reset role; reset app.uid");
  assert.deepEqual(await snapshot(), baseline);
  await db.exec(
    await readFile("supabase/migrations/021_contact_billing.sql", "utf8"),
  );
  await owner();
  const contactBilling = await history();
  assert(!("settings" in contactBilling));
  assert(
    contactBilling.history.some((payment) => payment.reference === "EARLY003"),
  );
  await assert.rejects(send("PORTAL001"), /permission denied/);
  await assert.rejects(
    manage("activate", "digital", "PORTAL002"),
    /Admin access/,
  );
  await admin();
  await assert.rejects(history(), /owner required/);
  await assert.rejects(grant("digital"), /Starter term is scheduled/);
  // Advance the fixture to the start of its prepaid Starter term.
  await db.exec(
    `reset role;reset app.uid; update menuzest_private.access set starts_at=now()-interval '1 second' where restaurant_id='${seller.id}'`,
  );
  await admin();
  await grant("digital");
  await manage("activate", "whatsapp", "CHATPAY01");
  await owner();
  assert.equal((await history()).access.plan, "whatsapp");
  assert(
    (await history()).history.some(
      (payment) => payment.reference === "CHATPAY01",
    ),
  );
  await db.exec("reset role;reset app.uid");
  await db.exec(
    await readFile("supabase/migrations/022_delivery_minimum.sql", "utf8"),
  );
  await db.exec(
    `reset role;reset app.uid;update restaurants set published=true,ordering_enabled=true,pickup_enabled=true,delivery_enabled=true,minimum_order=100000,takeaway_upi='shop@bank',currency_code='INR' where id='${seller.id}';set role anon`,
  );
  assert.equal((await quote("pickup")).fee, 0);
  await assert.rejects(quote("delivery"), /minimum/);

  await db.exec("reset role;reset app.uid");
  await db.exec(
    await readFile("supabase/migrations/024_delivery_area.sql", "utf8"),
  );
  await assert.rejects(
    db.query("update restaurants set delivery_area=$1 where id=$2", [
      "x".repeat(121),
      seller.id,
    ]),
    /delivery_area/,
  );
  await db.exec("set role anon");

  // Order flow: held quotes, short numbers and pickup stages.
  await db.exec("reset role;reset app.uid");
  await db.exec(
    await readFile("supabase/migrations/023_order_flow.sql", "utf8"),
  );
  const rpc = async (sql, args) => (await db.query(sql, args)).rows;
  const start = async () =>
    (
      await rpc("select start_takeaway($1,$2,'shop@bank') as o", [
        seller.id,
        JSON.stringify(cart),
      ])
    )[0].o;
  const pay = async (hold, utr) =>
    (
      await rpc(
        "select submit_held_takeaway($1,'Asha','+919876543210',null,null,$2) as t",
        [hold, utr],
      )
    )[0].t;
  await db.exec("set role anon");
  const holdOne = await start();
  const holdTwo = await start();
  const ticket1 = await pay(holdOne.hold, "555500000001");
  await assert.rejects(pay(holdOne.hold, "555500000009"), /expired/);
  await assert.rejects(pay(holdTwo.hold, "555500000001"), /already submitted/);
  // The dish sells out after the second customer saw the payment QR.
  await db.exec("reset role");
  await db.query("update menu_items set available=false where id=$1", [
    product.id,
  ]);
  await db.exec("set role anon");
  await assert.rejects(start(), /no longer available/);
  await pay(holdTwo.hold, "555500000002");
  await assert.rejects(
    rpc("select owner_takeaways($1)", [seller.id]),
    /permission denied/,
  );
  await owner();
  const orders = async () =>
    (await rpc("select owner_takeaways($1) as o", [seller.id]))
      .map((x) => x.o)
      .filter((o) => o.utr.startsWith("5555"));
  let [a1, a2] = await orders();
  assert.equal(a1.changed, false);
  assert.equal(a2.changed, true);
  // Numbers follow confirmation order, not submission order.
  await rpc("select review_takeaway($1,true,null)", [a2.id]);
  await rpc("select review_takeaway($1,true,null)", [a1.id]);
  await assert.rejects(rpc("select review_takeaway($1,true,null)", [a1.id]));
  [a1, a2] = await orders();
  assert.equal(a2.number, "MP-1001");
  assert.equal(a1.number, "MP-1002");
  await rpc("select advance_takeaway($1,'ready')", [a1.id]);
  await rpc("select advance_takeaway($1,'collected')", [a1.id]);
  [a1] = await orders();
  assert.equal(a1.stage, "completed");
  await db.exec("reset app.uid;set role anon");
  const receipt = (await rpc("select takeaway_receipt($1) as o", [ticket1]))[0]
    .o;
  assert.equal(receipt.number, "MP-1002");
  assert.equal(receipt.phone_end, "3210");
  assert(receipt.collected && !("phone" in receipt) && !("utr" in receipt));
  await db.exec("reset role");
  await db.exec(
    await readFile("supabase/migrations/025_receipt_utr.sql", "utf8"),
  );
  await db.exec("reset role;reset app.uid");
  await db.exec(
    await readFile("supabase/migrations/026_dine_in_menu.sql", "utf8"),
  );
  await db.exec("set role anon");
  const paid = (await rpc("select takeaway_receipt($1) as o", [ticket1]))[0].o;
  assert.equal(paid.utr, "555500000001");
  assert(!("phone" in paid));
  await db.close();
});

test("WhatsApp request details and international click-to-chat links", async () => {
  const { transformWithEsbuild } = await import("vite");
  const { code } = await transformWithEsbuild(
    await readFile("src/orders.ts", "utf8"),
    "orders.ts",
  );
  const { orderText, whatsappLink, estimate, money, openAt, lastPickup } = await import(
    "data:text/javascript;base64," + Buffer.from(code).toString("base64")
  );
  // Takeaway ends today, or at closing time if that is after midnight.
  assert.equal(
    lastPickup({ open_24_hours: true }, "2026-12-29T14:00"),
    "2026-12-29T23:59",
  );
  assert.equal(
    lastPickup(
      { opening_hours: { Tuesday: ["18:00", "02:00"] } },
      "2026-12-29T23:00",
    ),
    "2026-12-30T02:00",
  );
  const mixed = estimate(
    [
      {
        id: "d",
        dish_name: "Butter Chicken",
        available: true,
        portions: [
          { id: "half", name: "Half plate", available: true, price: 180 },
          { id: "full", name: "Full plate", available: true, price: 320 },
        ],
      },
    ],
    { "d:half": 2, "d:full": 1 },
    0,
  );
  assert.equal(mixed.total, 680);
  assert.equal(money(59, "INR", "en-IN"), "₹59");
  assert.equal(money(98.98, "INR", "en-IN"), "₹98.98");
  assert.equal(money(100.5, "INR", "en-IN"), "₹100.50");
  // 2026-12-28 is a Monday.
  const shop = {
    opening_hours: { Monday: ["11:00", "23:00"], Friday: ["18:00", "02:00"] },
  };
  assert(openAt(shop, "2026-12-28T11:00"));
  assert(!openAt(shop, "2026-12-28T23:01"));
  assert(!openAt(shop, "2026-12-29T12:00"));
  assert(openAt(shop, "2027-01-02T01:30"));
  assert(!openAt(shop, "2027-01-02T12:00"));
  assert(openAt({}, "2026-12-29T03:00"));
  assert(openAt({ ...shop, open_24_hours: true }, "2026-12-29T03:00"));
  const summary = orderText(
    { ...mixed, business: "Kitchen", currency: "INR" },
    "pickup",
    new FormData(),
    false,
    false,
  );
  assert(
    summary.includes("Butter Chicken (Half plate) × 2") &&
      summary.includes("Butter Chicken (Full plate) × 1"),
  );
  const quote = {
    business: "A & B",
    currency: "INR",
    ...estimate(
      [{ id: "a", dish_name: "Crème #1", price: 50.25 }],
      { a: 2 },
      0,
    ),
  };
  for (const method of ["pickup", "delivery", "custom"]) {
    const form = new FormData();
    if (method !== "delivery") form.set("customer", "José");
    if (method === "pickup") form.set("phone", "+442079460018");
    if (method === "delivery") form.set("address", "12 Test Street");
    if (method === "custom") {
      form.set("occasion", "Party");
      form.set("size", "1 kg");
      form.set("details", "Blue & gold");
    }
    const message = orderText(quote, method, form, method === "custom", false);
    for (const phone of ["+919876543210", "+442079460018"]) {
      const link = new URL(whatsappLink(phone, message));
      assert.equal(link.pathname, "/" + phone.slice(1));
      assert.equal(link.searchParams.get("text"), message);
    }
    if (method === "custom") {
      assert.match(message, /Blue & gold/);
      assert.doesNotMatch(message, /Subtotal|Estimated total/);
    } else {
      assert.match(message, /Crème #1 × 2/);
      assert.match(message, /100.50/);
    }
    if (method === "pickup") assert.match(message, /Phone: [+]442079460018/);
    if (method === "delivery")
      {
      assert.doesNotMatch(message, /Name:|Phone:/);
      assert.match(message, /Address: 12 Test Street/);
    }
  }
});

test("subscription emails use current plans, escaped business names and renewal links", async () => {
  const { build } = await import("vite");
  const result = await build({
    configFile: false,
    logLevel: "silent",
    build: {
      write: false,
      lib: {
        entry: "supabase/functions/subscription-emails/message.ts",
        formats: ["es"],
        fileName: "mail",
      },
    },
  });
  const { compose } = await import(
    "data:text/javascript;base64," +
      Buffer.from(result[0].output[0].code).toString("base64")
  );
  for (const event_name of [
    "activated",
    "renewed",
    "week",
    "three",
    "tomorrow",
    "expired",
  ]) {
    for (const tier of ["digital", "whatsapp"]) {
      const { subject, text, html } = compose(
        {
          event_name,
          tier,
          business: "Café & <Example>",
          expiry: "2027-01-10T18:30:00Z",
        },
        "919250301128",
        "test@example.org",
      );
      assert.match(subject, /MenuPetal/);
      assert(!html.includes("<Example>"));
      assert(text.includes("11 January 2027"));
      assert(
        text.includes(tier === "digital" ? "₹49 monthly" : "₹149 monthly"),
      );
      const url = new URL(
        text.split("\n").find((line) => line.startsWith("https://wa.me/")),
      );
      assert.equal(url.pathname, "/919250301128");
      assert(url.searchParams.get("text").includes("Café & <Example>"));
    }
  }
});
