-- The private order page shows the payment reference the customer submitted.
create or replace function public.takeaway_receipt(secret uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('quote',t.quote,'status',t.status,
 'number',coalesce(t.number,upper(left(t.order_number::text,8))),'reason',t.reason,
 'created',t.created_at,'reviewed',t.reviewed_at,'preferred',t.preferred,
 'ready',t.ready_at,'collected',t.collected_at,'changed',t.changed,
 'utr',t.utr,'customer',t.customer,'phone_end',right(t.phone,4),
 'restaurant',r.id,'logo',r.logo_url,'contact',coalesce(nullif(r.phone,''),r.order_whatsapp),
 'review',case when t.collected_at is not null and r.google_review_enabled then r.google_review_url end)
 from menuzest_private.takeaways t join public.restaurants r on r.id=t.restaurant_id
 where t.ticket=secret
$$;
