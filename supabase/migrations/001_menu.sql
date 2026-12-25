begin;
create table public.profiles (
 id uuid primary key references auth.users on delete cascade, full_name text,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create function public.create_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.profiles(id,full_name) values(new.id,new.raw_user_meta_data->>'full_name');
 return new;
end $$;
revoke execute on function public.create_profile() from public,anon,authenticated;
create trigger new_profile after insert on auth.users for each row execute function public.create_profile();
insert into public.profiles(id,full_name) select id,raw_user_meta_data->>'full_name' from auth.users on conflict do nothing;

create domain public.web_link as text check(value is null or value ~ '^https://[^/[:space:]]+[^[:space:]]*$');
create table public.restaurants (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references public.profiles on delete cascade,
 name text not null check(length(trim(name)) between 1 and 80),
 slug text unique not null check(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 3 and 64),
 tagline text, logo_url text, address text, phone text, email text,
 website_url public.web_link, instagram_url public.web_link, facebook_url public.web_link,
 theme_color text not null default '#c44408' check(theme_color ~ '^#[0-9a-fA-F]{6}$'),
 currency_code text not null default 'INR' check(currency_code ~ '^[A-Z]{3}$'),
 published boolean not null default false,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(logo_url is null or logo_url like id::text||'/%')
);
create index restaurants_owner on public.restaurants(owner_id);
create table public.categories (
 id uuid primary key default gen_random_uuid(),
 restaurant_id uuid not null references public.restaurants on delete cascade,
 name text not null check(length(trim(name)) between 1 and 80), description text,
 sort_order integer not null default 0, active boolean not null default true,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(restaurant_id,id),unique(restaurant_id,name)
);
create index category_order on public.categories(restaurant_id,sort_order);
create table public.menu_items (
 id uuid primary key default gen_random_uuid(), item_id bigint generated always as identity unique,
 restaurant_id uuid not null references public.restaurants on delete cascade,
 category_id uuid not null, foreign key(restaurant_id,category_id) references public.categories(restaurant_id,id) on delete cascade,
 dish_name text not null check(length(trim(dish_name)) between 1 and 80),description text,
 price numeric(12,2) not null check(price>=0 and price <> 'NaN'::numeric),
 image_url text check(image_url is null or image_url ~ '^https://[^/[:space:]]+[^[:space:]]*$' or image_url like restaurant_id::text||'/%'),
 diet_label text not null check(diet_label in ('Veg','Non-Veg','Egg','Other')),
 active boolean not null default true,available boolean not null default true,sort_order integer not null default 0,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index dish_order on public.menu_items(restaurant_id,category_id,sort_order);
create function public.touch_updated() returns trigger language plpgsql set search_path='' as $$
begin new.updated_at=now(); return new; end $$;
do $$
declare t text;
begin
 foreach t in array array['profiles','restaurants','categories','menu_items'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('create trigger stamp before update on public.%I for each row execute function public.touch_updated()',t);
 execute format('revoke all on public.%I from anon,authenticated,public',t);
 execute format('grant select,insert,update,delete on public.%I to authenticated',t);
 end loop;
end $$;
grant select on public.restaurants,public.categories,public.menu_items to anon;
create policy profile_read on public.profiles for select to authenticated using(id=auth.uid());
create policy profile_update on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
create policy owner on public.restaurants for all to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());
create policy live on public.restaurants for select using(published);
create policy owner on public.categories for all to authenticated using(exists(select from public.restaurants r where r.id=restaurant_id and r.owner_id=auth.uid()));
create policy live on public.categories for select using(active and exists(select from public.restaurants r where r.id=restaurant_id and r.published));
create policy owner on public.menu_items for all to authenticated using(exists(select from public.restaurants r where r.id=restaurant_id and r.owner_id=auth.uid()));
create policy live on public.menu_items for select using(active and exists(select from public.categories c join public.restaurants r on r.id=c.restaurant_id where c.id=category_id and c.active and r.published));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('menu-media','menu-media',false,2097152,array['image/png','image/jpeg','image/webp']);
create policy media_owner on storage.objects for insert to authenticated with check(
 bucket_id='menu-media' and exists(select from public.restaurants r where r.id::text=split_part(storage.objects.name,'/',1) and r.owner_id=auth.uid()));
create policy media_read on storage.objects for select using(bucket_id='menu-media' and exists(
 select from public.restaurants r where r.id::text=split_part(storage.objects.name,'/',1) and
 (r.owner_id=auth.uid() or (r.published and (r.logo_url=storage.objects.name or exists(
 select from public.menu_items i join public.categories c on c.id=i.category_id where i.restaurant_id=r.id and i.active and c.active and i.image_url=storage.objects.name))))));
commit;
