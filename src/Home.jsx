import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { getProfile, logOut, messageFor, uploadAvatar, runDate, runTime, fmtTime, pace, setPb5k, setBio, setDob, myToolResults } from './api.js';
import { tool as toolFor } from './tools/index.jsx';
import { useRoute, href } from './router.js';
import Wordmark from './Wordmark.jsx';
import Badge from './Badge.jsx';
import ToolPage from './ToolPage.jsx';
import { RunPage, ScanPage, CheckInPage, SignupPage, BadgeImg } from './Runs.jsx';
import Landing from './Landing.jsx';
import Avatar from './Avatar.jsx';
import { buildBadgeCard, shareFile } from './badgeCard.js';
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

// What each distance badge stands for. Shown in the preview and on the share card.
const TIER_DESC = {
  PACER: 'Your first 25 km with the Tribe. The habit has started.',
  STRIDER: '50 km of Saturday mornings. You keep turning up.',
  RANGER: '100 km together. Most people never get here.',
  WAYFARER: '200 km. A regular, a pacer for others, part of the furniture.',
  VOYAGER: '300 km with the Tribe. The top of the mountain, for now.',
};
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
    if (a !== 'me') return <Landing profile={profile} reloadProfile={load} />;
  }
  if (profile === undefined && !error) {
    return parts.length === 0 ? <Landing profile={undefined} /> : <main className="shell"><p className="muted">Loading…</p></main>;
  }

  // ---- Your runs: the metrics page behind the profile photo ----
  return (
    <main className="shell">
      <header className="topbar">
        <a className="link back" href={href('')}>‹ Home</a>
        <span className="top-actions icons">
          {profile?.is_admin && (
            <a className="icon-btn" href={href('admin')} aria-label="Admin" title="Admin">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3 4 6v6c0 4.4 3.4 8.1 8 9 4.6-.9 8-4.6 8-9V6l-8-3Z" /><path d="m9 12 2 2 4-4" /></svg>
            </a>
          )}
          <button type="button" className="icon-btn" onClick={logOut} aria-label="Log out" title="Log out">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4" /><path d="M14 8l4 4-4 4" /><path d="M9 12h9" /></svg>
          </button>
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
  const sub = [p.badge ? title(p.badge) : null, `${km(p.total_km || 0)} km`, p.rank ? `#${p.rank} of ${p.runners}` : null].filter(Boolean).join(' · ');
  return (
    <section className="me-head" aria-label="Your profile">
      <div className="me-top">
        <label className={`avatar-edit${busy ? ' busy' : ''}`} aria-label={p.avatar_url ? 'Change profile photo' : 'Add a profile photo'}>
          <Avatar name={p.name} url={p.avatar_url} size={96} />
          <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={pick} />
          <span className="avatar-pen-ic" aria-hidden="true">
            {busy ? <span className="dotdot">…</span> : (
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
            )}
          </span>
        </label>
        <div className="me-id">
          <h1 className="me-name">{p.name}</h1>
          <p className="me-sub">{sub}</p>
          <button type="button" className={`badges-chip${badgeCount ? '' : ' empty'}`} onClick={() => setSheet(true)}>
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="9" r="6" /><path d="M8.5 14.5 7 22l5-3 5 3-1.5-7.5" /></svg>
            {badgeCount ? `${badgeCount} badge${badgeCount === 1 ? '' : 's'}` : 'My badges'}
          </button>
        </div>
      </div>
      <Bio p={p} onChange={onChange} />
      <Birthday p={p} onChange={onChange} />
      {err && <p className="error small" role="alert">{err}</p>}
      {sheet && <BadgeSheet p={p} onClose={() => setSheet(false)} />}
    </section>
  );
}

// Birthday: shown as day and month only; editable with the phone's date picker.
function Birthday({ p, onChange }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(p.dob || '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const now = new Date();
  const iso = (d) => d.toISOString().slice(0, 10);
  async function save(e) {
    e.preventDefault(); setBusy(true); setErr('');
    try { await setDob(v || null); setEdit(false); await onChange(); } catch (x) { setErr(messageFor(x.code)); } finally { setBusy(false); }
  }
  if (edit) {
    return (
      <form className="bio-form" onSubmit={save} noValidate>
        <label className="field"><span className="muted small">Date of birth</span>
          <input className="input" type="date" value={v} min={iso(new Date(now.getFullYear() - 100, now.getMonth(), now.getDate()))} max={iso(new Date(now.getFullYear() - 10, now.getMonth(), now.getDate()))} onChange={(e) => setV(e.target.value)} autoFocus />
        </label>
        <div className="row-actions">
          <button className="btn small-btn" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
          {p.dob && <button type="button" className="link small" onClick={() => { setV(''); setDob(null).then(() => { setEdit(false); onChange(); }); }}>Remove</button>}
          <button type="button" className="link small" onClick={() => setEdit(false)}>Cancel</button>
        </div>
        {err && <p className="error small" role="alert">{err}</p>}
      </form>
    );
  }
  return p.dob
    ? <p className="me-dob muted small">Birthday {runDate(p.dob, { day: 'numeric', month: 'long' })} <button type="button" className="link inline small bio-edit" onClick={() => setEdit(true)} aria-label="Edit birthday">Edit</button></p>
    : <button type="button" className="link inline bio-add small" onClick={() => setEdit(true)}>+ Add your birthday</button>;
}

// A line about you, under your name. Optional, 160 characters.
function Bio({ p, onChange }) {
  const [edit, setEdit] = useState(false);
  const [v, setV] = useState(p.bio || '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { if (!edit) setV(p.bio || ''); }, [p.bio, edit]);
  async function save(e) {
    e.preventDefault(); setBusy(true); setErr('');
    try { await setBio(v); setEdit(false); await onChange(); } catch (x) { setErr(messageFor(x.code)); } finally { setBusy(false); }
  }
  if (edit) {
    return (
      <form className="bio-form" onSubmit={save} noValidate>
        <textarea className="input" rows={2} maxLength={160} value={v} placeholder="A line about you. Why you run, what you're training for…" aria-label="Your bio" autoFocus onChange={(e) => setV(e.target.value)} />
        <div className="row-actions">
          <button className="btn small-btn" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
          <button type="button" className="link small" onClick={() => setEdit(false)}>Cancel</button>
          <span className="muted small bio-count">{160 - v.length}</span>
        </div>
        {err && <p className="error small" role="alert">{err}</p>}
      </form>
    );
  }
  return p.bio
    ? <p className="me-bio">{p.bio} <button type="button" className="link inline small bio-edit" onClick={() => setEdit(true)} aria-label="Edit bio">Edit</button></p>
    : <button type="button" className="link inline bio-add" onClick={() => setEdit(true)}>+ Add a bio</button>;
}

function Dashboard({ p, reload }) {
  const [tab, setTab] = useState(() => { try { return ['runs', 'events', 'programs'].includes(localStorage.getItem(TAB_KEY)) ? localStorage.getItem(TAB_KEY) : 'runs'; } catch { return 'runs'; } });
  const pick = (k) => { setTab(k); try { localStorage.setItem(TAB_KEY, k); } catch { /* fine */ } };
  const [pbEdit, setPbEdit] = useState(false);
  const [show, setShow] = useState(null);
  const total = Number(p.total_km ?? 0);
  const next = p.next_badge_km ?? null;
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

      <HomeScreenNudge />

      <ul className="glance" aria-label="At a glance">
        <li>
          <span className="glance-k">Distance</span>
          <span className="glance-v">{km(total)}<small> km</small></span>
          {next ? <span className="glance-n">{km(next - total)} km to {title(p.next_badge)}</span> : <span className="glance-n">Every milestone earned</span>}
        </li>
        <li><span className="glance-k">Runs</span><span className="glance-v">{p.total_runs ?? 0}</span></li>
        <li><span className="glance-k">Rank</span><span className="glance-v">{p.rank ? <a className="rank-link" href={href('leaderboard')}>#{p.rank}<small> of {p.runners}</small></a> : '—'}</span></li>
        <li>
          <span className="glance-k">5K PB</span>
          <span className="glance-v tabular">{p.pb_5k?.sec ? fmtTime(p.pb_5k.sec) : <button type="button" className="link inline" onClick={() => { pick('runs'); setPbEdit(true); }}>Add</button>}</span>
        </li>
      </ul>

      <nav className="ptabs" role="tablist" aria-label="Your activity">
        {[['runs', 'Runs', p.total_runs ?? 0], ['events', 'Events', p.events_count ?? 0], ['programs', 'Programs', p.programs_count ?? 0]].map(([k, label, n]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => pick(k)}>
            {label}{n > 0 && <span className="ptab-n">{n}</span>}
          </button>
        ))}
      </nav>

      {tab === 'runs' && (
        <div className="tabpanel" role="tabpanel">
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
                    <button type="button" className="badge-tap" onClick={() => setShow({ badge: b, who: p.name, when: runDate(b.on, { day: 'numeric', month: 'short', year: 'numeric' }), sub: `${shortDate(b.on)}${b.from ? ` · ${b.from}` : ''}` })} aria-label={`Show ${b.name}`}>
                      <BadgeImg badge={b} size={84} />
                    </button>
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
      {show && <BadgeShow item={show} onClose={() => setShow(null)} />}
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
  const [sec, setSec] = useState(p.pb_5k_self?.sec || 30 * 60);
  const [on, setOn] = useState(p.pb_5k_self?.on || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pb = p.pb_5k;
  async function save(e) {
    e.preventDefault();
    if (sec < 600 || sec > 7200) { setError(messageFor('bad_time')); return; }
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
              <label className="field"><span className="muted small">Your time · hours : minutes : seconds</span>
                <input className="input time-input" type="time" step="1" value={toClock(sec)} aria-label="Your 5K time" onChange={(e) => { const v = fromClock(e.target.value); if (v !== null) setSec(v); }} />
              </label>
              <label className="field"><span className="muted small">When</span>
                <input className="input" type="date" value={on} aria-label="When" onChange={(e) => setOn(e.target.value)} />
              </label>
              <div className="row-actions">
                <button className="btn small-btn" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
                {p.pb_5k_self && <button type="button" className="link small" onClick={() => { setPb5k(null).then(() => { setEdit(false); onChange?.(); }); }}>Remove</button>}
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

// The phone's own time picker (the wheel on iPhone, the dial on Android) standing in for a duration:
// hours : minutes : seconds. "00:26:40" is a 26:40 5K.
const toClock = (sec) => { const s = Math.max(0, Math.round(sec || 0)); const two = (n) => String(n).padStart(2, '0'); return `${two(Math.floor(s / 3600))}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`; };
const fromClock = (v) => { if (!v) return null; const [h = 0, m = 0, s = 0] = v.split(':').map(Number); return h * 3600 + m * 60 + s; };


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
  const [show, setShow] = useState(null);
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
                  {got
                    ? <button type="button" className="badge-tap" onClick={() => setShow({ tier: t.badge, name: title(t.badge), description: TIER_DESC[t.badge], who: p.name, when: `${t.km} km with the Tribe`, sub: `${t.km} km · earned` })} aria-label={`Show ${title(t.badge)}`}><Badge tier={t.badge} size={92} /></button>
                    : <Badge tier={null} size={92} />}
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
                    <button type="button" className="badge-tap" onClick={() => setShow({ badge: b, who: p.name, when: runDate(b.on, { day: 'numeric', month: 'short', year: 'numeric' }), sub: `${shortDate(b.on)}${b.from ? ` · ${b.from}` : ''}` })} aria-label={`Show ${b.name}`}>
                      <BadgeImg badge={b} size={128} />
                    </button>
                    <span className="sheet-badge-name">{b.name}</span>
                    <span className="muted small">{shortDate(b.on)}{b.from ? ` · ${b.from}` : ''}</span>
                    {b.discount_pct > 0 && <span className="sheet-perk">{b.discount_pct}% off paid events</span>}
                  </li>
                ))}
              </ul>
            )}
        </div>
      </section>
      {show && <BadgeShow item={show} onClose={() => setShow(null)} />}
    </div>
  );
}

// ---------- Full-screen badge preview with a shine sweep ----------
// item: { tier, name, sub } for a distance medal, or { badge, sub } for a program/event badge (its PNG).
function BadgeShow({ item, onClose }) {
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [onClose]);
  const isImg = Boolean(item.badge);
  const src = item.badge?.image_url;
  const name = isImg ? item.badge.name : item.name;
  const description = isImg ? item.badge.description : item.description;
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  async function share() {
    setBusy(true); setNote('');
    try {
      const file = await buildBadgeCard({ tier: isImg ? null : item.tier, src, name, description, who: item.who, when: item.when, file: `${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-badge.png` });
      const r = await shareFile(file, `${name} · Mvmnt Tribe`);
      if (r === 'downloaded') setNote('Saved to your downloads.');
    } catch { setNote("Couldn't make the card. Take a screenshot instead."); }
    finally { setBusy(false); }
  }
  return (
    <div className="show-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} role="dialog" aria-modal="true" aria-label={name}>
      <div className="show-card">
        <div className={`shine-wrap ${isImg && src ? 'img' : 'tier'}`} style={isImg && src ? { '--img': `url("${src}")` } : undefined}>
          {isImg
            ? (src ? <img className="show-img" src={src} alt={name} /> : <BadgeImg badge={item.badge} size={220} />)
            : <Badge tier={item.tier} size={220} />}
          <span className="shine" aria-hidden="true" />
          <span className="shine two" aria-hidden="true" />
        </div>
        <h2 className="show-name">{name}</h2>
        {description && <p className="show-desc">{description}</p>}
        {item.sub && <p className="show-sub">{item.sub}</p>}
        {item.badge?.discount_pct > 0 && <p className="show-sub">{item.badge.discount_pct}% off paid events</p>}
        <div className="show-actions">
          <button type="button" className="btn show-share" onClick={share} disabled={busy}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12" /><path d="m7 8 5-5 5 5" /><path d="M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" /></svg>
            {busy ? 'Making your card…' : 'Share'}
          </button>
          <button type="button" className="link show-close" onClick={onClose}>Close</button>
        </div>
        {note && <p className="show-sub" role="status">{note}</p>}
      </div>
    </div>
  );
}
