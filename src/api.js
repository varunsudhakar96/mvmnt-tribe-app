import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_KEY, EMAIL_DOMAIN } from './config.js';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true },
});

// ---- Stay logged in ----
// Safari throws away a site's saved data after a week without a visit, which logged people out. The app also
// keeps the login in a first-party cookie set by /api/session on our own domain, which Safari leaves alone,
// and restores from it when it opens and finds nothing saved. Quietly does nothing where /api isn't served (local tests).
const keepLogin = (session) => {
  if (!session?.refresh_token) return;
  fetch('/api/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: session.refresh_token }), keepalive: true }).catch(() => {});
};
const forgetLogin = () => fetch('/api/session', { method: 'DELETE', keepalive: true }).catch(() => {});
export async function restoreLogin() {
  try {
    const r = await fetch('/api/session', { headers: { Accept: 'application/json' } });
    if (r.status !== 200) return null;
    const s = await r.json();
    if (!s?.access_token || !s?.refresh_token) return null;
    const { data, error } = await supabase.auth.setSession({ access_token: s.access_token, refresh_token: s.refresh_token });
    return error ? null : data.session;
  } catch { return null; }
}
supabase.auth.onAuthStateChange((event, session) => {
  if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') keepLogin(session);
  if (event === 'SIGNED_OUT') forgetLogin();
});

// Indian mobile numbers: accept +91, a leading 0 and spaces; return 10 digits or null.
export function normalisePhone(raw) {
  let d = String(raw ?? '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}

export const formatPhone = (digits) =>
  digits.length > 5 ? `${digits.slice(0, 5)} ${digits.slice(5, 10)}` : digits;

const MESSAGES = {
  invalid_phone: 'Enter a 10-digit mobile number.',
  name_required: 'Add your name so the Tribe knows who you are.',
  password_too_short: 'Use at least 6 characters.',
  password_too_long: 'Keep it under 72 characters.',
  weak_password: 'Choose a stronger password.',
  has_account: 'This number already has an account. Log in with your password.',
  invalid_credentials: "That password isn't right. Try again, or tap Forgot password.",
  network: "Couldn't reach Mvmnt Tribe. Check your connection and try again.",
  server_error: 'Something went wrong on our side. Try again in a minute.',
  // WhatsApp codes
  code_required: 'Confirm your number with a WhatsApp code first.',
  otp_not_ready: "WhatsApp codes aren't switched on yet. Use your password.",
  wait_before_resend: 'Give it a few seconds before asking for another code.',
  too_many_codes: 'Too many codes asked for this number. Try again in an hour.',
  send_failed: "We couldn't send the code on WhatsApp. Try again in a minute.",
  wrong_otp: "That code isn't right. Check WhatsApp and try again.",
  code_expired: 'That code has expired. Ask for a new one.',
  too_many_attempts: 'Too many wrong tries. Ask for a new code.',
  no_account: "This number doesn't have an account yet. Create one first.",
  // runs
  run_not_found: 'This event is no longer listed.',
  slug_taken: 'That short link is already used by another event. Try a different one.',
  tool_off: 'This tool is no longer on for this event.',
  tool_closed: 'The tool is only open to signed-up members on the day of the event.',
  slug_short: 'The short link needs at least 3 letters.',
  not_today: 'Check-in opens on the day of the run.',
  wrong_code: "This QR code isn't for this run. Scan the code at the start line.",
  no_form: "Check-in isn't set up for this run yet. Let the organiser know.",
  not_qr: "That isn't a Mvmnt Tribe check-in code. Scan the QR at the start line.",
  camera_denied: 'Camera access is blocked. Allow the camera for this site in your browser settings, or scan the venue QR with your phone camera app.',
  camera_unavailable: "This browser can't open the camera. Scan the venue QR with your phone camera app instead.",
  // admin
  not_admin: 'Only organisers can do this.',
  run_name_required: 'Add the run name.',
  date_required: 'Pick the run date.',
  bad_link: 'Links must start with https://',
  upload_failed: "The poster didn't upload. Try a smaller image or try again.",
  // sign-ups
  not_logged_in: 'Log in first.',
  run_over: 'This run has finished.',
  signups_closed: 'Sign-ups are closed for this run.',
  answer_required: 'Answer the questions marked *.',
  answer_too_long: 'One of your answers is too long.',
  answer_not_number: 'Enter a number where it asks for one.',
  answer_bad_choice: 'Pick one of the options given.',
  run_full: 'Sold out — all spots are taken.',
  bad_upi: 'That UPI ID looks wrong. It should look like name@okhdfc.',
  bad_distance: 'Enter a distance between 0.5 and 60 km.',
  name_needed: "That number isn't in the Tribe yet. Add their name too.",
  choice_needs_options: 'Add at least one option to every multiple-choice question.',
  // programs, badges, ending
  event_ended: 'This has ended. Check-in is closed.',
  program_not_started: "This program hasn't started yet. Check in from the first class.",
  program_started: 'This program has already started, so sign-ups are closed.',
  program_not_joined: "Check-in is only for people who signed up for this program.",
  not_class_day: "There's no class today, so there's nothing to check in to.",
  bad_class_date: "That date isn't one of this program's class days.",
  bad_time: 'A 5K time should be between 10 minutes and 2 hours.',
  bio_too_long: 'Keep your bio under 160 characters.',
  bad_dob: 'Pick your actual date of birth.',
  badge_desc_too_long: 'Keep the description under 280 characters.',
  bad_date: 'That date is in the future.',
  waiver_required: 'Please read the participation terms and tick to agree before continuing.',
  waiver_changed: 'The participation terms were just updated. Please read the new version and agree again.',
  waiver_too_short: 'The terms need a bit more than that.',
  waiver_too_long: 'The terms are too long (5,000 characters max).',
  classes_required: 'Enter how many classes the program has (1 to 100).',
  bad_class_date: 'Pick a class date between the start date and today.',
  badge_not_found: 'That badge no longer exists. Pick another.',
  badge_name_required: 'Give the badge a name.',
  badge_name_too_long: 'Keep the badge name under 60 characters.',
  badge_image_required: 'Add an image for the badge.',
  member_not_found: "Couldn't find that member. Search again.",
  bad_badge_date: "The date can't be in the future.",
  bad_file: 'Upload the file again, then submit.',
  file_too_big: 'That file is over 10 MB. Try a smaller one or a screenshot.',
  bad_file_type: 'Upload a photo (JPG, PNG, HEIC) or a PDF.',
  // online payment
  payments_not_ready: "Online payment isn't switched on yet. Please message the organiser.",
  payment_cancelled: 'Payment not completed, so nothing was booked. Tap Pay to try again.',
  preview_event: "This event isn't live yet, so real payments are off. Use the test payment instead.",
  not_preview: 'This event is live now. Pay in the app as usual.',
  bad_discount: "That badge discount isn't available on your account.",
  discounts_off: 'Badge discounts don\'t apply to this event.',
  bad_discount_pct: 'The discount must be between 0 and 100%.',
  no_login_for_number: "That number doesn't have a login yet, so there's nothing to reset. They can just log in and set a password.",
  cant_reset_self: "You can't reset your own login from here.",
  order_failed: "Couldn't start the payment. Try again in a minute.",
  bad_signature: "We couldn't confirm that payment. If money left your account, it will show here within a few minutes; otherwise message the organiser.",
  payment_not_complete: 'The payment is still processing. Refresh in a minute.',
  already_paid: "You've already paid for this one.",
  not_online: 'This event takes payment by UPI QR. Use the QR below.',
  not_signed_up: 'Sign up first, then pay.',
  donations_off: 'Donations aren\'t open on this event.',
  not_paid_event: 'This one is free.',
  amount_mismatch: "That payment amount doesn't match. Please message the organiser.",
  checkout_failed: "Razorpay didn't load. Check your connection and try again.",
  bad_price: 'Online payments need a price of at least ₹1.',
  venue_not_allowed: "Pay at venue isn't available for this one.",
  ticket_only: 'For this event the organiser scans your ticket. Open My ticket and show it at the door.',
  ticket_not_found: "That isn't a Mvmnt Tribe ticket, or the code is wrong.",
  ticket_cancelled: 'This ticket was cancelled.',
  wrong_event: 'This ticket is for a different event.',
};
export const messageFor = (code) => MESSAGES[code] ?? MESSAGES.server_error;

class ApiError extends Error {
  constructor(code, extra = {}) { super(code); this.code = code; Object.assign(this, extra); }
}

async function memberAuth(payload) {
  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/member-auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new ApiError('network');
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.ok === false) throw new ApiError(body.error ?? 'server_error', { triesLeft: body.tries_left });
  return body;
}

// status: 'has_account' | 'member' | 'new'; otp: WhatsApp codes are switched on
export async function checkPhone(phone) {
  const r = await memberAuth({ action: 'status', phone });
  return { status: r.status, otp: Boolean(r.otp) };
}

// ---- WhatsApp codes ----
export async function sendCode(phone, purpose) {
  return (await memberAuth({ action: 'send_code', phone, purpose })).sent_to;
}

// signup: creates the account; reset: sets a new password; login: no password needed.
export async function verifyCode({ phone, purpose, code, password, name }) {
  let r;
  try {
    r = await memberAuth({ action: 'verify_code', phone, purpose, code, password, name });
  } catch (e) {
    if (e.code === 'wrong_code') throw new ApiError('wrong_otp', { triesLeft: e.triesLeft });
    throw e;
  }
  if (purpose === 'login') {
    const { data, error } = await supabase.auth.verifyOtp({ token_hash: r.token_hash, type: 'magiclink' });
    if (error) throw new ApiError('code_expired');
    return data.session;
  }
  return logIn({ phone, password });
}

// ---- Online payment (Razorpay) ----
async function payments(payload) {
  const { data: sess } = await supabase.auth.getSession();
  const token = sess?.session?.access_token;
  if (!token) throw new ApiError('not_logged_in');
  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/payments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new ApiError('network');
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.ok === false) throw new ApiError(body.error ?? 'server_error');
  return body;
}

let checkoutScript;
function loadCheckout() {
  if (window.Razorpay) return Promise.resolve();
  checkoutScript ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = resolve;
    s.onerror = () => { checkoutScript = null; reject(new ApiError('checkout_failed')); };
    document.head.appendChild(s);
  });
  return checkoutScript;
}

// Opens Razorpay for a pending sign-up. Resolves with the updated event once the payment is verified.
export async function payOnline(eventId) {
  await loadCheckout();
  const o = await payments({ action: 'order', event_id: eventId });
  const paid = await new Promise((resolve, reject) => {
    const rz = new window.Razorpay({
      key: o.key_id, amount: o.amount, currency: o.currency, order_id: o.order_id,
      name: o.name, description: o.description, prefill: o.prefill,
      theme: { color: '#0a0a0a' },
      handler: resolve,
      modal: { ondismiss: () => reject(new ApiError('payment_cancelled')) },
    });
    rz.open();
  });
  try {
    await payments({ action: 'verify', order_id: paid.razorpay_order_id, payment_id: paid.razorpay_payment_id, signature: paid.razorpay_signature });
  } catch (e) {
    // Razorpay also tells the server directly; give that a moment before reporting a problem.
    await new Promise((r) => setTimeout(r, 2500));
    const after = await runDetail(eventId);
    if (after?.signed_up) return after;
    throw e;
  }
  return runDetail(eventId);
}

export async function createAccount({ phone, password, name }) {
  await memberAuth({ action: 'signup', phone, password, name });
  return logIn({ phone, password });
}

export async function logIn({ phone, password }) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: `${phone}@${EMAIL_DOMAIN}`,
    password,
  });
  if (error) {
    if (error.status === 400 || /invalid/i.test(error.message)) throw new ApiError('invalid_credentials');
    if (!error.status || /fetch|network/i.test(error.message)) throw new ApiError('network');
    throw new ApiError('server_error');
  }
  return data.session;
}

export async function logOut() {
  await supabase.auth.signOut();
}

async function rpc(fn, args) {
  let res;
  try {
    res = await supabase.rpc(fn, args);
  } catch {
    throw new ApiError('network');
  }
  const { data, error } = res;
  if (error) {
    const msg = String(error.message || '');
    if (/^[a-z_]+$/.test(msg) && MESSAGES[msg]) throw new ApiError(msg);
    throw new ApiError(/fetch|network/i.test(msg) ? 'network' : 'server_error');
  }
  return data;
}

export const getProfile = () => rpc('my_profile');

// ---- Runs ----
export const upcomingRuns = () => rpc('upcoming_runs');
export const pastEvents = () => rpc('past_events');
export const leaderboard = () => rpc('public_leaderboard');
export const runDetail = (id) => rpc('run_detail', { p_id: id });
export const runBySlug = (slug) => rpc('run_by_slug', { p_slug: slug });
export const tribeStats = () => rpc('tribe_stats');
// The link to share for an event: the short one when it has a short name
export const runLink = (run) => run?.slug && run.published !== false ? `${window.location.origin}/${run.slug}` : `${window.location.origin}${window.location.pathname}#/run/${run.id}`;  // drafts keep the private long link
export const attendRun = (id, code) => rpc('attend_run', { p_id: id, p_code: code });
export const signUp = (id, answers, venue = false, discount = null, agree = false) => rpc('sign_up_for_run', { p_id: id, p_answers: answers, p_venue: venue, p_discount: discount || null, p_agree: !!agree });
// Participation terms: one text, accepted once per version (at sign-up or first check-in).
export const waiver = () => rpc('waiver');
export const acceptWaiver = (version) => rpc('accept_waiver', { p_version: version });
export const adminWaiver = () => rpc('admin_waiver');
export const adminSetWaiver = (text) => rpc('admin_set_waiver', { p_text: text });
export const cancelSignup = (id) => rpc('cancel_signup', { p_id: id });
export const claimPayment = (id) => rpc('claim_payment', { p_id: id });
// Sign up & donate: 'pledged' when they pick that button, 'claimed' when they tap I've donated, 'none' to step back
export const setDonation = (id, state) => rpc('set_donation', { p_id: id, p_state: state });
export const adminSetDonation = (id, memberId, state, amount = null) => rpc('admin_set_donation', { p_id: id, p_member: memberId, p_state: state, p_amount: amount ?? null });
// Event tools
export const saveToolResult = (id, toolKey, result) => rpc('save_tool_result', { p_id: id, p_tool: toolKey, p_result: result });
export const myToolResults = () => rpc('my_tool_results');
export const adminSetTool = (id, toolKey, settings = null) => rpc('admin_set_tool', { p_id: id, p_tool: toolKey, p_settings: settings ?? {} });
export const donor = (run) => run?.my_donation === 'claimed' || run?.my_donation === 'confirmed';
export const checkInRun = (id, code, km, agree = false, timeSec = null) => rpc('check_in_run', { p_id: id, p_code: code, p_km: km, p_agree: !!agree, p_time_sec: timeSec ?? null });
// Self-reported 5K best from outside Mvmnt Tribe runs (kept separate from the logged one). null clears it.
export const setPb5k = (sec, on = null) => rpc('set_pb_5k', { p_time_sec: sec, p_on: on });
export const setBio = (bio) => rpc('set_bio', { p_bio: bio });
export const setDob = (dob) => rpc('set_dob', { p_dob: dob || null });
// "27:45" / "1:02:10" <-> seconds. parseTime returns null for blank and NaN for junk.
export const fmtTime = (sec) => { const s = Math.round(Number(sec) || 0); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`; };
export const parseTime = (t) => { const v = String(t || '').trim(); if (!v) return null; const p = v.split(':').map((x) => x.trim());
  if (p.length < 2 || p.length > 3 || p.some((x) => !/^\d{1,2}$/.test(x))) return NaN;
  const n = p.map(Number); if (n.slice(1).some((x) => x > 59)) return NaN;
  return p.length === 3 ? n[0] * 3600 + n[1] * 60 + n[2] : n[0] * 60 + n[1]; };
export const pace = (sec, kmv) => { const k = Number(kmv); if (!sec || !k) return ''; const p = sec / k; return `${Math.floor(p / 60)}:${String(Math.round(p % 60)).padStart(2, '0')} /km`; };

// Google Forms pre-fill: in the form's "Get pre-filled link", type 9999999999 in the phone
// question and NAME in the name question. We swap in the runner's own details.
export function prefill(url, { name, phone } = {}) {
  if (!url) return url;
  let u = url;
  if (phone) u = u.replace(/9999999999/g, phone);
  if (name) u = u.replace(/=NAME(?=&|#|$)/g, `=${encodeURIComponent(name)}`);
  return u;
}

// A venue QR is a link back into this app: <site>/#/run/<id>/checkin?c=<code>
export function ticketLink(code) {
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#/ticket/${code}`;
}
export function checkinLink(id, code) {
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#/run/${id}/checkin?c=${code}`;
}

export function readScan(text) {
  const t = String(text || '').trim();
  const m = t.match(/#\/run\/([0-9a-f-]{36})\/checkin\?c=([0-9a-z]+)/i);
  if (m) return { kind: 'checkin', id: m[1], code: m[2] };
  const tk = t.match(/#\/ticket\/(MT-?[A-Z0-9]{6})\b/i) || t.match(/^(MT-?[A-Z0-9]{6})$/i);
  if (tk) return { kind: 'ticket', code: tk[1].toUpperCase() };
  if (/^https:\/\/(docs\.google\.com\/forms\/|forms\.gle\/)/i.test(t)) return { kind: 'form', url: t };
  return { kind: 'unknown' };
}

// ---- Admin ----
export const adminListRuns = () => rpc('admin_list_runs');
export const adminMembers = () => rpc('admin_members');
// Wipes a member's password so they can set a new one at next login. Runs, badges and bookings stay.
export const adminResetLogin = (phone) => rpc('admin_reset_login', { p_phone: phone });
export const adminSetPayment = (id, memberId, status) => rpc('admin_set_payment', { p_id: id, p_member: memberId, p_status: status });
export async function adminSaveRun(run) {
  const r = await rpc('admin_save_run', { p: run });
  // theme / cause / amenities / route points live in their own setter so the main save stays untouched
  const { theme = 'none', cause = '', amenities = [], route_points = [], donation_inr = '', slug = '' } = run;
  return rpc('admin_save_extras', { p_id: r.id, p: { theme, cause, amenities, route_points, donation_inr, slug } });
}
export const uploadRouteImage = (file) => uploadPoster(file, 1400, 'image/jpeg');
export const adminDeleteRun = (id) => rpc('admin_delete_run', { p_id: id });
export const adminNewQr = (id) => rpc('admin_new_qr', { p_id: id });
// Organiser override: put someone on the list by phone, sold out or not
export const adminAddSignup = (id, phone, name, paid = false) => rpc('admin_add_signup', { p_id: id, p_phone: phone, p_name: name || null, p_paid: paid });
export const adminAddAttendee = (id, phone, km, name, date, timeSec = null) => rpc('admin_add_attendee', { p_id: id, p_phone: phone, p_km: km, p_name: name || null, p_date: date || null, p_time_sec: timeSec ?? null });
export const adminRemoveAttendee = (id, memberId, date) => rpc('admin_remove_attendee', { p_id: id, p_member: memberId, p_date: date || null });
export const adminScanTicket = (code, eventId, km) => rpc('admin_scan_ticket', { p_code: code, p_event: eventId || null, p_km: km ?? null });
export const adminEndEvent = (id, end = true) => rpc('admin_end_event', { p_id: id, p_end: end });
export const adminClearTests = (id) => rpc('admin_clear_tests', { p_id: id });
export const adminTierDiscounts = () => rpc('admin_tier_discounts');
export const adminSetTierDiscount = (tier, pct) => rpc('admin_set_tier_discount', { p_tier: tier, p_pct: pct });
// What this member pays for the event (badge discount applied), in rupees.
export const priceFor = (run) => Number(run?.my_price ?? run?.price ?? 0);
export const discounted = (price, pct) => Math.max(0, Math.round(Number(price || 0) * (100 - Number(pct || 0)) / 100));
// On a draft (not yet live) event, "paying" confirms the test booking without touching Razorpay.
export const testPay = (id) => rpc('test_pay', { p_id: id });
export const adminListBadges = () => rpc('admin_list_badges');
export const adminSaveBadge = (b) => rpc('admin_save_badge', { p: b });
export const adminBadgeDetail = (id) => rpc('admin_badge_detail', { p_id: id });
export const adminFindMembers = (q, badgeId) => rpc('admin_find_members', { p_q: q, p_badge: badgeId || null });
export const adminGiveBadge = (badgeId, { memberId = null, phone = null, name = null, note = null, on = null } = {}) =>
  rpc('admin_give_badge', { p_badge: badgeId, p_member: memberId, p_phone: phone, p_name: name, p_note: note, p_on: on });
export const adminTakeBadge = (badgeId, memberId) => rpc('admin_take_badge', { p_badge: badgeId, p_member: memberId });

// Shrink big phone photos before upload (max 1600px, JPEG).
async function shrink(file, max = 1600, type = 'image/jpeg') {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((r) => canvas.toBlob(r, type, 0.85));
    return blob || file;
  } catch {
    return file;
  }
}

// Badges keep their transparent background, so they stay PNG.
export const uploadBadgeImage = (file) => uploadPoster(file, 600, 'image/png');

export async function uploadPoster(file, max = 1600, as = 'image/jpeg') {
  const blob = await shrink(file, max, as);
  const type = blob.type || 'image/jpeg';
  const ext = type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg';
  const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage
    .from('run-posters')
    .upload(path, blob, { contentType: type, cacheControl: '31536000', upsert: false });
  if (error) throw new ApiError('upload_failed');
  return supabase.storage.from('run-posters').getPublicUrl(path).data.publicUrl;
}

// ---- Profile photo ----
export async function uploadAvatar(file) {
  const { data } = await supabase.auth.getUser();
  const uid = data?.user?.id;
  if (!uid) throw new ApiError('not_logged_in');
  const blob = await shrink(file, 512);
  const path = `${uid}/${Date.now()}.jpg`;
  const { error } = await supabase.storage.from('avatars')
    .upload(path, blob, { contentType: blob.type || 'image/jpeg', cacheControl: '31536000', upsert: false });
  if (error) throw new ApiError('upload_failed');
  const url = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
  await rpc('set_my_avatar', { p_url: url });
  return url;
}

// ---- Files attached to a sign-up (private: only the member and organisers can open them) ----
const FILE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'];
export async function uploadSignupFile(eventId, file) {
  const { data } = await supabase.auth.getUser();
  const uid = data?.user?.id;
  if (!uid) throw new ApiError('not_logged_in');
  let type = file.type || '';
  if (!type && /\.(heic|heif)$/i.test(file.name)) type = 'image/heic';
  if (!FILE_TYPES.includes(type)) throw new ApiError('bad_file_type');
  let blob = file;
  // Big phone photos get resized; PDFs and HEIC go up as they are.
  if (['image/jpeg', 'image/png', 'image/webp'].includes(type) && file.size > 1.5e6) { blob = await shrink(file, 2200); type = blob.type || type; }
  if (blob.size > 10 * 1024 * 1024) throw new ApiError('file_too_big');
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif', 'application/pdf': 'pdf' }[type];
  const path = `${uid}/${eventId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from('signup-files').upload(path, blob, { contentType: type, upsert: false });
  if (error) throw new ApiError(/size|exceed/i.test(error.message || '') ? 'file_too_big' : 'upload_failed');
  return path;
}
export async function signedFileUrls(paths, seconds = 3600) {
  const list = [...new Set(paths.filter(Boolean))];
  if (!list.length) return {};
  const { data, error } = await supabase.storage.from('signup-files').createSignedUrls(list, seconds);
  if (error) throw new ApiError('server_error');
  return Object.fromEntries((data || []).filter((d) => d.signedUrl).map((d) => [d.path, d.signedUrl]));
}

// ---- Share a run ----
export async function shareRun(run) {
  const url = runLink(run);
  const when = [runDate(run.date, { weekday: 'short', day: 'numeric', month: 'short' }), runTime(run.time)].filter(Boolean).join(', ');
  const text = run.published === false
    ? `Preview of "${run.name}" on the Mvmnt Tribe app (not live yet — sign-ups here are tests):`
    : `${run.name}${when ? ` · ${when}` : ''}${run.venue ? ` · ${run.venue}` : ''}. Sign up on the Mvmnt Tribe app:`;
  if (navigator.share) {
    try { await navigator.share({ title: run.name, text, url }); return 'shared'; }
    catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  }
  try { await navigator.clipboard.writeText(`${text} ${url}`); return 'copied'; }
  catch { window.prompt('Copy this link', url); return 'copied'; }
}

// ---- Formatting ----
export const runDate = (iso, opts = { weekday: 'short', day: 'numeric', month: 'short' }) =>
  iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', opts) : '';

export function runTime(hhmm) {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':').map(Number);
  const ap = h >= 12 ? 'PM' : 'AM';
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${ap}`;
}
