import { useCallback, useEffect, useRef, useState } from 'react';
import Wordmark from './Wordmark.jsx';
import Avatar from './Avatar.jsx';
import BirthdaySheet, { wantsBirthday } from './BirthdaySheet.jsx';
import { UpcomingRuns, PastEvents, Poster, ongoing, holding, trekInfo, KIND_TAG, rupees } from './Runs.jsx';
import Menu from './Menu.jsx';
import { href } from './router.js';
import { upcomingRuns, tribeStats, messageFor, runDate, runTime } from './api.js';

const TIER_KM = { PACER: 25, STRIDER: 50, RANGER: 100, WAYFARER: 200, VOYAGER: 300 };
const title = (s) => (s ? s.charAt(0) + s.slice(1).toLowerCase() : '');
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : 'Evening'; };
const firstName = (n) => (n || '').trim().split(/\s+/)[0] || 'there';
const kmText = (n) => { const v = Number(n || 0); return Number.isInteger(v) ? String(v) : v.toFixed(1); };

// The main page for everyone. Members get a greeting and a rail of what's next; visitors get the quote and the numbers.
export default function Landing({ profile, reloadProfile }) {
  const [askDob, setAskDob] = useState(() => wantsBirthday(profile));
  useEffect(() => { if (profile && !profile.dob && wantsBirthday(profile)) setAskDob(true); }, [profile?.phone]); // eslint-disable-line react-hooks/exhaustive-deps
  const [runs, setRuns] = useState(undefined);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    try { setRuns(await upcomingRuns()); } catch (e) { setError(messageFor(e.code)); }
  }, []);
  useEffect(() => { load(); }, [load, profile?.phone]);

  return (
    <main className="shell">
      <header className="topbar">
        <span className="top-left"><Menu profile={profile} /><Wordmark small /></span>
        {profile === undefined ? <span className="avatar-btn" aria-hidden="true" /> : profile ? (
          <a className="avatar-btn" href={href('me')} aria-label="Your runs and badges">
            <Avatar name={profile.name} url={profile.avatar_url} size={40} />
          </a>
        ) : (
          <a className="btn small-btn" href={href('login')}>Log in</a>
        )}
      </header>

      {profile ? <MemberHero profile={profile} runs={runs} error={error} reload={load} /> : <VisitorHero />}
      {!profile && <UpcomingRuns runs={runs} error={error} reload={load} />}
      <PastEvents />
      {askDob && profile && <BirthdaySheet onDone={(saved) => { setAskDob(false); if (saved) reloadProfile?.(); }} />}
    </main>
  );
}

// ---------- Visitors: the quote, then the Tribe in numbers ----------
function VisitorHero() {
  const [stats, setStats] = useState(null);
  useEffect(() => { tribeStats().then(setStats).catch(() => setStats(null)); }, []);
  const fmt = (n) => Number(n || 0).toLocaleString('en-IN');
  return (
    <section className="hero" aria-label="Mvmnt Tribe">
      <h1 className="hero-quote">Let's get<br />stronger<br />together.</h1>
      <p className="lede">Weekend runs, events and programs in Coimbatore. Sign up, show up, scan in.</p>
      {stats && stats.runners >= 20 && (
        <div className="tribe-stats" aria-label="The Tribe in numbers">
          <div><b>{fmt(stats.runners)}</b><span>runners</span></div>
          <div><b>{fmt(stats.km)}</b><span>km together</span></div>
          <div><b>{fmt(stats.events)}</b><span>runs & events</span></div>
        </div>
      )}
    </section>
  );
}

// ---------- Members: hello, your standing, and everything coming up as a rail of cards ----------
function MemberHero({ profile, runs, error, reload }) {
  const list = runs || [];
  const next = list.find((r) => !ongoing(r)) || list[0];
  const tier = profile.badge ? title(profile.badge) : null;
  const nextLine = !runs ? '' : !next ? 'Nothing on the calendar yet.' : holding(next)
    ? `You're in for ${next.is_today ? 'today' : runDate(next.date, { weekday: 'long' })}.`
    : `The next one is ${next.is_today ? 'today' : runDate(next.date, { weekday: 'long' })}.`;
  return (
    <section className="hero hero-me" aria-label="Your Tribe">
      <h1 className="hero-quote">{greeting()},<br />{firstName(profile.name)}.</h1>
      <p className="lede">{kmText(profile.total_km)} km with the Tribe.{tier ? ` ${tier}.` : ''} {nextLine}</p>
      {error && <p className="muted">{error} <button className="link inline" onClick={reload}>Retry</button></p>}
      {runs && list.length > 0 && <NextRail runs={list} />}
    </section>
  );
}

function NextRail({ runs }) {
  const ref = useRef(null);
  const [at, setAt] = useState(0);
  const onScroll = () => { const el = ref.current; if (!el) return; const w = el.firstElementChild?.getBoundingClientRect().width || 1; setAt(Math.round(el.scrollLeft / (w + 10))); };
  const status = (r) => {
    if (ongoing(r)) return holding(r) ? ['in', `In progress · you've done ${r.my_classes || 0} of ${r.classes}`] : ['', 'In progress'];
    if (holding(r)) return ['in', r.my_status === 'pending' ? 'Signed up · payment pending' : "You're in"];
    if (r.capacity != null && r.spots_left <= 0) return ['', 'Sold out'];
    if (!r.signups_open) return ['', 'Sign-ups closed'];
    return ['', r.price > 0 ? `${rupees(r.price)} · not signed up yet` : 'Not signed up yet'];
  };
  return (
    <>
      <div className={`next-rail${runs.length === 1 ? ' single' : ''}`} ref={ref} onScroll={onScroll} aria-label="Coming up">
        {runs.map((r) => {
          const [cls, text] = status(r);
          return (
            <a className="next-card" key={r.id} href={href(`run/${r.id}`)}>
              <Poster src={r.poster_url} alt="" className="nc-thumb" />
              <span className="nc-copy">
                <span className="nc-when">{r.is_today ? 'Today' : runDate(r.date, { weekday: 'short', day: 'numeric', month: 'short' })}{r.time ? ` · ${runTime(r.time)}` : ''}{KIND_TAG[r.kind] ? ` · ${KIND_TAG[r.kind]}` : ''}</span>
                <span className="nc-name">{r.name}</span>
                <span className="nc-sub">{[r.venue, r.kind === 'trek' ? trekInfo(r) : r.run_km && r.kind === 'run' ? `${Number(r.run_km)} km` : r.classes ? `${r.classes} classes` : ''].filter(Boolean).join(' · ')}</span>
                <span className={`nc-status ${cls}`}>{text}</span>
              </span>
              <span className="nc-go" aria-hidden="true">›</span>
            </a>
          );
        })}
      </div>
      {runs.length > 1 && <div className="rail-dots" aria-hidden="true">{runs.map((r, i) => <span key={r.id} className={i === at ? 'on' : ''} />)}</div>}
    </>
  );
}
