-- A note customers see before entering a delivery address. It is not a distance check.
alter table public.restaurants add column delivery_area text
 check (length(delivery_area) <= 120);
