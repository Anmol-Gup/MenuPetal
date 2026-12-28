begin;
-- Keep the settings validation from 007 and allow Google Fonts family names.
alter table public.restaurants drop constraint if exists restaurants_menu_appearance_check;
alter table public.restaurants add constraint restaurants_menu_appearance_check check (
    jsonb_typeof(menu_appearance) = 'object'
    and (menu_appearance - array['background','font','layout','images','descriptions','logo','cover']) = '{}'::jsonb
    and coalesce(menu_appearance->>'background','#ffffff') ~ '^#[0-9A-Fa-f]{6}$'
    and (coalesce(menu_appearance->>'font','Modern') in ('Modern','Classic','Elegant','Playful')
      or (menu_appearance->>'font') ~ '^google:[A-Za-z0-9][A-Za-z0-9 -]{0,63}$')
    and coalesce(menu_appearance->>'layout','Compact list') in ('Compact list','Detailed list','Grid')
    and coalesce(jsonb_typeof(menu_appearance->'images'),'boolean')='boolean'
    and coalesce(jsonb_typeof(menu_appearance->'descriptions'),'boolean')='boolean'
    and coalesce(jsonb_typeof(menu_appearance->'logo'),'boolean')='boolean'
    and coalesce(jsonb_typeof(menu_appearance->'cover'),'boolean')='boolean'
  );
notify pgrst,'reload schema';
commit;
