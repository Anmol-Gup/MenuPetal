begin;

create function public.valid_menu_hours(hours jsonb) returns boolean
language sql immutable strict set search_path='' as $$
  select case when jsonb_typeof(hours) <> 'object' then false else not exists (
    select from jsonb_each(hours) as entry(day, times)
    where day not in ('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday')
    or case when jsonb_typeof(times) <> 'array' then true else
      jsonb_array_length(times) <> 2
      or coalesce(times->>0,'') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      or coalesce(times->>1,'') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      or times->>0 = times->>1 end
  ) end
$$;

alter table public.restaurants
  add column cuisines text[] not null default '{}',
  add column cover_url text check (cover_url is null or cover_url like id::text || '/%'),
  add column city text,
  add column state text,
  add column postal_code text,
  add column country text check (country ~ '^[A-Z]{2}$'),
  add column time_zone text,
  add column opening_hours jsonb not null default '{}' check (public.valid_menu_hours(opening_hours));

-- A single namespace reserves both current and previously printed slugs.
create table public.restaurant_slugs (
  slug text primary key,
  restaurant_id uuid not null references public.restaurants(id) on delete cascade
);
create index restaurant_slugs_by_restaurant on public.restaurant_slugs(restaurant_id);
alter table public.restaurant_slugs enable row level security;
revoke all on public.restaurant_slugs from public, anon, authenticated;
grant select on public.restaurant_slugs to anon, authenticated;
create policy published_slugs on public.restaurant_slugs for select
  using (exists(select 1 from public.restaurants r where r.id=restaurant_id and r.published));
insert into public.restaurant_slugs select slug,id from public.restaurants;

create function public.keep_restaurant_slug() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='UPDATE' and new.id is distinct from old.id then
    raise exception 'Restaurant identifiers are permanent';
  end if;
  insert into public.restaurant_slugs(slug,restaurant_id) values(new.slug,new.id)
    on conflict(slug) do nothing;
  if not exists(select from public.restaurant_slugs s where s.slug=new.slug and s.restaurant_id=new.id) then
    raise exception 'That menu slug is reserved' using errcode='23505';
  end if;
  return new;
end $$;
revoke all on function public.keep_restaurant_slug() from public,anon,authenticated;
create trigger reserve_menu_slug after insert or update of id,slug on public.restaurants
  for each row execute function public.keep_restaurant_slug();

-- Return only availability, including reservations on unpublished menus.
create function public.menu_slug_available(candidate text, editing_id uuid default null)
returns boolean language sql stable security definer set search_path='' as $$
  select auth.uid() is not null and not exists (
    select from public.restaurant_slugs s join public.restaurants r on r.id=s.restaurant_id
    where s.slug=candidate and (r.id is distinct from editing_id or r.owner_id<>auth.uid())
  );
$$;
revoke all on function public.menu_slug_available(text,uuid) from public, anon;
grant execute on function public.menu_slug_available(text,uuid) to authenticated;

create policy published_cover on storage.objects for select using (
  bucket_id='menu-media' and exists (
    select from public.restaurants r where r.published and r.cover_url=storage.objects.name
  )
);
commit;
