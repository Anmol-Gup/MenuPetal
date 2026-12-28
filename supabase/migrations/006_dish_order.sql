begin;
create or replace function public.reorder_dishes(restaurant uuid, category uuid, ordered_ids uuid[])
returns void language plpgsql security invoker set search_path='' as $$
declare
  current_ids uuid[];
begin
  perform 1 from public.categories c join public.restaurants r on r.id=c.restaurant_id
    where c.id=category and r.id=restaurant and r.owner_id=auth.uid() for update of c;
  if not found then raise exception 'Category unavailable' using errcode='42501'; end if;

  select array_agg(i.id order by i.id) into current_ids
    from public.menu_items i where i.restaurant_id=restaurant and i.category_id=category;
  if current_ids is null or current_ids is distinct from
     (select array_agg(id order by id) from unnest(ordered_ids) as ids(id)) then
    raise exception 'The dish list has changed. Refresh and try again.';
  end if;
  update public.menu_items i set sort_order=pos::integer
    from unnest(ordered_ids) with ordinality as ids(id,pos)
    where i.restaurant_id=restaurant and i.category_id=category
      and i.id=ids.id and i.sort_order<>pos;
end $$;
revoke all on function public.reorder_dishes(uuid,uuid,uuid[]) from public,anon;
grant execute on function public.reorder_dishes(uuid,uuid,uuid[]) to authenticated;
notify pgrst, 'reload schema';
commit;
