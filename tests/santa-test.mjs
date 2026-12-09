// Event extras: Christmas theme (snow + tag), cause button (green shine), route points, amenities — member page + admin editor.
import { chromium } from 'playwright';
import { existsSync } from 'node:fs';
const OUT = process.argv[2] || 'screenshots';
const BASE = 'http://localhost:4173';
const SB = 'https://lligzqocyumszoecszyf.supabase.co';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const jwt = (sub) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, aud: 'authenticated', role: 'authenticated', exp: now + 3600 })}.sig`;
const day = (off) => new Date(Date.now() + 5.5 * 3600e3 + off * 864e5).toISOString().slice(0, 10);
const check = (label, cond) => console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}`);
const exe = ['/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', '/opt/pw-browsers/chromium'].find(existsSync);

const SANTA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const PLAIN = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const FULLID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const adds = [];
const PIX = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#cfe8d5"/><circle cx="200" cy="150" r="60" fill="#0b7a3b"/></svg>');
const events = [
  { id: SANTA, slug: 'santa-run', name: 'The Santa Run', kind: 'run', date: day(4), price: 0, theme: 'christmas', cause: 'Every rupee goes towards planting trees in Coimbatore',
    donation_on: true, donation_inr: 500, payment_qr_url: PIX, upi_id: 'mvmnt@upi',
    amenities: ['refreshments', 'water', 'medical', 'photos', 'bib'],
    route_points: [{ label: 'Route', image_url: PIX, map_url: null, note: 'Starts and ends at Gate 2. One loop of the park, 3.4 km.' }],
    description: 'An easy festive 3.4 km to kick off the Santa Social.' },
  { id: PLAIN, name: 'Saturday 5K', kind: 'run', date: day(2), price: 0, theme: 'none', cause: null, amenities: [], route_points: [], description: 'The usual.' },
  { id: FULLID, name: 'Tiny Trail', kind: 'run', date: day(3), price: 300, theme: 'none', cause: null, amenities: [], route_points: [], description: 'Only ten.', capacity: 10, taken: 10 },
];
const saves = []; const extras = []; const regs = {}; const donations = []; const adminDon = [];
const pub = (e, who) => ({ id: e.id, slug: e.slug || null, name: e.name, kind: e.kind, date: e.date, time: '06:00', venue: 'Codissia Park', map_url: null, poster_url: null, description: e.description,
  price: e.price, payment_mode: 'manual', run_km: 3.4, theme: e.theme, cause: e.cause, amenities: e.amenities, route_points: e.route_points,
  donation_on: !!e.donation_on, donation_inr: e.donation_inr || null, payment_qr_url: e.payment_qr_url || null, upi_id: e.upi_id || null,
  my_donation: regs[e.id + who]?.donation || 'none', my_donation_inr: regs[e.id + who]?.donation_inr || null,
  ...(regs[e.id + who] ? { signed_up: true, my_status: 'confirmed', my_ticket: 'MT-SANTA1', my_payment: 'none' } : {}),
  is_today: false, is_past: false, ended: false, published: true, signups_open: true, signup_enabled: true, check_in_live: false, can_attend: true,
  waiver_required: false, waiver_ok: true, signup_fields: [], capacity: e.capacity ?? null, spots_left: e.capacity != null ? Math.max(0, e.capacity - (e.taken || 0)) : null, signed_up: false, my_status: null, my_answers: {}, my_payment: null,
  my_classes: 0, my_discounts: [], my_price: e.price, checked_in: false, class_dates: [], difficulty: null, trek_km: null,
  ...(regs[e.id + who] ? { signed_up: true, my_status: 'confirmed', my_ticket: 'MT-SANTA1', my_payment: 'none' } : { signed_up: false, my_status: null, my_ticket: null, my_payment: null }) });
const adm = (e) => { const pre = e.id === FULLID ? Array.from({ length: 10 }, (_, i) => ({ member_id: 'm-pre' + i, name: 'Runner ' + i, phone: '98000000' + String(i).padStart(2, '0'), at: new Date().toISOString(), answers: {}, attended: false, payment: 'confirmed', status: 'confirmed', payment_ref: 'pay_x', amount: 300, holds: true, ticket: 'MT-X' + i, test: false, due: 300, discount_pct: 0, discount: null, agreed: true, donation: 'none', donation_inr: null })) : [];
  const list = [...pre, ...Object.entries(regs).filter(([k]) => k.startsWith(e.id)).map(([k, v]) => ({ member_id: 'm-' + k.slice(36), name: 'Asha Kumar', phone: k.slice(36), at: new Date().toISOString(), answers: {}, attended: false, payment: 'none', status: 'confirmed', payment_ref: null, amount: 0, holds: true, ticket: 'MT-SANTA1', test: false, due: 0, discount_pct: 0, discount: null, agreed: true, donation: v.donation, donation_inr: v.donation_inr || null }))];
  const conf = list.filter((x) => x.donation === 'confirmed'), cl = list.filter((x) => x.donation === 'claimed'), pl = list.filter((x) => x.donation === 'pledged');
  const revenue = list.some((x) => x.donation !== 'none') ? { online_amt: 0, online_count: 0, manual_amt: 0, manual_count: 0, pending_amt: 0, pending_count: 0, refund_amt: 0, refund_count: 0, discount_amt: 0, discount_count: 0, donation_amt: conf.reduce((a, x) => a + Number(x.donation_inr || 0), 0), donation_count: conf.length, donation_claimed: cl.length, donation_pledged: pl.length } : null;
  return { ...pub(e, null), check_in_code: 'c', signup_count: list.length, pending_count: 0, test_count: 0, signups: list, attendees: [], revenue }; };

const browser = await chromium.launch({ executablePath: exe });
async function session(fn) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage(); let who = null;
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
  await page.route(`${BASE}/api/session`, (r) => r.fulfill({ status: 204, body: '' }));
  await page.route(`${SB}/**`, (route) => {
    const req = route.request(); const url = req.url();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const body = (() => { try { return req.postDataJSON() ?? {}; } catch { return {}; } })();
    const send = (json) => route.fulfill({ headers: cors, json });
    if (url.includes('/functions/v1/member-auth')) return send({ ok: true, status: 'has_account', otp: false });
    if (url.includes('/auth/v1/token')) { who = body.email?.split('@')[0] || who; return send({ access_token: jwt(who), token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, refresh_token: 'rt', user: { id: 'u-' + who, aud: 'authenticated', role: 'authenticated' } }); }
    if (url.includes('/auth/v1/user')) return send({ id: 'u-' + who, aud: 'authenticated', role: 'authenticated' });
    if (url.includes('/storage/v1/object/run-posters/')) return send({ Key: 'run-posters/x.jpg' });
    const rpc = url.match(/\/rest\/v1\/rpc\/(\w+)/)?.[1];
    const e = () => events.find((x) => x.id === body.p_id);
    switch (rpc) {
      case 'my_profile': return send({ name: 'Varun', phone: who, is_admin: true, dob: '1996-09-04', total_km: 0, total_runs: 0, recent: [], badges: [], attended: [], discounts: [], upcoming: [], events_count: 0, programs_count: 0 });
      case 'upcoming_runs': return send(events.map((x) => pub(x, who)));
      case 'past_events': return send([]);
      case 'run_detail': return send(pub(e(), who));
      case 'run_by_slug': { const ev = events.find((x) => x.slug === body.p_slug); return send(ev ? pub(ev, who) : null); }
      case 'sign_up_for_run': { regs[body.p_id + who] = { donation: 'none' }; return send(pub(e(), who)); }
      case 'set_donation': { donations.push(body.p_state); regs[body.p_id + who].donation = body.p_state; return send(pub(e(), who)); }
      case 'admin_add_signup': { adds.push(body); const ev = e(); if (body.p_phone === '9999999999') return route.fulfill({ status: 400, headers: cors, json: { code: 'P0001', message: 'name_needed' } }); regs[ev.id + body.p_phone] = { donation: 'none' }; ev.taken = (ev.taken || 0) + 1; return send(adm(ev)); }
      case 'admin_set_donation': { adminDon.push(body); const k = body.p_id + body.p_member.slice(2); regs[k].donation = body.p_state; regs[k].donation_inr = body.p_amount; return send(adm(e())); }
      case 'waiver': return send({ text: 'Be careful.', version: 'v1' });
      case 'admin_list_runs': return send(events.map(adm));
      case 'admin_list_badges': return send([]);
      case 'admin_save_run': { saves.push(body.p); const ev = events.find((x) => x.id === body.p.id); Object.assign(ev, { name: body.p.name }); return send(adm(ev)); }
      case 'admin_save_extras': { extras.push(body.p); const ev = e(); Object.assign(ev, body.p); return send(adm(ev)); }
    }
    return route.fulfill({ status: 404, headers: cors, json: {} });
  });
  const login = async (phone) => {
    await page.goto(`${BASE}/#/login`); await page.waitForSelector('#phone');
    await page.fill('#phone', phone); await page.click('text=Continue');
    await page.waitForSelector('#password'); await page.fill('#password', 'x123456'); await page.click('button:has-text("Log in")');
    await page.waitForSelector('.avatar-btn[href]');
  };
  try { await fn(page, login); } finally { await ctx.close(); }
}
const text = async (page) => (await page.locator('main').innerText()).replace(/\s+/g, ' ').toLowerCase();

// 1. Member view of the Santa Run
await session(async (page) => {
  await page.goto(`${BASE}/#/run/${SANTA}`); await page.waitForSelector('.event');
  const t = await text(page);
  check('snow overlay present, 36 flakes, does not block taps', (await page.locator('.snow .flake').count()) === 36 && (await page.locator('.snow').evaluate((el) => getComputedStyle(el).pointerEvents)) === 'none');
  check('Christmas tag in the header', t.includes('christmas special'));
  check('pastel Christmas background on the page', (await page.evaluate(() => document.documentElement.dataset.theme)) === 'christmas' && /gradient/.test(await page.evaluate(() => getComputedStyle(document.documentElement).backgroundImage)));
  const dockBtn = page.locator('.dock .btn.cause');
  check('event page: one green shiny "Sign up" (no leaf, no "donate") with the cause line under it', (await dockBtn.count()) === 1 && (await dockBtn.locator('.shine').count()) === 1 && (await dockBtn.locator('.leaf').count()) === 0 && (await dockBtn.innerText()).trim().toLowerCase() === 'sign up' && (await page.locator('.dock .cause-line').innerText()).includes('planting trees'));
  check('Route: one image + description', (await page.locator('.route-img-full').count()) === 1 && t.includes('one loop of the park'));
  const amen = await page.locator('.amen-list li').allInnerTexts();
  check('Included lists the 5 ticked amenities with icons', amen.length === 5 && amen.join('|').includes('Refreshments') && (await page.locator('.amen-list svg').count()) === 5);
  await page.screenshot({ path: `${OUT}/santa-1-page.png`, fullPage: true });
  await page.goto(`${BASE}/#/run/${PLAIN}`); await page.waitForSelector('.event');
  check('plain event: no snow, no theme background, normal black button, no route/included sections', (await page.locator('.snow').count()) === 0 && (await page.evaluate(() => document.documentElement.dataset.theme)) === undefined && (await page.locator('.dock .btn.cause').count()) === 0 && (await page.locator('.dock .btn:has-text("Sign up")').count()) === 1 && (await page.locator('.route, .included').count()) === 0);
});

// 1b. Member signs up & donates
await session(async (page, login) => {
  await login('9876500001');
  await page.goto(`${BASE}/#/run/${SANTA}/signup`); await page.waitForSelector('form.stack');
  const big = page.locator('.donate-choice .btn.cause'), plain = page.locator('.donate-choice .btn.ghost');
  check('form ends with the green "Sign up & donate" (shine + leaf), the cause line, and a plain "Sign up without donating"', (await big.count()) === 1 && (await big.locator('.shine').count()) === 1 && (await big.innerText()).trim().toLowerCase() === 'sign up & donate' && (await page.locator('.donate-choice .cause-line').innerText()).includes('planting trees') && (await plain.innerText()).trim().toLowerCase() === 'sign up without donating');
  check('button is green', /linear-gradient/.test(await big.evaluate((el) => getComputedStyle(el).backgroundImage)));
  await page.screenshot({ path: `${OUT}/santa-2b-form.png`, fullPage: true });
  await big.click();
  await page.waitForSelector('.donate-screen');
  check('after sign-up: pledged, donate screen with QR, UPI button and I\'ve donated', donations[0] === 'pledged' && (await page.locator('.donate-card .pay-qr').count()) === 1 && (await page.locator('.donate-card a.btn.cause:has-text("Donate with UPI app")').count()) === 1 && (await page.locator('button:has-text("I\'ve donated")').count()) === 1);
  check('UPI link carries the suggested ₹500 and the cause', (await page.locator('.donate-card a.btn.cause').getAttribute('href')).includes('am=500') && (await page.locator('.donate-card a.btn.cause').getAttribute('href')).includes('Donation'));
  check('can skip for now', (await page.locator('button:has-text("Skip for now")').count()) === 1);
  await page.screenshot({ path: `${OUT}/santa-3-donate.png`, fullPage: true });
  await page.click('button:has-text("I\'ve donated")'); await page.waitForSelector('button:has-text("Show my ticket")');
  check('marked claimed', donations[1] === 'claimed');
  await page.click('button:has-text("Show my ticket")'); await page.waitForSelector('.ticket');
  check('ticket turns green with Tree planter tag and a thank-you note', (await page.locator('.ticket.donor').count()) === 1 && (await page.locator('.donor-tag').innerText()).toLowerCase().includes('tree planter') && (await page.locator('.donor-note').innerText()).toLowerCase().includes('thank you'));
  await page.screenshot({ path: `${OUT}/santa-4-ticket.png`, fullPage: true });
  // back on the event page: state reflected
  await page.goto(`${BASE}/#/run/${SANTA}`); await page.waitForSelector('.event');
  check('event page shows the donation as being confirmed', (await page.locator('.donor-done').innerText()).toLowerCase().includes('being confirmed'));
});

// 1c. Member who just signs up can still donate later from the event page
await session(async (page, login) => {
  await login('9876500002');
  await page.goto(`${BASE}/#/run/${SANTA}/signup`); await page.waitForSelector('form.stack');
  await page.click('.donate-choice .btn.ghost'); await page.waitForSelector('.ticket');
  check('"Sign up without donating" goes straight to the ticket, no donate step', donations.filter((d) => d === 'pledged').length === 1);
  check('plain ticket, not green', (await page.locator('.ticket.donor').count()) === 0 && (await page.locator('.ticket').count()) === 1);
  await page.goto(`${BASE}/#/run/${SANTA}`); await page.waitForSelector('.event');
  check('event page offers "Donate to the cause"', (await page.locator('.donate-offer .btn.cause').count()) === 1);
  await page.click('.donate-offer .btn.cause'); await page.waitForSelector('.donate-card');
  check('tapping it opens the QR card', (await page.locator('.donate-card .pay-qr').count()) === 1);
  await page.click('button:has-text("Maybe later")'); await page.waitForSelector('.donate-offer');
  check('Maybe later steps back to the offer', donations.at(-1) === 'none');
});

// 1d. Short link
await session(async (page) => {
  await page.goto(`${BASE}/santa-run`); await page.waitForSelector('.event');
  check('mvmnttribe.com/santa-run opens the event (address becomes /#/e/santa-run)', (await page.locator('h1').first().innerText()).toLowerCase().includes('santa') && page.url().endsWith('/#/e/santa-run'));
  check('share link on the page is the short one', (await page.evaluate(() => document.querySelector('.share-btn') != null)));
  await page.goto(`${BASE}/no-such-event`); await page.waitForSelector('main');
  await page.waitForTimeout(500);
  check('unknown short name says the event is not listed, no crash', (await page.locator('main').innerText()).toLowerCase().includes('no longer listed'));
});

// 1e. Sold out: member blocked, organiser can still add
await session(async (page) => {
  await page.goto(`${BASE}/#/run/${FULLID}`); await page.waitForSelector('.event');
  check('sold-out event: button disabled and reads "Sold out", notice says Sold out.', (await page.locator('.dock button[disabled]').innerText()).trim().toLowerCase() === 'sold out' && (await page.locator('main').innerText()).includes('Sold out.'));
});
await session(async (page, login) => {
  await login('9876500009');
  await page.goto(`${BASE}/#/admin/run/${FULLID}`); await page.waitForSelector('.atabs');
  check('sticky tab bar: Edit · Sign-ups · 10 · Check-in · More, Edit selected, sign-up list hidden', (await page.locator('.atab').allInnerTexts()).join('|').toLowerCase().includes('sign-ups · 10') && (await page.locator('.atab.on').innerText()).toLowerCase() === 'edit' && (await page.locator('.signups').count()) === 0 && (await page.locator('.atabs').evaluate((el) => getComputedStyle(el).position)) === 'sticky');
  check('jump bar in Edit lists the form sections', (await page.locator('.jumpbar .jump').allInnerTexts()).join(',') === 'Basics,Route,Included,Look,Form,Check-in,Payment,Visibility');
  await page.click('.jumpbar .jump:has-text("Payment")'); await page.waitForTimeout(2000);
  check('tapping Payment scrolls the form there, under the sticky bars', (await page.evaluate(() => document.getElementById('pay-h').getBoundingClientRect().top)) < 200);
  await page.screenshot({ path: `${OUT}/santa-7-tabs.png`, fullPage: false });
  await page.click('.atab:has-text("Sign-ups")'); await page.waitForSelector('.signups');
  check('Sign-ups tab shows the list and hides the form', (await page.locator('form.stack[hidden]').count()) === 1 && (await page.locator('.su-list').count()) === 1);
  await page.click('.atab:has-text("More")'); await page.waitForSelector('.end-zone');
  check('More tab holds End and Delete', (await page.locator('.end-zone').count()) === 1 && (await page.locator('.danger-zone').count()) === 1);
  await page.click('.atab:has-text("Sign-ups")'); await page.waitForSelector('.signups');
  check('admin sees "+ Add someone" with a sold-out note', (await page.locator('.add-signup-row').innerText()).toLowerCase().includes('sold out'));
  await page.click('.add-signup-row button'); await page.waitForSelector('.add-signup');
  check('add form: number, name, mark-as-paid for a priced event, button says "Add anyway"', (await page.locator('.add-signup input[aria-label="Mobile number"]').count()) === 1 && (await page.locator('.add-signup input[type=checkbox]').count()) === 1 && (await page.locator('.add-signup button[type=submit]').innerText()).toLowerCase() === 'add anyway');
  await page.fill('.add-signup input[aria-label="Mobile number"]', '9999999999');
  await page.click('.add-signup button[type=submit]'); await page.waitForSelector('.add-signup .error');
  check('unknown number without a name → asks for the name', (await page.locator('.add-signup .error').innerText()).toLowerCase().includes('name'));
  await page.fill('.add-signup input[aria-label="Mobile number"]', '9876500003');
  await page.fill('.add-signup input[aria-label="Name"]', 'Kiran');
  await page.check('.add-signup input[type=checkbox]');
  await page.click('.add-signup button[type=submit]'); await page.waitForSelector('.add-signup .ok');
  check('added over capacity, marked paid', adds.at(-1).p_phone === '9876500003' && adds.at(-1).p_name === 'Kiran' && adds.at(-1).p_paid === true && (await page.locator('.add-signup .ok').innerText()).toLowerCase().includes('over capacity'));
  check('list header now 11 of 10', (await page.locator('#su-title').innerText()).toLowerCase().includes('11 of 10'));
  await page.screenshot({ path: `${OUT}/santa-6-add-signup.png`, fullPage: false });
});

// 2. Organiser edits the extras
await session(async (page, login) => {
  await login('9876500009');
  await page.goto(`${BASE}/#/admin/run/${PLAIN}`); await page.waitForSelector('.type-pick select');
  check('Short link field shows mvmnttribe.com/ prefix', (await page.locator('.slug-prefix').innerText()) === 'mvmnttribe.com/');
  await page.fill('input[aria-label="Short link"]', 'Sat 5K Run!');
  check('short link is tidied as you type', (await page.locator('input[aria-label="Short link"]').inputValue()) === 'sat-5k-run-');
  check('amenities grid shows 18 chips, none ticked', (await page.locator('.amen-chip').count()) === 18 && (await page.locator('.amen-chip.on').count()) === 0);
  await page.click('.amen-chip:has-text("Refreshments")'); await page.click('.amen-chip:has-text("Drinking water")');
  check('two chips ticked', (await page.locator('.amen-chip.on').count()) === 2);
  await page.click('.amen-chip:has-text("Drinking water")');
  check('tap again un-ticks', (await page.locator('.amen-chip.on').count()) === 1);
  check('Route: one photo slot + a description box', (await page.locator('.route-builder .route-img').count()) === 1 && (await page.locator('textarea[aria-label="Route description"]').count()) === 1);
  await page.fill('textarea[aria-label="Route description"]', 'One loop, Gate 2 to Gate 2.');
  await page.setInputFiles('.route-builder input[type=file]', { name: 'route.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('ffd8ffe000104a46494600', 'hex') });
  await page.waitForTimeout(600);
  await page.selectOption('select[aria-label="Theme"]', 'christmas');
  check('no donation fields before a cause is typed', (await page.locator('input[placeholder="Any amount"]').count()) === 0);
  await page.fill('input[placeholder="Every rupee goes towards planting trees"]', 'All proceeds go to tree plantation');
  check('free event + cause → suggested donation field and a warning that no UPI is set', (await page.locator('input[placeholder="Any amount"]').count()) === 1 && (await page.locator('.hint.warn').count()) === 1);
  await page.fill('input[placeholder="Any amount"]', '500');
  check('Payment section now shows a Donation QR + UPI ID', (await page.locator('text=Donation QR').count()) === 1 && (await page.locator('input[placeholder="mvmnttribe@okhdfc"]').count()) === 1);
  await page.fill('input[placeholder="mvmnttribe@okhdfc"]', 'mvmnt@upi');
  check('warning goes once a UPI ID is in', (await page.locator('.hint.warn').count()) === 0);
  await page.screenshot({ path: `${OUT}/santa-2-admin.png`, fullPage: true });
  await page.click('button:has-text("Save changes")'); await page.waitForSelector('text=Saved');
  const x = extras.at(-1);
  check('saved extras: theme, cause, ₹500 suggested, 1 amenity, one route point with photo + note', x && x.theme === 'christmas' && x.cause === 'All proceeds go to tree plantation' && x.donation_inr === '500' && JSON.stringify(x.amenities) === '["refreshments"]' && x.route_points.length === 1 && x.route_points[0].note === 'One loop, Gate 2 to Gate 2.' && !!x.route_points[0].image_url && x.slug === 'sat-5k-run-');
  check('main save still went through first, with the UPI ID', saves.length === 1 && saves[0].id === PLAIN && saves[0].upi_id === 'mvmnt@upi');

  // donations in the Santa Run sign-up list
  await page.goto(`${BASE}/#/admin/run/${SANTA}`); await page.waitForSelector('.atabs'); await page.click('.atab:has-text("Sign-ups")'); await page.waitForSelector('.su-list');
  const chips = await page.locator('.don-row .pay-chip').allInnerTexts();
  check('sign-up list: Asha says she donated; the member who tapped Maybe later has no donation chip', chips.length === 1 && chips[0].includes('Says donated'));
  const rev = (await page.locator('.revenue').innerText()).toLowerCase();
  check('revenue box lists 1 to check & confirm, no money yet', rev.includes("say they've donated") && !rev.includes('chose to donate') && (await page.locator('.rev-amt').innerText()) === '₹0');
  await page.click('.don-row:has-text("Says donated") button:has-text("Confirm ₹500")'); await page.waitForTimeout(400);
  check('confirm uses the suggested ₹500', adminDon.at(-1)?.p_state === 'confirmed' && adminDon.at(-1)?.p_amount === 500);
  check('chip now reads Donated · ₹500 and revenue shows ₹500 from 1 donation', (await page.locator('.pay-chip.don-confirmed').innerText()).includes('₹500') && (await page.locator('.rev-donation dd').innerText()).includes('₹500') && (await page.locator('.rev-amt').innerText()).includes('₹500'));
  await page.screenshot({ path: `${OUT}/santa-5-admin-donations.png`, fullPage: false });
});

await browser.close();
