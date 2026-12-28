begin;

alter table public.restaurants
  add column open_24_hours boolean not null default false,
  add constraint consistent_hours check (not open_24_hours or opening_hours = '{}'::jsonb);

-- Serialize creations for each owner, including concurrent requests from two tabs.
-- An unconditional unique index would reject accounts with existing locations.
create function public.limit_restaurant_creation() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.owner_id is distinct from old.owner_id then
      raise exception 'Restaurant ownership cannot be changed.';
    end if;
    return new;
  end if;
  perform 1 from public.profiles where id = new.owner_id for update;
  if exists(select from public.restaurants where owner_id = new.owner_id) then
    raise exception 'This account already has a restaurant. Refresh the dashboard to manage it.'
      using errcode = '23514';
  end if;
  return new;
end $$;
revoke all on function public.limit_restaurant_creation() from public, anon, authenticated;
create trigger limit_restaurant_creation before insert or update of owner_id
on public.restaurants for each row execute function public.limit_restaurant_creation();

commit;
