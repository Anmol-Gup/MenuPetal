begin;
create or replace function public.plan_directory_page(search_term text, status_filter text, page_number integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select from menuzest_private.admins where user_id=auth.uid()) then
    raise exception 'Admin access required';
  end if;
  return (
    with directory as (
      select r.id,r.created_at,r.name as business,u.email::text,a.plan,a.expires_at as expires,a.suspended,
        case when a.plan is null then 'Free draft'
             when a.suspended then 'Suspended'
             when a.expires_at <= now() then 'Expired'
             when a.expires_at <= now()+interval '168 hours' then 'Due soon'
             else 'Active' end as status
      from public.restaurants r join auth.users u on u.id=r.owner_id
      left join menuzest_private.access a on a.restaurant_id=r.id
      where r.id::text=trim(search_term) or r.name ilike '%'||trim(search_term)||'%'
         or u.email ilike '%'||trim(search_term)||'%'
    ), matches as (
      select * from directory where status_filter='All' or status=status_filter
    ), counts as (
      select count(*) as total from matches
    ), bounds as (
      select total, greatest(1,least(page_number,(total+9)/10)) as page from counts
    ), slice as (
      select * from matches order by created_at desc,id limit 10 offset (select (page-1)*10 from bounds)
    )
    select jsonb_build_object('total',total,'page',page,'rows',
      coalesce((select jsonb_agg(to_jsonb(s)-'created_at' order by s.created_at desc,s.id) from slice s),'[]'::jsonb))
    from bounds
  );
end $$;
revoke all on function public.plan_directory_page(text,text,integer) from public,anon;
grant execute on function public.plan_directory_page(text,text,integer) to authenticated;
notify pgrst,'reload schema';
commit;
