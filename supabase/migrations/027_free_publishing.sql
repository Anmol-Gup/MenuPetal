begin;
-- Every business can publish and take orders until a payment provider is added.
-- Suspended businesses stay blocked. Earlier payment records are left in place.
create or replace function public.has_menu_access(rid uuid, ordering boolean default false)
returns boolean language sql stable security definer set search_path='' as $$
 select not exists(select from menuzest_private.access where restaurant_id=rid and suspended)
$$;

-- Manual payments and plan changes are no longer accepted.
revoke execute on function public.set_plan_cancellation(uuid,boolean) from authenticated;
notify pgrst,'reload schema';
commit;
