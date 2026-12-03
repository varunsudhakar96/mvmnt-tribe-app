-- Sign up & donate: on a free event with a cause, members can pledge a donation (paid via the event's UPI QR),
-- say they've paid, and the organiser confirms it with the amount. The ticket turns green once they've donated.
alter table registrations
  add column if not exists donation text not null default 'none',
  add column if not exists donation_inr numeric;
alter table registrations drop constraint if exists registrations_donation_check;
alter table registrations add constraint registrations_donation_check check (donation in ('none','pledged','claimed','confirmed'));
alter table events add column if not exists donation_inr numeric;   -- suggested amount (optional)

create or replace function public._donation_on(e events) returns boolean language sql stable as $$
  select e.cause is not null and coalesce(e.price_inr, 0) = 0 and (e.payment_qr_url is not null or e.upi_id is not null);
$$;

-- Member: 'pledged' (chose Sign up & donate), 'claimed' (tapped I've donated), 'none' (changed their mind before confirming)
create or replace function public.set_donation(p_id uuid, p_state text) returns json
language plpgsql security definer set search_path = public as $$
declare e events; m members; r registrations;
begin
  if p_state not in ('pledged','claimed','none') then raise exception 'bad_request'; end if;
  select * into e from events where id = p_id and _app_event(category) and is_active;
  if e.id is null then raise exception 'run_not_found'; end if;
  select * into m from members where auth_user_id = auth.uid();
  if m.id is null then raise exception 'not_logged_in'; end if;
  select * into r from registrations where event_id = e.id and member_id = m.id and status in ('pending','confirmed') order by created_at desc limit 1;
  if r.id is null then raise exception 'not_signed_up'; end if;
  if r.donation = 'confirmed' then return _run_public(e); end if;   -- already settled by the organiser
  if not _donation_on(e) and p_state <> 'none' then raise exception 'donations_off'; end if;
  update registrations set donation = p_state where id = r.id;
  return _run_public(e);
end $$;
grant execute on function public.set_donation(uuid, text) to authenticated;

-- Organiser: confirm with an amount, or clear
create or replace function public.admin_set_donation(p_id uuid, p_member uuid, p_state text, p_amount numeric default null) returns json
language plpgsql security definer set search_path = public as $$
declare e events;
begin
  if not is_admin() then raise exception 'not_admin'; end if;
  if p_state not in ('confirmed','none') then raise exception 'bad_request'; end if;
  select * into e from events where id = p_id;
  if e.id is null then raise exception 'run_not_found'; end if;
  update registrations set donation = p_state,
    donation_inr = case when p_state = 'confirmed' then coalesce(p_amount, donation_inr, e.donation_inr) else null end
    where event_id = p_id and member_id = p_member and status in ('pending','confirmed');
  return _run_admin(e);
end $$;
grant execute on function public.admin_set_donation(uuid, uuid, text, numeric) to authenticated;

-- _run_public gained: donation_on, donation_inr, my_donation, my_donation_inr
-- _run_admin signups gained: donation, donation_inr; revenue shown when price > 0 or any donation exists
-- _revenue gained: donation_amt, donation_count (confirmed), donation_claimed (say donated, to check), donation_pledged
-- admin_save_extras accepts donation_inr

-- Re-signing up after a cancel reuses the old registration row; start the donation fresh (confirmed ones stay).
create or replace function public._reset_donation_on_revive() returns trigger language plpgsql as $$
begin
  if old.status = 'cancelled' and new.status in ('pending','confirmed') and new.donation in ('pledged','claimed') then
    new.donation := 'none'; new.donation_inr := null;
  end if;
  return new;
end $$;
drop trigger if exists trg_reset_donation_on_revive on registrations;
create trigger trg_reset_donation_on_revive before update of status on registrations
  for each row execute function _reset_donation_on_revive();
