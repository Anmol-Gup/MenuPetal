begin;
-- Leave existing live menus untouched. Check every transition from draft to live.
create function public.check_menu_publication() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if not new.published then return new; end if;
  if tg_op='UPDATE' and old.published then return new; end if;
  if new.country is null or nullif(trim(new.time_zone),'') is null
     or nullif(trim(new.name),'') is null or new.slug is null or new.currency_code is null then
    raise exception 'Complete the restaurant profile before publishing.' using errcode='23514';
  end if;
  if tg_op='INSERT' or not exists (
    select from public.categories c join public.menu_items i
      on i.restaurant_id=c.restaurant_id and i.category_id=c.id
    where c.restaurant_id=new.id and c.active and i.active
  ) then
    raise exception 'Add a visible dish to a visible category before publishing.' using errcode='23514';
  end if;
  return new;
end $$;
revoke all on function public.check_menu_publication() from public,anon,authenticated;
create trigger check_menu_publication before insert or update of published on public.restaurants
  for each row execute function public.check_menu_publication();
commit;
