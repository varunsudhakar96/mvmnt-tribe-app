-- Revenue per paid event (admin only). Tests excluded.
--   online : money that actually came through Razorpay (amount recorded on the registration)
--   manual : sign-ups an organiser marked as paid outside the app (UPI / cash). Older ones never stored an
--            amount, so these are valued at what was due (price minus any badge discount).
--   pending: confirmed-but-unpaid sign-ups still holding a spot, at what is due
--   refund_check: paid online, later removed from the list - money is still with us unless refunded in Razorpay
create or replace function public._revenue(e events) returns jsonb
language sql stable set search_path = public as $$
  with r as (
    select r.*, _due(r, e) as due,
           coalesce(r.amount_inr, 0) as paid,
           (r.razorpay_payment_id is not null) as online
    from registrations r where r.event_id = e.id and not r.is_test
  )
  select jsonb_build_object(
    'online_amt',   coalesce((select sum(paid) from r where online and payment_status = 'confirmed' and status = 'confirmed'), 0),
    'online_count', (select count(*) from r where online and payment_status = 'confirmed' and status = 'confirmed'),
    'manual_amt',   coalesce((select sum(case when paid > 0 then paid else due end) from r where not online and payment_status = 'confirmed' and status = 'confirmed'), 0),
    'manual_count', (select count(*) from r where not online and payment_status = 'confirmed' and status = 'confirmed'),
    'pending_amt',  coalesce((select sum(due) from r where status = 'pending' and _visible_signup((select x from registrations x where x.id = r.id), e)), 0),
    'pending_count',(select count(*) from r where status = 'pending' and _visible_signup((select x from registrations x where x.id = r.id), e)),
    'refund_amt',   coalesce((select sum(paid) from r where online and status = 'cancelled'), 0),
    'refund_count', (select count(*) from r where online and status = 'cancelled'),
    'discount_amt', coalesce((select sum(round(coalesce(e.price_inr,0) * coalesce(discount_pct,0) / 100.0)) from r where status = 'confirmed' and payment_status = 'confirmed' and coalesce(discount_pct,0) > 0), 0),
    'discount_count', (select count(*) from r where status = 'confirmed' and payment_status = 'confirmed' and coalesce(discount_pct,0) > 0)
  );
$$;

-- Expose it on the admin event payload (only meaningful for paid events; null otherwise).
create or replace function public._run_admin(e events) returns json
language sql stable set search_path = public as $$
  select (_run_public(e)::jsonb || jsonb_build_object(
    'attend_url', e.attend_url, 'check_in_code', e.check_in_code, 'badge_id', e.badge_id,
    'signup_count', (select count(*) from registrations r where r.event_id = e.id and r.status = 'confirmed'),
    'pending_count', (select count(*) from registrations r where r.event_id = e.id and r.status = 'pending' and _visible_signup(r, e)),
    'test_count', (select count(*) from registrations r where r.event_id = e.id and r.is_test and r.status in ('pending','confirmed'))
                + (select count(*) from activities a where a.event_id = e.id and a.is_test),
    'revenue', case when coalesce(e.price_inr, 0) > 0 then _revenue(e) else null end,
    'signups', coalesce((select jsonb_agg(jsonb_build_object('member_id', m.id, 'name', m.name, 'phone', coalesce(m.sheet_key, m.phone),
                           'at', r.created_at, 'answers', r.answers, 'attended', r.attended, 'payment', r.payment_status, 'status', r.status,
                           'payment_ref', r.razorpay_payment_id, 'amount', r.amount_inr, 'holds', _holds_spot(r, e), 'ticket', r.pass_code, 'test', r.is_test,
                           'due', _due(r, e), 'discount_pct', r.discount_pct, 'discount', _discount_name(r.discount_badge), 'agreed', _waiver_ok(m))
                           order by (r.status = 'confirmed'), r.created_at)
                         from registrations r join members m on m.id = r.member_id
                         where r.event_id = e.id and r.status in ('pending','confirmed') and _visible_signup(r, e)), '[]'::jsonb),
    'attendees', coalesce((select jsonb_agg(jsonb_build_object('member_id', m.id, 'name', m.name, 'phone', coalesce(m.sheet_key, m.phone),
                           'km', a.distance_km, 'time_sec', a.duration_sec, 'date', a.activity_date, 'at', a.created_at, 'by', a.detail, 'test', a.is_test,
                           'badge', exists (select 1 from badge_awards ba where ba.member_id = m.id and ba.event_id = e.id))
                           order by a.activity_date, a.created_at)
                         from activities a join members m on m.id = a.member_id
                         where a.event_id = e.id and a.detail in ('app check-in','admin check-in')), '[]'::jsonb)))::json;
$$;

-- From now on, marking someone as paid by hand records the amount that was due, so the books stay accurate.
create or replace function public.admin_set_payment(p_id uuid, p_member uuid, p_status text) returns json
language plpgsql security definer set search_path = public as $$
declare e events;
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  if p_status not in ('none','claimed','confirmed','remove') then raise exception 'bad_request'; end if;
  select * into e from events where id = p_id;
  if p_status = 'remove' then
    update registrations set status = 'cancelled' where event_id = p_id and member_id = p_member;
  elsif p_status = 'confirmed' then
    update registrations r set payment_status = 'confirmed', status = 'confirmed',
      amount_inr = case when r.razorpay_payment_id is null and coalesce(r.amount_inr, 0) = 0 then _due(r, e) else r.amount_inr end
      where event_id = p_id and member_id = p_member;
  else
    update registrations set payment_status = case when e.payment_mode = 'online' then 'venue' else p_status end,
      status = case when coalesce(e.price_inr, 0) > 0 then 'pending' else status end
      where event_id = p_id and member_id = p_member and status in ('pending','confirmed');
  end if;
  return _run_admin(e);
end $$;
