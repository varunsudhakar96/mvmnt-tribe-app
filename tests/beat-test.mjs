// Event tools + Run to the Beat: gating, admin tab, the timer driven through all 30 minutes with a fake clock,
// set-time start, reload mid-run, reset dialog, result saving.
import { chromium } from 'playwright';
import { existsSync } from 'node:fs';
const OUT = process.argv[2] || 'screenshots';
const BASE = 'http://localhost:4173';
const SB = 'https://lligzqocyumszoecszyf.supabase.co';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const now0 = Math.floor(Date.now() / 1000);
const jwt = (sub) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub, aud: 'authenticated', role: 'authenticated', exp: now0 + 36000 })}.sig`;
const day = (off) => new Date(Date.now() + 5.5 * 3600e3 + off * 864e5).toISOString().slice(0, 10);
const check = (label, cond) => console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}`);
const exe = ['/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', '/opt/pw-browsers/chromium'].find(existsSync);

const EV = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const state = { tool: 'beat_run', settings: {}, today: true, signed: { 9876500001: true, 9876500002: false }, results: {}, toolSets: [] };
const pub = (who) => ({ id: EV, slug: 'beat-run', name: 'Run to the Beat · Saturday', kind: 'run', date: state.today ? day(0) : day(3), time: '06:00', venue: 'Race Course', map_url: null, poster_url: null,
  description: 'Match your steps to the beat.', price: 0, payment_mode: 'manual', run_km: 5, theme: 'none', cause: null, amenities: [], route_points: [], donation_on: false, my_donation: 'none',
  tool: state.tool, tool_settings: state.settings || {}, tool_open: state.tool !== 'none' && state.today && !!state.signed[who], my_tool_result: state.results[who] || null,
  is_today: state.today, is_past: false, ended: false, published: true, signups_open: true, signup_enabled: true, check_in_live: false, can_attend: true, waiver_required: false, waiver_ok: true,
  signup_fields: [], capacity: null, spots_left: null, signed_up: !!state.signed[who], my_status: state.signed[who] ? 'confirmed' : null, my_answers: {}, my_payment: null, my_ticket: state.signed[who] ? 'MT-1' : null,
  my_classes: 0, my_discounts: [], my_price: 0, checked_in: false, class_dates: [], difficulty: null, trek_km: null });
const adm = () => ({ ...pub(null), check_in_code: 'c', signup_count: 1, pending_count: 0, test_count: 0, revenue: null, signups: [], attendees: [],
  tool_results: Object.entries(state.results).map(([who, r]) => ({ member_id: 'm' + who, name: who === '9876500001' ? 'Asha Kumar' : 'Member', phone: who, tool: 'beat_run', result: r, at: new Date().toISOString() })) });

const browser = await chromium.launch({ executablePath: exe, args: ['--autoplay-policy=no-user-gesture-required'] });
async function session(fn, { who: preset = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage(); let who = preset;
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
  await page.route(`${BASE}/api/session`, (r) => r.fulfill({ status: 204, body: '' }));
  await page.route(`${SB}/**`, (route) => {
    const req = route.request(); const url = req.url();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const body = (() => { try { return req.postDataJSON() ?? {}; } catch { return {}; } })();
    const send = (json) => route.fulfill({ headers: cors, json });
    if (url.includes('/functions/v1/member-auth')) return send({ ok: true, status: 'has_account', otp: false });
    if (url.includes('/auth/v1/token')) { who = body.email?.split('@')[0] || who; return send({ access_token: jwt(who), token_type: 'bearer', expires_in: 36000, expires_at: now0 + 36000, refresh_token: 'rt', user: { id: 'u-' + who, aud: 'authenticated', role: 'authenticated' } }); }
    if (url.includes('/auth/v1/user')) return send({ id: 'u-' + who, aud: 'authenticated', role: 'authenticated' });
    const rpc = url.match(/\/rest\/v1\/rpc\/(\w+)/)?.[1];
    switch (rpc) {
      case 'my_profile': return send({ name: who === '9876500009' ? 'Varun' : 'Asha', phone: who, is_admin: who === '9876500009', dob: '1996-09-04', total_km: 62, total_runs: 12, badge: 'STRIDER', next_badge: 'RANGER', recent: [], badges: [{ name: 'Mudgar Workshop', image_url: null, on: day(-10), from: 'Mudgar Workshop', discount_pct: 10 }, { name: 'Animal Flow 101', image_url: null, on: day(-30), from: null, discount_pct: 0 }], attended: [], discounts: [], upcoming: [], events_count: 0, programs_count: 0 });
      case 'upcoming_runs': return send([pub(who)]);
      case 'past_events': return send([]);
      case 'run_detail': return send(pub(who));
      case 'admin_list_runs': return send([adm()]);
      case 'admin_list_badges': return send([]);
      case 'admin_set_tool': state.toolSets.push(body.p_tool); state.tool = body.p_tool; if (body.p_settings && Object.keys(body.p_settings).length) state.settings = body.p_settings; return send(adm());
      case 'save_tool_result': state.results[who] = body.p_result; return send(pub(who));
      case 'my_tool_results': return send(Object.entries(state.results).filter(([w]) => w === who).map(([, r]) => ({ event_id: EV, event: 'Run to the Beat · Saturday', date: day(0), tool: 'beat_run', result: r, at: new Date().toISOString() })));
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
// Big time jumps: fast-forward (timers fire once), then let the 100 ms clock tick a few times.
const jump = async (page, ms) => { await page.clock.fastForward(ms); await page.clock.runFor(350); };
const openTool = async (page) => { await page.clock.install({ time: new Date() }); await page.goto(`${BASE}/#/run/${EV}/tool`); for (let i = 0; i < 100; i++) { await page.clock.runFor(100); if (await page.locator('.beat').count()) break; } await page.waitForSelector('.beat'); };
const text = async (page) => (await page.locator('main').innerText()).replace(/\s+/g, ' ').toLowerCase();

// 1. Organiser switches the tool on from the Tools tab
await session(async (page, login) => {
  state.tool = 'none';
  await login('9876500009');
  await page.goto(`${BASE}/#/admin/run/${EV}`); await page.waitForSelector('.atabs');
  check('Tools tab present in the sticky bar', (await page.locator('.atab:has-text("Tools")').count()) === 1);
  await page.click('.atab:has-text("Tools")'); await page.waitForSelector('.tools-admin');
  check('dropdown defaults to None with Run to the Beat as an option', (await page.locator('select[aria-label="Tool for this event"]').inputValue()) === 'none' && (await page.locator('select[aria-label="Tool for this event"] option').allInnerTexts()).join(',') === 'None,Run to the Beat');
  await page.selectOption('select[aria-label="Tool for this event"]', 'beat_run'); await page.waitForSelector('.tools-admin .ok');
  check('saved: admin_set_tool(beat_run), tab badge shows · 1, preview + empty results', state.toolSets.at(-1) === 'beat_run' && (await page.locator('.atab:has-text("Tools · 1")').count()) === 1 && (await text(page)).includes('nothing saved yet'));
  check('tempo range inputs appear with defaults 150 / 168 and a generated plan preview', (await page.locator('input[aria-label="Slowest block (spm)"]').inputValue()) === '150' && (await page.locator('input[aria-label="Quickest block (spm)"]').inputValue()) === '168' && (await page.locator('.plan-preview li').count()) === 11 && (await page.locator('.plan-preview li').nth(5).innerText()).includes('168 spm'));
  await page.fill('input[aria-label="Slowest block (spm)"]', '140'); await page.fill('input[aria-label="Quickest block (spm)"]', '156'); await page.locator('input[aria-label="Quickest block (spm)"]').blur();
  check('preview updates: quickest block now 156', (await page.locator('.plan-preview li').nth(5).innerText()).includes('156 spm'));
  await page.click('.tool-settings .btn:has-text("Save settings")'); await page.waitForSelector('.tools-admin .ok:has-text("Settings saved")');
  check('settings saved to the event', state.settings.min_spm === 140 && state.settings.max_spm === 156);
  state.settings = {};
  await page.screenshot({ path: `${OUT}/beat-1-admin.png`, fullPage: true });
});

// 2. Gating on the event page and the tool route
await session(async (page, login) => {
  state.tool = 'beat_run'; state.today = false;
  await login('9876500002');   // not signed up
  await page.goto(`${BASE}/#/run/${EV}`); await page.waitForSelector('.event');
  check('not signed up: no tool card on the event page', (await page.locator('.tools-card').count()) === 0);
  await page.goto(`${BASE}/#/run/${EV}/tool`); await page.waitForSelector('.tools-gate');
  check('tool route blocked for non-signed-up member', (await text(page)).includes('people who have signed up'));
});
await session(async (page, login) => {
  state.today = false;
  await login('9876500001');   // signed up, but not the day yet
  await page.goto(`${BASE}/#/run/${EV}`); await page.waitForSelector('.tools-card');
  check('signed up before the day: card says when it opens, no button', (await page.locator('.tools-card .btn').count()) === 0 && (await page.locator('.tools-card').innerText()).toLowerCase().includes('opens here on'));
  await page.goto(`${BASE}/#/run/${EV}/tool`); await page.waitForSelector('.tools-gate');
  check('tool route says it opens on the morning of the run', (await text(page)).includes('opens on the morning'));
});
await session(async (page) => {
  state.today = true;
  await page.goto(`${BASE}/#/run/${EV}/tool`); await page.waitForSelector('.tools-gate');
  check('logged out: asked to log in, with a next= back to the tool', (await page.locator('.tools-gate a.btn').getAttribute('href')).includes(`next=run/${EV}/tool`));
});

// 3. The run itself, with a fake clock
await session(async (page, login) => {
  state.today = true; state.results = {};
  await login('9876500001');
  await page.goto(`${BASE}/#/run/${EV}`); await page.waitForSelector('.tools-card .btn');
  check('on the day: "Open Run to the Beat" button on the event page', (await page.locator('.tools-card .btn').innerText()).toLowerCase().includes('open run to the beat'));
  check('the button goes to the tool route', (await page.locator('.tools-card .btn').getAttribute('href')).endsWith(`run/${EV}/tool`));
  await openTool(page);
  const t0 = await text(page);
  check('intro: title, instructions, Hear the beat, Start now, set-time input, 11 blocks in the plan', t0.includes('match your steps to the beep') && (await page.locator('.beat-hear').count()) === 1 && (await page.locator('.beat-dock .btn:has-text("Start now")').count()) === 1 && (await page.locator('.beat-at input[type=time]').count()) === 1 && (await page.locator('.beat-plan li').count()) === 11);
  check('plan rows show start time, tempo and length (default range 150–168 → block 3 at 165)', (await page.locator('.beat-plan li').nth(2).innerText()).replace(/\s+/g, ' ').includes('8:00') && (await page.locator('.beat-plan li').nth(2).innerText()).includes('165 spm'));
  check('intro states the range', (await text(page)).includes('150 to 168 steps per minute'));
  check('intro: First up card points at Settle in · 154 spm · 5 min', (await page.locator('.beat-next .nn').innerText()) === 'Settle in · 154 spm · 5 min');
  check('header tag reads Beat run · 30 min', (await page.locator('.beat-tag').innerText()).toLowerCase() === 'beat run · 30 min');
  await page.screenshot({ path: `${OUT}/beat-2-intro.png`, fullPage: true });

  await page.click('.beat-dock .btn:has-text("Start now")');
  await page.clock.runFor(400);
  await page.waitForSelector('.beat-stage:not(.idle)');
  check('block 1: Settle in, 154 spm, teal, counter 1 of 11, stop button', (await page.locator('.beat-name').innerText()).toLowerCase() === 'settle in' && (await page.locator('.beat-digits').innerText()) === '154' && (await page.locator('.beat.band-low').count()) === 1 && (await page.locator('.beat-top').innerText()).toLowerCase().includes('block 1 of 11') && (await page.locator('.beat-dock .btn.danger').count()) === 1);
  check('settings card with the sound switch and the wake note', (await page.locator('.beat-switch[aria-checked="true"]').count()) === 1 && (await text(page)).includes('a locked phone goes silent'));
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), `mt.beat.${EV}`);
  check('start time saved for a reload', !!saved?.startAt && saved.soundOn === true);
  // pulse: the dot should turn on at least once within a second at 160 spm
  let seen = false; for (let i = 0; i < 20; i++) { await page.clock.runFor(50); if ((await page.locator('.beat-dot.on').count()) === 1) { seen = true; break; } }
  check('the dot pulses with the beat', seen);
  await page.clock.runFor(600); await page.waitForTimeout(400);
  const stageFg = await page.locator('.beat-stage').evaluate((el) => getComputedStyle(el).color), stageBg = await page.locator('.beat-stage').evaluate((el) => getComputedStyle(el).backgroundColor);
  check('running stage is white type on deep teal', stageFg === 'rgb(255, 255, 255)' && stageBg === 'rgb(14, 90, 106)');
  await page.screenshot({ path: `${OUT}/beat-3-running.png`, fullPage: false });

  // jump to 15 s before the first change, then across it
  await jump(page, 284 * 1000);
  check('15 s warning point: still block 1 with 0:15 left', (await page.locator('.beat-name').innerText()).toLowerCase() === 'settle in' && /0:1[45]/.test(await page.locator('.beat-left').innerText()));
  await jump(page, 15 * 1000 + 50);
  check('exactly 5:00 → block 2 Lift at 159, green', (await page.locator('.beat-name').innerText()).toLowerCase() === 'lift' && (await page.locator('.beat-digits').innerText()) === '159' && (await page.locator('.beat.band-mid').count()) === 1 && (await page.locator('.beat-top').innerText()).toLowerCase().includes('block 2 of 11'));
  check('next card shows Quick feet · 165 spm · 2 min', (await page.locator('.beat-next .nn').innerText()) === 'Quick feet · 165 spm · 2 min');
  await jump(page, 180 * 1000);
  check('8:00 → Quick feet at 165, yellow', (await page.locator('.beat-name').innerText()).toLowerCase() === 'quick feet' && (await page.locator('.beat.band-high').count()) === 1);
  check('plan highlights block 3 and fades the first two', (await page.locator('.beat-plan li.now').count()) === 1 && (await page.locator('.beat-plan li.past').count()) === 2);
  await page.clock.runFor(600); await page.waitForTimeout(400);
  check('high block is near-black type on yellow', (await page.locator('.beat-stage').evaluate((el) => getComputedStyle(el).color)) === 'rgb(20, 16, 0)');
  await page.screenshot({ path: `${OUT}/beat-4-high.png`, fullPage: false });

  // reload mid-run: lands on the right block without replaying
  await page.reload(); for (let i = 0; i < 100; i++) { await page.clock.runFor(100); if (await page.locator('.beat-stage:not(.idle)').count()) break; } await page.clock.runFor(300);
  check('reload mid-run rejoins block 3 at the right time', (await page.locator('.beat-name').innerText()).toLowerCase() === 'quick feet' && /1:5\d/.test(await page.locator('.beat-left').innerText()));

  // stop dialog
  await page.click('.beat-dock .btn.danger'); await page.waitForSelector('.beat-dialog');
  check('stop asks first, same wording as the Fartlek page', (await page.locator('.beat-dialog').innerText()).toLowerCase().includes('stop this run?') && (await page.locator('.beat-dialog').innerText()).includes('enter the same start time again'));
  await page.click('.beat-dialog .btn:has-text("Keep going")');
  check('Keep going closes it and the run continues', (await page.locator('.beat-dialog').count()) === 0 && (await page.locator('.beat-name').innerText()).toLowerCase() === 'quick feet');

  // to the end
  await jump(page, (1800 - 480) * 1000 + 3000);
  await page.clock.runFor(1500);
  check('30:00 → Finished, walk it off, Reset button', (await text(page)).includes('walk it off and get some water') && (await page.locator('.beat-dock .btn:has-text("Reset")').count()) === 1);
  check('result saved: finished, 1800 s, 11 blocks', state.results['9876500001']?.finished === true && state.results['9876500001']?.total_sec === 1800 && state.results['9876500001']?.blocks === 11);
  await page.screenshot({ path: `${OUT}/beat-5-done.png`, fullPage: false });

  // back on the event page: result shows; profile lists it
  await page.goto(`${BASE}/#/run/${EV}`); await page.waitForSelector('.tools-card');
  check('event page shows "Finished · 30 min" and Open again', (await page.locator('.tools-result').innerText()).includes('Finished · 30 min') && (await page.locator('.tools-card .btn').innerText()).toLowerCase() === 'open again');
  await page.goto(`${BASE}/#/me`); await page.waitForSelector('.tool-stats');
  check('profile Runs tab lists the guided run as a stat', (await page.locator('.tool-stats').innerText()).includes('Finished · 30 min'));
});

// 4. Set-time start: countdown, then the first block at exactly that time; stopping early saves a partial result
await session(async (page, login) => {
  state.results = {};
  await login('9876500001');
  await openTool(page);
  const target = new Date(Date.now() + 2 * 60 * 1000 + 5000);
  const hhmm = `${String(target.getHours()).padStart(2, '0')}:${String(target.getMinutes()).padStart(2, '0')}`;
  await page.fill('.beat-at input[type=time]', hhmm); await page.click('.beat-at .btn');
  await page.clock.runFor(300);
  check('countdown: pill says Starts HH:MM, big digits count down, Cancel start button', (await page.locator('.beat-pill').innerText()).toLowerCase().startsWith('starts') && /^\d:\d\d$/.test(await page.locator('.beat-digits').innerText()) && (await page.locator('.beat-dock .btn:has-text("Cancel start")').count()) === 1);
  const secsToGo = Math.round((target.setSeconds(0, 0) - Date.now()) / 1000);
  await jump(page, (secsToGo - 1) * 1000 - 400);
  check('one second before: still counting', (await page.locator('.beat-stage.idle').count()) === 1);
  await jump(page, 1500);
  check('at the set time the run begins on block 1', (await page.locator('.beat-name').innerText()).toLowerCase() === 'settle in' && (await page.locator('.beat-top').innerText()).toLowerCase().includes('block 1 of 11'));
  await jump(page, 400 * 1000);
  await page.click('.beat-dock .btn.danger'); await page.waitForSelector('.beat-dialog'); await page.click('.beat-dialog .btn:has-text("Stop the run")');
  await page.waitForSelector('.beat-stage.idle');
  const r = state.results['9876500001'];
  check('stopping after 6:40 saves a partial result: not finished, ~400 s, 1 block done', r && r.finished === false && Math.abs(r.elapsed_sec - 400) < 3 && r.blocks_done === 1);
  check('back to the intro, saved start cleared', (await page.locator('.beat-dock .btn:has-text("Start now")').count()) === 1 && (await page.evaluate((k) => JSON.parse(localStorage.getItem(k))?.startAt, `mt.beat.${EV}`)) == null);
});

// 4b. Admin › Tools: review page and test mode (nothing saved)
await session(async (page, login) => {
  const before = JSON.stringify(state.results);
  await login('9876500009');
  await page.goto(`${BASE}/#/admin/tools`); await page.waitForSelector('.tool-list');
  check('Admin › Tools lists Run to the Beat with its tag, blurb and which events use it', (await page.locator('.tool-item').count()) === 1 && (await page.locator('.tool-item').innerText()).includes('Run to the Beat') && (await page.locator('.tool-item').innerText()).includes('On for:') && (await page.locator('.tool-item').innerText()).includes('Run to the Beat · Saturday'));
  check('Tools tab is in the admin nav', (await page.locator('nav.tabs a.on').innerText()).toLowerCase() === 'tools');
  await page.click('.tool-item .btn:has-text("Try it")'); await page.waitForSelector('.beat');
  check('test mode opens the real tool with a banner', (await page.locator('.test-banner').innerText()).includes('Test mode') && (await page.locator('.beat-dock .btn:has-text("Start now")').count()) === 1);
  await page.click('.test-banner button:has-text("Settings")'); await page.waitForSelector('.test-settings');
  await page.fill('.test-settings input[aria-label="Quickest block (spm)"]', '180'); await page.locator('.test-settings input[aria-label="Quickest block (spm)"]').blur();
  check('test-mode settings change the plan on the page immediately', (await page.locator('.beat-plan li').nth(5).innerText()).includes('180 spm') && (await text(page)).includes('150 to 180 steps per minute'));
  await page.screenshot({ path: `${OUT}/beat-6-test-mode.png`, fullPage: false });
  await page.click('.beat-dock .btn:has-text("Start now")'); await page.waitForSelector('.beat-stage:not(.idle)');
  await page.click('.beat-dock .btn.danger'); await page.waitForSelector('.beat-dialog'); await page.click('.beat-dialog .btn:has-text("Stop the run")'); await page.waitForSelector('.beat-stage.idle');
  check('nothing saved from test mode', JSON.stringify(state.results) === before);
});

// 4c. Badge sheet on the profile
await session(async (page, login) => {
  await login('9876500001');
  await page.goto(`${BASE}/#/me`); await page.waitForSelector('.badges-chip');
  check('badge chip next to the photo reads "4 badges" (2 tiers + 2 program badges)', (await page.locator('.badges-chip').innerText()).trim() === '4 badges');
  await page.click('.badges-chip'); await page.waitForSelector('.sheet');
  check('sheet: 5 distance tiers, 2 earned, 3 locked with km to go', (await page.locator('.sheet-tiers li').count()) === 5 && (await page.locator('.sheet-tiers li.got').count()) === 2 && (await page.locator('.sheet-tiers li.locked').nth(0).innerText()).includes('38 km to go'));
  check('sheet: program badges big, with date and 10% perk', (await page.locator('.sheet-badges li').count()) === 2 && (await page.locator('.sheet-perk').innerText()) === '10% off paid events');
  await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}/badges-sheet.png`, fullPage: false });
  await page.keyboard.press('Escape');
  check('Escape closes it', (await page.locator('.sheet').count()) === 0);
  await page.click('.badges-chip'); await page.waitForSelector('.sheet'); await page.click('.sheet-head button:has-text("Close")');
  check('Close button closes it', (await page.locator('.sheet').count()) === 0);
});

// 5. Admin sees results
await session(async (page, login) => {
  await login('9876500009');
  await page.goto(`${BASE}/#/admin/run/${EV}`); await page.waitForSelector('.atabs'); await page.click('.atab:has-text("Tools")'); await page.waitForSelector('.tools-results');
  check('admin Results lists Asha with her stopped-at summary', (await page.locator('.tools-results li').first().innerText()).includes('Asha Kumar') && (await page.locator('.tools-results li').first().innerText()).includes('Stopped at 6 min · 1 of 11 blocks'));
});

await browser.close();
