-- Per-event extras: a visual theme, a "cause" line that turns the sign-up button green, an amenities checklist,
-- and start/end route points with a photo and map link each. Saved by admin_save_extras right after admin_save_run.
alter table events
  add column if not exists theme text not null default 'none',
  add column if not exists cause text,
  add column if not exists amenities text[] not null default '{}',
  add column if not exists route_points jsonb not null default '[]'::jsonb;

alter table events drop constraint if exists events_theme_check;
alter table events add constraint events_theme_check check (theme in ('none','christmas'));

create or replace function public._amenity_keys() returns text[] language sql immutable as $$
  select array['water','refreshments','breakfast','medical','washrooms','parking','bag_drop','photos','medal','tshirt','bib','timing','pacers','hydration','certificate','prizes','music','shuttle'];
$$;

create or replace function public.admin_save_extras(p_id uuid, p jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare e events;
  v_theme text := case when p->>'theme' in ('none','christmas') then p->>'theme' else 'none' end;
  v_cause text := left(nullif(btrim(p->>'cause'), ''), 140);
  v_amen text[] := '{}';
  v_route jsonb := '[]'::jsonb;
  v_don numeric := nullif(regexp_replace(coalesce(p->>'donation_inr',''), '[^0-9.]', '', 'g'), '')::numeric;
  x jsonb; lbl text; img text; mp text; n int := 0;
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  if jsonb_typeof(p->'amenities') = 'array' then
    select coalesce(array_agg(distinct a), '{}') into v_amen
      from jsonb_array_elements_text(p->'amenities') a where a = any(_amenity_keys());
  end if;
  if jsonb_typeof(p->'route_points') = 'array' then
    for x in select * from jsonb_array_elements(p->'route_points') loop
      n := n + 1; if n > 6 then exit; end if;
      lbl := left(nullif(btrim(x->>'label'), ''), 40);
      img := nullif(btrim(x->>'image_url'), '');
      mp := nullif(btrim(x->>'map_url'), '');
      if img is not null and img !~* '^https?://' then raise exception 'bad_link'; end if;
      if mp is not null and mp !~* '^https?://' then raise exception 'bad_link'; end if;
      if lbl is null and img is null and mp is null then continue; end if;
      v_route := v_route || jsonb_build_object('label', coalesce(lbl, 'Point ' || n), 'image_url', img, 'map_url', mp, 'note', left(nullif(btrim(x->>'note'), ''), 120));
    end loop;
  end if;
  if v_don is not null and (v_don <= 0 or v_don > 100000) then v_don := null; end if;
  update events set theme = v_theme, cause = v_cause, amenities = v_amen, route_points = v_route, donation_inr = v_don, updated_at = now()
    where id = p_id and _app_event(category) and is_active returning * into e;
  if e.id is null then raise exception 'run_not_found'; end if;
  return _run_admin(e);
end $$;
grant execute on function public.admin_save_extras(uuid, jsonb) to authenticated;

-- _run_public: second jsonb_build_object gained 'theme', 'cause', 'amenities', 'route_points' (see live definition).
