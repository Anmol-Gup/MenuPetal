import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { PNG } from "pngjs";
import decode from "jsqr";
import { generate } from "../src/generate.js";
test("scans different restaurant exports at each resolution", async () => {
  for (const slug of ["basil", "little-cafe"])
    for (const size of [1024, 1600, 2400]) {
      const url = "https://example.org/menu/" + slug;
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
  await db.exec(`create role anon;create role authenticated;
 create schema auth;create schema storage;
 create table auth.users(id uuid primary key,email text, raw_user_meta_data jsonb);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.uid',true),'')::uuid$$;
 create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
 create table storage.objects(bucket_id text,name text);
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
  assert.equal(await count("restaurants"), 0);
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
  await db.exec(await readFile("supabase/seed.sql", "utf8"));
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
  await db.close();
});
