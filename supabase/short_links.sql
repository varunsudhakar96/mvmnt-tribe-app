-- Short links: mvmnttribe.com/<slug>. Vercel rewrites single-segment paths to the app; main.jsx turns them into #/e/<slug>.
alter table events add column if not exists slug text;
create unique index if not exists events_slug_key on events (lower(slug)) where slug is not null;
-- _slugify, _unique_slug, run_by_slug (public, anon ok), trigger trg_slug_on_insert, admin_save_extras accepts 'slug'
-- (reserved: api login admin run runs events profile me ticket assets e). _run_public returns 'slug'.
-- Live definitions are in the database; see conversation of 2026-12-03.

-- admin_add_signup(p_id, p_phone, p_name, p_paid): organiser puts someone on the list by phone; ignores capacity,
-- signup_enabled and the waiver. New numbers need a name. Paid → confirmed with amount recorded; else pending.
