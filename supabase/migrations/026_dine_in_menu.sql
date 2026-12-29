-- Dine-in is a browse-only choice on the public menu. It takes no orders.
alter table public.restaurants
  add column dinein_enabled boolean not null default false;
