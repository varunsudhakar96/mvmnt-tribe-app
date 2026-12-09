-- Birthdays: members.dob, set_dob(p_dob) (10–100 years ago or null), my_profile() returns 'dob', admin_members() returns 'birthdays' (next occurrence, age) and totals.dobs.
alter table public.members add column if not exists dob date;
-- Badge descriptions: badges.description (≤280 chars), set via admin_save_badge({id, description}); returned by _badge_detail and my_profile().
alter table public.badges add column if not exists description text;
-- Profile bio: members.bio (≤160 chars), set_bio(p_bio), my_profile() returns 'bio'.
alter table public.members add column if not exists bio text;
CREATE OR REPLACE FUNCTION public.my_profile()
 RETURNS json
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with me as (select id, phone, is_admin, avatar_url, bio, dob from members where auth_user_id = auth.uid() limit 1),
  ranked as (select l.*, rank() over (order by l.total_km desc) as rnk from leaderboard l),
  tiers(badge, km) as (values ('PACER',25),('STRIDER',50),('RANGER',100),('WAYFARER',200),('VOYAGER',300))
  select json_build_object(
    'name', r.name, 'phone', me.phone, 'is_admin', me.is_admin, 'avatar_url', me.avatar_url, 'bio', me.bio, 'dob', me.dob,
    'total_km', round(r.total_km, 2), 'total_runs', r.total_runs, 'badge', r.badge,
    'rank', case when r.total_km > 0 then r.rnk end,
    'runners', (select count(*) from leaderboard where total_km > 0),
    'last_run', r.last_run,
    'next_badge', (select t.badge from tiers t where t.km > r.total_km order by t.km limit 1),
    'next_badge_km', (select t.km from tiers t where t.km > r.total_km order by t.km limit 1),
    'discounts', (select _member_discounts(me.id) from me),
    'best_5k', (select _best_5k(me.id) from me),
    'pb_5k', (select _pb_5k(me.id) from me),
    'pb_5k_self', (select case when m.pb_5k_sec is not null then json_build_object('sec', m.pb_5k_sec, 'on', m.pb_5k_on) end from members m join me on me.id = m.id),
    'events_count', (select count(distinct a.event_id) from activities a join events e on e.id = a.event_id where a.member_id = me.id and e.category in ('community_event','fitness_workshop','trek') and a.detail in ('app check-in','admin check-in') and not a.is_test),
    'programs_count', (select count(distinct a.event_id) from activities a join events e on e.id = a.event_id where a.member_id = me.id and e.category = 'program' and a.detail in ('app check-in','admin check-in') and not a.is_test),
    'upcoming', coalesce((
      select json_agg(json_build_object('id', e.id, 'name', e.name, 'kind', _kind(e.category), 'date', e.event_date,
                                        'time', to_char(e.start_time, 'HH24:MI'), 'venue', e.location, 'poster_url', e.poster_url,
                                        'ticket', g.pass_code, 'status', g.status, 'payment', g.payment_status,
                                        'price', coalesce(e.price_inr, 0), 'due', _due(g, e), 'discount_pct', g.discount_pct,
                                        'checkin_mode', e.checkin_mode, 'test', g.is_test,
                                        'is_today', e.event_date = ist_today(), 'classes', e.classes,
                                        'started', _program_started(e), 'next_class', _next_class(e),
                                        'class_today', e.category = 'program' and e.event_date <= ist_today() and _class_day(e),
                                        'my_classes', (select count(*) from activities a where a.member_id = me.id and a.event_id = e.id and a.detail in ('app check-in','admin check-in')))
                      order by e.event_date, e.start_time nulls last)
      from registrations g join events e on e.id = g.event_id
      where g.member_id = me.id and g.status in ('pending','confirmed') and _visible_signup(g, e)
        and e.is_active and _app_event(e.category) and not _is_past(e)), '[]'::json),
    'recent', coalesce((
      select json_agg(json_build_object('date', x.activity_date, 'km', x.distance_km, 'time_sec', x.duration_sec, 'event', x.name))
      from (select a.activity_date, a.distance_km, a.duration_sec, e.name from activities a left join events e on e.id = a.event_id
            where a.member_id = me.id and a.category = 'weekend_run' and a.distance_km > 0 and not a.is_test
            order by a.activity_date desc limit 8) x), '[]'::json),
    'fitness_tests', coalesce((
      select json_agg(json_build_object('on', t.tested_on, 'test', t.test, 'cm', t.height_cm, 'sec', t.time_sec, 'attempts', t.attempts) order by t.tested_on desc, t.test)
      from fitness_tests t where t.member_id = me.id), '[]'::json),
    'badges', coalesce((
      select json_agg(json_build_object('name', b.name, 'image_url', b.image_url, 'on', ba.awarded_on, 'from', ba.note, 'discount_pct', b.discount_pct, 'description', b.description)
                      order by ba.awarded_on desc, ba.created_at desc)
      from badge_awards ba join badges b on b.id = ba.badge_id where ba.member_id = me.id), '[]'::json),
    'attended', coalesce((
      select json_agg(json_build_object('id', x.id, 'name', x.name, 'kind', x.kind, 'classes', x.classes,
                                        'count', x.n, 'first', x.first, 'last', x.last) order by x.last desc)
      from (select e.id, e.name, _kind(e.category) kind, e.classes, count(*) n,
                   min(a.activity_date) first, max(a.activity_date) last
            from activities a join events e on e.id = a.event_id
            where a.member_id = me.id and a.detail in ('app check-in','admin check-in') and e.category <> 'weekend_run' and not a.is_test
            group by e.id, e.name, e.category, e.classes) x), '[]'::json))
  from me join ranked r on r.id = me.id;
$function$;
