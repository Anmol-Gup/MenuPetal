-- Owners request subscription activation outside the portal. Keep existing
-- requests reviewable and preserve the administrator's verified-payment flow.
revoke execute on function public.submit_payment(uuid,text,int,numeric,text,text,text,text)
  from public, anon, authenticated;

create or replace function public.business_billing(rid uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not exists(select from public.restaurants where id=rid and owner_id=auth.uid())
  then raise exception 'Business owner required'; end if;
  return menuzest_private.billing_info(rid) || jsonb_build_object(
    'grants',(select coalesce(jsonb_agg(jsonb_build_object(
      'at',changed_at,'action',action,'access',assigned_access) order by id desc),'[]')
      from menuzest_private.subscription_changes where restaurant_id=rid and source='admin_granted'));
end $$;
