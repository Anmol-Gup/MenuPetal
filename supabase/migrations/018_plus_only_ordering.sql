create or replace function public.has_menu_access(rid uuid, ordering boolean default false)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from menuzest_private.access where restaurant_id=rid and not suspended and
   ((not ordering and starter_until>now()) or
    ((starts_at is null or starts_at<=now()) and (expires_at is null or expires_at>now())
     and (not ordering or plan='whatsapp'))))
$$;

create or replace function menuzest_private.guard_plan() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and new.id<>old.id then raise exception 'Restaurant ID cannot change.';end if;
 if new.published and (tg_op='INSERT' or not old.published) and not public.has_menu_access(new.id) then
   raise exception 'Activate a plan before publishing.';
 end if;
 -- Preserve stored preferences on downgrade but block new configuration.
 if tg_op='INSERT' and (new.ordering_enabled or new.order_whatsapp is not null or new.delivery_enabled
   or not new.pickup_enabled or new.delivery_fee<>0 or new.minimum_order<>0 or new.custom_orders)
 then raise exception 'Active Plus access is required to configure ordering.'; end if;
 if tg_op='UPDATE'
 and not public.has_menu_access(new.id,true) and
 row(new.ordering_enabled,new.order_whatsapp,new.delivery_enabled,new.pickup_enabled,new.delivery_fee,new.minimum_order,new.custom_orders)
 is distinct from row(old.ordering_enabled,old.order_whatsapp,old.delivery_enabled,old.pickup_enabled,old.delivery_fee,old.minimum_order,old.custom_orders)
 then raise exception 'Active MenuPetal Plus access is required to change WhatsApp settings.';end if;
 return new;
end $$;
