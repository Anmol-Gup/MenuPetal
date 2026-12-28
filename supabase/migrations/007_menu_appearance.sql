begin;
-- Existing restaurant ownership and publication policies apply to this column.
alter table public.restaurants add column if not exists menu_appearance jsonb
  not null default '{}'::jsonb check (
    jsonb_typeof(menu_appearance) = 'object'
    and (menu_appearance - array['background','font','layout','images','descriptions','logo','cover']) = '{}'::jsonb
    and coalesce(menu_appearance->>'background','#ffffff') ~ '^#[0-9A-Fa-f]{6}$'
    and coalesce(menu_appearance->>'font','Modern') in ('Modern','Classic','Elegant','Playful')
    and coalesce(menu_appearance->>'layout','Compact list') in ('Compact list','Detailed list','Grid')
    and coalesce(jsonb_typeof(menu_appearance->'images'),'boolean')='boolean'
    and coalesce(jsonb_typeof(menu_appearance->'descriptions'),'boolean')='boolean'
    and coalesce(jsonb_typeof(menu_appearance->'logo'),'boolean')='boolean'
    and coalesce(jsonb_typeof(menu_appearance->'cover'),'boolean')='boolean'
  );
notify pgrst,'reload schema';
commit;
