import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { getProfile, logOut, messageFor, uploadAvatar, runDate, runTime, fmtTime, parseTime, pace, setPb5k, myToolResults } from './api.js';
import { tool as toolFor } from './tools/index.jsx';
import { useRoute, href } from './router.js';
import Wordmark from './Wordmark.jsx';
import Badge from './Badge.jsx';
import ToolPage from './ToolPage.jsx';
import { RunPage, ScanPage, CheckInPage, SignupPage, BadgeImg } from './Runs.jsx';
import Landing from './Landing.jsx';
import Avatar from './Avatar.jsx';
import Leaderboard from './Leaderboard.jsx';
import Events from './Events.jsx';
import TicketPage, { TicketLanding } from './Ticket.jsx';
const AdminScan = lazy(() => import('./Admin.jsx').then((m) => ({ default: m.AdminScan })));
const AdminRuns = lazy(() => import('./Admin.jsx').then((m) => ({ default: m.AdminRuns })));
const AdminMembers = lazy(() => import('./Admin.jsx').then((m) => ({ default: m.AdminMembers })));
const AdminBadges = lazy(() => import('./Admin.jsx').then((m) => ({ default: m.AdminBadges })));
const AdminTerms = lazy(() => import('./Admin.jsx').then((m) => ({ default: m.AdminTerms })));
const AdminTools = lazy(() => import('./Admin.jsx').then((m) => ({ default: m.AdminTools })));
const AdminToolTest = lazy(() => import('./Admin.jsx').then((m) => ({ default: m.AdminToolTest })));
const AdminBadgeDetail = lazy(() => import('./Admin.jsx').then((m) => ({ default: m.AdminBadgeDetail })));
const AdminRunEdit = lazy(() => import('./Admin.jsx').then((m) => ({ default: m.AdminRunEdit })));
const Wait = ({ children }) => (
  <Suspense fallback={<main className="shell"><p className="muted">Loading…</p></main>}>{children}</Suspense>
);

const TIERS = [
  { badge: 'PACER', km: 25 },
  { badge: 'STRIDER', km: 50 },
  { badge: 'RANGER', km: 100 },
  { badge: 'WAYFARER', km: 200 },
  { badge: 'VOYAGER', km: 300 },
];

const km = (n) => {
  const v = Number(n ?? 0);
  return Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0$/, '');
};
const shortDate = (iso) =>
  iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '—';
const title = (s) => (s ? s.charAt(0) + s.slice(1).toLowerCase() : '');

export default function Home() {
  const [profile, setProfile] = useState(undefined);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      setProfile(await getProfile());
    } catch (err) {
      setError(messageFor(err.code));
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  const { parts, query } = useRoute();
  // Opening the profile refreshes it, so a booking made a moment ago shows up under Upcoming.
  const onMe = parts[0] === 'me';
  useEffect(() => { if (onMe) load(); }, [onMe, load]);

  // Came back from "Log in to sign up": continue to where they were going.
  useEffect(() => {
    if (parts[0] === 'login') window.location.replace(`#/${query.get('next') || ''}`);
  }, [parts, query]);

  if (profile) {
    const [a, b, c] = parts;
    if (a === 'run' && b && c === 'scan') return <ScanPage id={b} profile={profile} />;
    if (a === 'run' && b && c === 'signup') return <SignupPage id={b} profile={profile} />;
    if (a === 'run' && b && c === 'ticket') return <TicketPage id={b} profile={profile} />;
    if (a === 'ticket' && b) return <TicketLanding code={b} profile={profile} />;
    if (a === 'run' && b && c === 'checkin') return <CheckInPage id={b} code={query.get('c') || ''} onLogged={load} />;
    if (a === 'run' && b && c === 'tool') return <ToolPage id={b} profile={profile} />;
    if (a === 'run' && b) return <RunPage id={b} profile={profile} />;
    if (a === 'e' && b) return <RunPage slug={b} profile={profile} />;
    if (a === 'leaderboard') return <Leaderboard profile={profile} />;
    if (a === 'events') return <Events profile={profile} />;
    if (a === 'admin') {
      if (!profile.is_admin) return <NotAllowed />;
      if (b === 'run' && c) return <Wait><AdminRunEdit id={c} /></Wait>;
      if (b === 'members') return <Wait><AdminMembers /></Wait>;
      if (b === 'badges') return <Wait><AdminBadges /></Wait>;
      if (b === 'terms') return <Wait><AdminTerms /></Wait>;
      if (b === 'tools' && c) return <Wait><AdminToolTest toolKey={c} /></Wait>;
      if (b === 'tools') return <Wait><AdminTools /></Wait>;
      if (b === 'scan') return <Wait><AdminScan eventId={query.get('e') || ''} code={query.get('t') || ''} /></Wait>;
      if (b === 'badge' && c) return <Wait><AdminBadgeDetail id={c} /></Wait>;
      return <Wait><AdminRuns /></Wait>;
    }
    if (a !== 'me') return <Landing profile={profile} />;
  }
  if (profile === undefined && !error) {
    return parts.length === 0 ? <Landing profile={undefined} /> : <main className="shell"><p className="muted">Loading…</p></main>;
  }

  // ---- Your runs: the metrics page behind the profile photo ----
  return (
    <main className="shell">
      <header className="topbar">
        <a className="link back" href={href('')}>‹ Home</a>
        <span className="top-actions">
          {profile?.is_admin && <a className="link" href={href('admin')}>Admin</a>}
          <button className="link" onClick={logOut}>Log out</button>
        </span>
      </header>

      {error && (
        <div className="stack">
          <p className="error" role="alert">{error}</p>
          <button className="btn" onClick={load}>Try again</button>
        </div>
      )}

      {!error && profile === undefined && <p className="muted">Loading your runs…</p>}

      {!error && profile === null && (
        <p className="muted">
          We couldn't find your runner profile. Message the Mvmnt Tribe team and we'll sort it out.
        </p>
      )}

      {profile && <ProfileHead p={profile} onChange={load} />}
      {profile && <Dashboard p={profile} reload={load} />}
    </main>
  );
}

function ProfileHead({ p, onChange }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function pick(e) {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    setBusy(true); setErr('');
    try { await uploadAvatar(f); await onChange(); } catch (x) { setErr(messageFor(x.code)); } finally { setBusy(false); }
  }
  const [sheet, setSheet] = useState(false);
  const badgeCount = TIERS.filter((t) => Number(p.total_km || 0) >= t.km).length + (p.badges?.length || 0);
  return (
    <div className="profile-head">
      <label className="avatar-edit" aria-label="Change profile photo">
        <Avatar name={p.name} url={p.avatar_url} size={72} />
        <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={pick} />
        <span className="avatar-pen">{busy ? '…' : p.avatar_url ? 'Change' : 'Add photo'}</span>
      </label>
      <button type="button" className={`badges-chip${badgeCount ? '' : ' empty'}`} onClick={() => setSheet(true)}>
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="9" r="6" /><path d="M8.5 14.5 7 22l5-3 5 3-1.5-7.5" /></svg>
        {badgeCount ? `${badgeCount} badge${badgeCount === 1 ? '' : 's'}` : 'My badges'}
      </button>
      {err && <p className="error small" role="alert">{err}</p>}
      {sheet && <BadgeSheet p={p} onClose={() => setSheet(false)} />}
    </div>
  );
}

function NotAllowed() {
  return (
    <main className="shell">
      <header className="topbar"><a className="link back" href={href('')}>‹ Home</a></header>
      <p className="muted">{messageFor('not_admin')}</p>
    </main>
  );
}

const TAB_KEY = 'mt.profile.tab';
function Dashboard({ p, reload }) {
  const [tab, setTab] = useState(() => { try { return ['runs', 'events', 'programs'].includes(localStorage.getItem(TAB_KEY)) ? localStorage.getItem(TAB_KEY) : 'runs'; } catch { return 'runs'; } });
  const pick = (k) => { setTab(k); try { localStorage.setItem(TAB_KEY, k); } catch { /* fine */ } };
  const [pbEdit, setPbEdit] = useState(false);
  const total = Number(p.total_km ?? 0);
  const prev = [...TIERS].reverse().find((t) => total >= t.km)?.km ?? 0;
  const next = p.next_badge_km ?? null;
  const progress = next ? Math.min(100, Math.max(0, ((total - prev) / (next - prev)) * 100)) : 100;
  const firstName = (p.name || '').split(' ')[0];

  const rupees = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
  return (
    <div className="dash">
      {p.upcoming?.length > 0 && (
        <section aria-labelledby="upcoming-h" className="up-section">
          <h2 className="section-title" id="upcoming-h">Upcoming · {p.upcoming.length}</h2>
          <ul className="up-list">
            {p.upcoming.map((u) => (
              <li key={u.id} className="up-card">
                <a className="up-copy" href={href(`run/${u.id}`)}>
                  <span className="muted small">
                    {u.is_today && <span className="today">Today</span>}
                    {[runDate(u.date), runTime(u.time)].filter(Boolean).join(' · ')}
                  </span>
                  <span className="run-name">{u.name}</span>
                  {u.venue && <span className="muted small">{u.venue}</span>}
                  <span className="up-tags">
                    {u.test && <span className="test-tag">Test</span>}
                    {u.started && !u.class_today && <span className="live-tag">In progress{u.next_class ? ` · next class ${runDate(u.next_class, { weekday: 'short', day: 'numeric', month: 'short' })}` : ''}</span>}
                    {u.started && u.class_today && <span className="today">Class today</span>}
                    {u.payment === 'venue' && <span className="pending-tag">Pay {rupees(u.due ?? u.price)} at the venue</span>}
                    {u.price > 0 && u.payment === 'confirmed' && <span className="signed-tag">✓ Paid</span>}
                    {u.price > 0 && u.payment === 'claimed' && <span className="pending-tag">Payment being checked</span>}
                    {u.kind === 'program' && u.classes && <span className="muted small">{Math.min(u.my_classes, u.classes)}/{u.classes} classes</span>}
                  </span>
                </a>
                <a className="btn small-btn up-ticket" href={href(`run/${u.id}/ticket`)}>Show ticket</a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="hello" className="hello">
        <p className="eyebrow" id="hello">Hi, {firstName}</p>
      </section>

      <HomeScreenNudge />

      <nav className="ptabs" role="tablist" aria-label="Your activity">
        {[['runs', 'Runs', p.total_runs ?? 0], ['events', 'Events', p.events_count ?? 0], ['programs', 'Programs', p.programs_count ?? 0]].map(([k, label, n]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => pick(k)}>
            {label}{n > 0 && <span className="ptab-n">{n}</span>}
          </button>
        ))}
      </nav>

      {tab === 'runs' && (
        <div className="tabpanel" role="tabpanel">
          <section aria-label="Your running">
            <p className="hero-km">
              {km(total)}<span>km</span>
            </p>
            <dl className="stats">
              <div><dt>Runs</dt><dd>{p.total_runs ?? 0}</dd></div>
              <div><dt>Rank</dt><dd>{p.rank ? <a className="rank-link" href={href('leaderboard')}>#{p.rank}<small> of {p.runners}</small></a> : '—'}</dd></div>
              <div><dt>5K PB</dt><dd>{p.pb_5k?.sec ? <span className="tabular">{fmtTime(p.pb_5k.sec)}</span> : <button type="button" className="link inline" onClick={() => setPbEdit(true)}>Add</button>}</dd></div>
            </dl>
          </section>

          <section className="badge-card" aria-label="Your badge">
            <Badge tier={p.badge} />
            <div className="badge-copy">
              <p className="badge-name">{p.badge ? title(p.badge) : 'No badge yet'}</p>
              {next ? (
                <>
                  <p className="muted">
                    <strong>{km(next - total)} km</strong> to {title(p.next_badge)}
                  </p>
                  <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={100}
                       aria-valuenow={Math.round(progress)} aria-label={`Progress to ${title(p.next_badge)}`}>
                    <span style={{ width: `${progress}%` }} />
                  </div>
                </>
              ) : (
                <p className="muted">Every milestone earned.</p>
              )}
            </div>
          </section>

          <FiveK p={p} onChange={reload} editing={pbEdit} setEditing={setPbEdit} />
          <ToolStats />

          <section aria-labelledby="recent">
            <h2 className="section-title" id="recent">Recent runs</h2>
            {p.recent?.length ? (
              <ol className="runs">
                {p.recent.map((r, i) => (
                  <li key={`${r.date}-${i}`}>
                    <span>{shortDate(r.date)}</span>
                    <span className="run-time muted">{r.time_sec ? `${fmtTime(r.time_sec)} · ${pace(r.time_sec, r.km)}` : ''}</span>
                    <span className="run-km">{km(r.km)} km</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="muted">No runs logged yet. Your next Saturday run will show up here.</p>
            )}
            {p.last_run && <p className="muted small">Last run {shortDate(p.last_run)}.</p>}
          </section>
        </div>
      )}

      {tab === 'events' && (
        <div className="tabpanel" role="tabpanel">
          <AttendedList items={(p.attended || []).filter((a) => a.kind !== 'program')} kind="event"
                        empty="No events yet. Check in at a workshop or meetup and it shows up here." />
        </div>
      )}

      {tab === 'programs' && (
        <div className="tabpanel" role="tabpanel">
          {p.badges?.length > 0 && (
            <section aria-labelledby="earned">
              <h2 className="section-title" id="earned">Program badges · {p.badges.length}</h2>
              <ul className="badge-grid">
                {p.badges.map((b, i) => (
                  <li key={`${b.name}-${i}`}>
                    <BadgeImg badge={b} size={84} />
                    <span className="badge-grid-name">{b.name}</span>
                    <span className="muted small">{shortDate(b.on)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <AttendedList items={(p.attended || []).filter((a) => a.kind === 'program')} kind="program"
                        empty="No programs yet. Join one and your classes show up here." />
        </div>
      )}

      {p.discounts?.length > 0 && (
        <section aria-labelledby="perks">
          <h2 className="section-title" id="perks">Your badge discounts</h2>
          <ul className="perk-list">
            {p.discounts.map((d) => (
              <li key={d.key}><strong>{d.pct}% off</strong><span>{d.name}{d.kind === 'run' ? ' badge' : ''}</span></li>
            ))}
          </ul>
          <p className="muted small">Pick one when you sign up for a paid event. One badge discount per booking.</p>
        </section>
      )}

      <p className="footnote">Runs logged with the QR count straight away.</p>
    </div>
  );
}


// ---------- Attended events / programs ----------
function AttendedList({ items, kind, empty }) {
  return (
    <section aria-labelledby={`att-${kind}`}>
      <h2 className="section-title" id={`att-${kind}`}>{kind === 'program' ? 'Programs' : 'Events'} attended{items.length ? ` · ${items.length}` : ''}</h2>
      {items.length ? (
        <ol className="att-log">
          {items.map((a) => (
            <li key={a.id}>
              <a href={href(`run/${a.id}`)}>
                <span className="att-log-copy">
                  <span className="run-name">{a.name}</span>
                  <span className="muted small">
                    {a.count > 1 && a.first !== a.last ? `${shortDate(a.first)} – ${shortDate(a.last)}` : shortDate(a.last)}
                    {kind === 'program' && a.classes ? ` · ${Math.min(a.count, a.classes)} of ${a.classes} classes` : ''}
                  </span>
                </span>
                <strong className="att-log-n">{kind === 'program' && a.classes ? `${Math.min(a.count, a.classes)}/${a.classes}` : '✓'}</strong>
              </a>
            </li>
          ))}
        </ol>
      ) : <p className="muted">{empty}</p>}
    </section>
  );
}

// ---------- 5K PB ----------
function FiveK({ p, onChange, editing, setEditing }) {
  const edit = editing; const setEdit = setEditing;
  const [t, setT] = useState(p.pb_5k_self ? fmtTime(p.pb_5k_self.sec) : '');
  const [on, setOn] = useState(p.pb_5k_self?.on || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pb = p.pb_5k;
  async function save(e) {
    e.preventDefault();
    const sec = parseTime(t);
    if (Number.isNaN(sec) || (sec !== null && (sec < 600 || sec > 7200))) { setError(messageFor('bad_time')); return; }
    setBusy(true); setError('');
    try { await setPb5k(sec, on || null); setEdit(false); onChange?.(); }
    catch (err) { setError(messageFor(err.code)); } finally { setBusy(false); }
  }
  return (
    <section className="fivek" aria-labelledby="fivek-h">
      <h2 className="section-title" id="fivek-h">5K personal best</h2>
      <div className="fivek-card">
        <div className="fivek-main">
          {pb?.sec ? (
            <>
              <p className="fivek-time">{fmtTime(pb.sec)}</p>
              <p className="muted small">
                {pace(pb.sec, 5)}{pb.on ? ` · ${runDate(pb.on, { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}
                {pb.source === 'run' ? ` · logged at ${pb.event || 'a Mvmnt Tribe run'}` : ' · entered by you'}
              </p>
            </>
          ) : (
            <p className="muted">No 5K time yet. Add one below, or log your time at the next personal-best run.</p>
          )}
        </div>
        <div className="fivek-side">
          {!edit && (
            <button type="button" className="link inline" onClick={() => setEdit(true)}>
              {p.pb_5k_self ? `Update my own time (${fmtTime(p.pb_5k_self.sec)})` : 'Add a time from a race or your own run'}
            </button>
          )}
          {edit && (
            <form className="fivek-form" onSubmit={save} noValidate>
              <input className="input" inputMode="numeric" placeholder="26:40" value={t} aria-label="Your 5K time" onChange={(e) => setT(e.target.value.replace(/[^0-9:]/g, '').slice(0, 8))} autoFocus />
              <input className="input" type="date" value={on} aria-label="When" onChange={(e) => setOn(e.target.value)} />
              <div className="row-actions">
                <button className="btn small-btn" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
                {p.pb_5k_self && <button type="button" className="link small" onClick={() => { setT(''); setOn(''); setPb5k(null).then(() => { setEdit(false); onChange?.(); }); }}>Remove</button>}
                <button type="button" className="link small" onClick={() => setEdit(false)}>Cancel</button>
              </div>
              <p className="hint">Times logged at a personal-best run count automatically; this is for a time you ran elsewhere. The faster of the two is your PB.</p>
              {error && <p className="error" role="alert">{error}</p>}
            </form>
          )}
        </div>
      </div>
    </section>
  );
}


// ---------- "Add to Home Screen" nudge ----------
// Opened from the home screen the app keeps its login indefinitely and feels like an app. Shown once; dismissable.
const NUDGE_KEY = 'mt.homescreen.dismissed';
function HomeScreenNudge() {
  const [show, setShow] = useState(() => {
    try {
      if (localStorage.getItem(NUDGE_KEY)) return false;
      const standalone = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
      const mobile = /iPhone|iPad|Android/i.test(navigator.userAgent);
      return mobile && !standalone;
    } catch { return false; }
  });
  if (!show) return null;
  const ios = /iPhone|iPad/i.test(navigator.userAgent);
  const dismiss = () => { setShow(false); try { localStorage.setItem(NUDGE_KEY, '1'); } catch { /* fine */ } };
  return (
    <aside className="nudge" aria-label="Add to Home Screen">
      <p><strong>Tip: add Mvmnt Tribe to your Home Screen.</strong> It opens like an app and you stay logged in.</p>
      <p className="muted small">{ios ? 'In Safari: tap the Share button, then "Add to Home Screen".' : 'In Chrome: tap the ⋮ menu, then "Add to Home screen" or "Install app".'}</p>
      <button type="button" className="link small" onClick={dismiss}>Got it</button>
    </aside>
  );
}


// ---------- Saved results from event tools (beat runs and the like) ----------
function ToolStats() {
  const [rows, setRows] = useState(null);
  useEffect(() => { myToolResults().then((r) => setRows(Array.isArray(r) ? r : [])).catch(() => setRows([])); }, []);
  const items = (rows || []).map((r) => ({ ...r, t: toolFor(r.tool) })).filter((r) => r.t);
  if (!items.length) return null;
  return (
    <section className="tool-stats" aria-labelledby="tools-stats-h">
      <h2 className="section-title" id="tools-stats-h">Guided runs</h2>
      <ul className="tool-stats-list">
        {items.map((r) => (
          <li key={`${r.event_id}-${r.tool}`}>
            <span className="muted small">{runDate(r.date)}</span>
            <span className="run-name">{r.event}</span>
            <span className={`res${r.result?.finished ? ' ok' : ''}`}>{r.t.name} · {r.t.summary(r.result)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}


// ---------- Bottom sheet: every badge, earned and still to come ----------
function BadgeSheet({ p, onClose }) {
  const total = Number(p.total_km || 0);
  const ref = useRef(null);
  const drag = useRef({ y0: null, dy: 0 });
  useEffect(() => {
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    const key = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key);
    return () => { document.body.style.overflow = prev; document.removeEventListener('keydown', key); };
  }, [onClose]);
  // swipe down on the handle to dismiss
  const onStart = (e) => { drag.current = { y0: e.touches[0].clientY, dy: 0 }; };
  const onMove = (e) => {
    if (drag.current.y0 === null) return;
    const dy = Math.max(0, e.touches[0].clientY - drag.current.y0); drag.current.dy = dy;
    if (ref.current) { ref.current.style.transform = `translateY(${dy}px)`; ref.current.style.transition = 'none'; }
  };
  const onEnd = () => {
    const dy = drag.current.dy; drag.current = { y0: null, dy: 0 };
    if (ref.current) { ref.current.style.transition = ''; ref.current.style.transform = ''; }
    if (dy > 110) onClose();
  };
  const earnedTiers = TIERS.filter((t) => total >= t.km).length;
  const programs = p.badges || [];
  return (
    <div className="sheet-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="sheet" ref={ref} role="dialog" aria-modal="true" aria-labelledby="sheet-h">
        <div className="sheet-handle" onTouchStart={onStart} onTouchMove={onMove} onTouchEnd={onEnd}><span /></div>
        <header className="sheet-head">
          <h2 id="sheet-h" className="display">My badges</h2>
          <button type="button" className="link inline" onClick={onClose}>Close</button>
        </header>
        <div className="sheet-body">
          <p className="eyebrow">Distance · {earnedTiers} of {TIERS.length}</p>
          <p className="muted small">{km(total)} km with the Tribe so far.</p>
          <ul className="sheet-tiers">
            {TIERS.map((t) => {
              const got = total >= t.km;
              return (
                <li key={t.badge} className={got ? 'got' : 'locked'}>
                  <Badge tier={got ? t.badge : null} size={92} />
                  <span className="sheet-tier-name">{title(t.badge)}</span>
                  <span className="muted small">{got ? `${t.km} km · earned` : `${km(t.km - total)} km to go`}</span>
                </li>
              );
            })}
          </ul>
          <p className="eyebrow">Programs & events · {programs.length}</p>
          {programs.length === 0
            ? <p className="muted">Finish a program or a special event and its badge lands here.</p>
            : (
              <ul className="sheet-badges">
                {programs.map((b, i) => (
                  <li key={`${b.name}-${i}`}>
                    <BadgeImg badge={b} size={128} />
                    <span className="sheet-badge-name">{b.name}</span>
                    <span className="muted small">{shortDate(b.on)}{b.from ? ` · ${b.from}` : ''}</span>
                    {b.discount_pct > 0 && <span className="sheet-perk">{b.discount_pct}% off paid events</span>}
                  </li>
                ))}
              </ul>
            )}
        </div>
      </section>
    </div>
  );
}
