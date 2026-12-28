begin;

-- Dishes still cascade from restaurants, but cannot disappear with a category.
alter table public.menu_items
  drop constraint menu_items_restaurant_id_category_id_fkey,
  add constraint menu_items_restaurant_id_category_id_fkey
    foreign key (restaurant_id, category_id)
    references public.categories(restaurant_id, id)
    on delete no action deferrable initially deferred;

create or replace function public.reorder_categories(restaurant uuid, ordered_ids uuid[])
returns void language plpgsql security invoker set search_path='' as $$
declare
  current_ids uuid[];
begin
  perform 1 from public.restaurants r
    where r.id=restaurant and r.owner_id=auth.uid() for update;
  if not found then raise exception 'Restaurant unavailable' using errcode='42501'; end if;

  select array_agg(c.id order by c.id) into current_ids
    from public.categories c where c.restaurant_id=restaurant;
  if current_ids is null or current_ids is distinct from
      (select array_agg(id order by id) from unnest(ordered_ids) as ids(id)) then
    raise exception 'Categories have changed. Refresh and try again.';
  end if;
  update public.categories c set sort_order=pos::integer
    from unnest(ordered_ids) with ordinality as ids(id,pos)
    where c.restaurant_id=restaurant and c.id=ids.id and c.sort_order<>pos;
end $$;
revoke all on function public.reorder_categories(uuid,uuid[]) from public, anon;
grant execute on function public.reorder_categories(uuid,uuid[]) to authenticated;

-- Only the server-side account deletion function can list these object paths.
create or replace function public.account_media_paths(account uuid)
returns table(path text) language sql stable security definer set search_path='' as $$
  select o.name from storage.objects o
  where o.bucket_id='menu-media' and o.owner_id=account::text
  order by o.name limit 100;
$$;
revoke all on function public.account_media_paths(uuid) from public,anon,authenticated;
grant execute on function public.account_media_paths(uuid) to service_role;
-- Ask PostgREST to discover the RPCs immediately after this transaction commits.
notify pgrst, 'reload schema';
commit;
