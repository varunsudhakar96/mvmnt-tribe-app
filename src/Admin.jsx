import { AMENITIES } from './amenities.jsx';
import { TOOLS, TOOL_OPTIONS, tool as toolFor } from './tools/index.jsx';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
const Scanner = lazy(() => import('./Scanner.jsx'));
import QRCode from 'qrcode';
import {
  adminListRuns, adminMembers, adminSetPayment, adminSaveRun, adminDeleteRun, adminNewQr, adminAddAttendee, adminRemoveAttendee, adminSetDonation, adminAddSignup, adminSetTool, uploadPoster, uploadRouteImage, normalisePhone,
  adminEndEvent, adminClearTests, adminResetLogin, adminWaiver, adminSetWaiver, adminTierDiscounts, adminSetTierDiscount, adminListBadges, adminSaveBadge, uploadBadgeImage, adminBadgeDetail, adminFindMembers, adminGiveBadge, adminTakeBadge, signedFileUrls, adminScanTicket, readScan,
  checkinLink, messageFor, runDate, runTime, fmtTime, parseTime, pace, formatPhone,
} from './api.js';
import { go, href } from './router.js';
import { answerText, ShareButton, BadgeImg } from './Runs.jsx';
import Badge from './Badge.jsx';

const LAST_KM = 'mvmnt.lastRunKm';
const remember = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };
const recall = (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };

function AdminBar({ back = '', label = '‹ Home' }) {
  return (
    <header className="topbar">
      <a className="link back" href={href(back)}>{label}</a>
      <span className="admin-tag">Organiser</span>
    </header>
  );
}

function AdminTabs({ active }) {
  return (
    <nav className="tabs" aria-label="Admin sections">
      <a className={active === 'runs' ? 'on' : ''} href={href('admin')} aria-current={active === 'runs' ? 'page' : undefined}>Events</a>
      <a className={active === 'members' ? 'on' : ''} href={href('admin/members')} aria-current={active === 'members' ? 'page' : undefined}>Members</a>
      <a className={active === 'badges' ? 'on' : ''} href={href('admin/badges')} aria-current={active === 'badges' ? 'page' : undefined}>Badges</a>
      <a className={active === 'terms' ? 'on' : ''} href={href('admin/terms')} aria-current={active === 'terms' ? 'page' : undefined}>Terms</a>
      <a className={active === 'tools' ? 'on' : ''} href={href('admin/tools')} aria-current={active === 'tools' ? 'page' : undefined}>Tools</a>
    </nav>
  );
}

// ---------- Members ----------
const ago = (iso) => {
  if (!iso) return '—';
  const d = Math.floor((Date.now() - new Date(iso)) / 864e5);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d < 30 ? `${d} days ago` : new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};
const dayMonth = (iso) => (iso ? new Date(`${String(iso).slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '—');
const fmtPhone = (p) => (/^\d{10}$/.test(p || '') ? `${p.slice(0, 5)} ${p.slice(5)}` : String(p || '').replace(/^name:/, 'no number · '));

export function AdminMembers() {
  const [data, setData] = useState(undefined);
  const [error, setError] = useState('');
  const [view, setView] = useState('not_joined');
  const [q, setQ] = useState('');
  const [recent, setRecent] = useState(true);
  const [copied, setCopied] = useState('');
  const [resetAsk, setResetAsk] = useState(null);   // phone awaiting confirmation
  const [resetBusy, setResetBusy] = useState('');
  const [resetDone, setResetDone] = useState(null); // { name, phone } just reset
  const [resetErr, setResetErr] = useState('');

  useEffect(() => { adminMembers().then(setData).catch((e) => setError(messageFor(e.code))); }, []);

  async function resetLogin(p) {
    setResetBusy(p.phone); setResetErr('');
    try {
      const r = await adminResetLogin(p.phone);
      setResetDone(r); setResetAsk(null);
      // they're no longer "joined" until they set a new password
      setData((d) => d && { ...d, joined: d.joined.filter((x) => x.phone !== p.phone), not_joined: [{ ...p, last_run: p.last_run || null }, ...(d.not_joined || [])],
        totals: { ...d.totals, accounts: Math.max(0, d.totals.accounts - 1), not_joined: d.totals.not_joined + 1 } });
    } catch (e) { setResetErr(messageFor(e.code)); }
    finally { setResetBusy(''); }
  }
  const resetMsg = (r) => `Hi ${String(r.name || '').split(' ')[0]}, your Mvmnt Tribe app login has been reset. Open mvmnttribe.com, tap Log in, enter your number and set a new password. Your runs and badges are all still there.`;

  const t = data?.totals;
  const cutoff = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  const match = (p) => !q || `${p.name} ${p.phone}`.toLowerCase().includes(q.toLowerCase());
  const notJoined = (data?.not_joined || []).filter((p) => (!recent || (p.last_run && p.last_run >= cutoff)) && match(p));
  const joined = (data?.joined || []).filter(match);
  const checks = (data?.bad_numbers?.length || 0) + (data?.same_name?.length || 0);

  async function copy(withNumbers) {
    const lines = notJoined.map((p, i) => `${i + 1}. ${p.name}${withNumbers && /^\d{10}$/.test(p.phone) ? ` (${fmtPhone(p.phone)})` : ''}`);
    const textOut = `Haven't joined the Mvmnt Tribe app yet:\n${lines.join('\n')}`;
    try { await navigator.clipboard.writeText(textOut); setCopied(withNumbers ? 'numbers' : 'names'); }
    catch { window.prompt('Copy this list', textOut); }
    setTimeout(() => setCopied(''), 2200);
  }

  return (
    <main className="shell">
      <AdminBar />
      <AdminTabs active="members" />
      <div className="stack">
        <h1 className="display">Members</h1>
        {error && <p className="error" role="alert">{error}</p>}
        {!error && !data && <p className="muted">Loading…</p>}
        {t && (
          <>
            <dl className="tiles">
              <div><dt>Accounts</dt><dd>{t.accounts}</dd><span>of {t.runners} runners</span></div>
              <div><dt>New this week</dt><dd>{t.new_7d}</dd></div>
              <div><dt>Opened this week</dt><dd>{t.active_7d}</dd></div>
              <div><dt>Not joined yet</dt><dd>{t.not_joined}</dd><span>have runs logged</span></div>
              <div><dt>Birthdays known</dt><dd>{t.dobs ?? 0}</dd><span>of {t.accounts} accounts</span></div>
            </dl>
            <div className="bar big" role="progressbar" aria-valuemin={0} aria-valuemax={100}
                 aria-valuenow={Math.round((t.accounts / Math.max(1, t.runners)) * 100)} aria-label="Runners on the app">
              <span style={{ width: `${Math.min(100, (t.accounts / Math.max(1, t.runners)) * 100)}%` }} />
            </div>

            <div className="seg" role="tablist" aria-label="Lists">
              <button role="tab" aria-selected={view === 'not_joined'} className={view === 'not_joined' ? 'on' : ''} onClick={() => setView('not_joined')}>Not joined</button>
              <button role="tab" aria-selected={view === 'joined'} className={view === 'joined' ? 'on' : ''} onClick={() => setView('joined')}>Joined</button>
              <button role="tab" aria-selected={view === 'checks'} className={view === 'checks' ? 'on' : ''} onClick={() => setView('checks')}>Check{checks ? ` · ${checks}` : ''}</button>
              <button role="tab" aria-selected={view === 'birthdays'} className={view === 'birthdays' ? 'on' : ''} onClick={() => setView('birthdays')}>Birthdays</button>
            </div>

            {view !== 'checks' && view !== 'birthdays' && (
              <input className="input" type="search" placeholder="Search name or number" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search members" />
            )}

            {view === 'birthdays' && <Birthdays list={data.birthdays || []} />}

            {view === 'not_joined' && (
              <section aria-label="Runners not on the app yet" className="stack tight">
                <label className="check">
                  <input type="checkbox" checked={recent} onChange={(e) => setRecent(e.target.checked)} />
                  <span>Only people who ran in the last 30 days</span>
                </label>
                <div className="row">
                  <button className="btn ghost half" onClick={() => copy(false)} disabled={!notJoined.length}>{copied === 'names' ? 'Copied' : 'Copy names'}</button>
                  <button className="btn ghost half" onClick={() => copy(true)} disabled={!notJoined.length}>{copied === 'numbers' ? 'Copied' : 'Copy with numbers'}</button>
                </div>
                <p className="hint">{notJoined.length} {notJoined.length === 1 ? 'person' : 'people'} · most recent runners first</p>
                <ol className="su-list">
                  {notJoined.map((p) => (
                    <li key={`${p.phone}-${p.name}`}>
                      <div className="su-row"><span>{p.name}</span><strong className="tabular">{Number(p.km)} km</strong></div>
                      <span className="muted small">{fmtPhone(p.phone)} · {p.runs} runs · last ran {dayMonth(p.last_run)}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {view === 'joined' && (
              <section aria-label="Runners on the app">
                <p className="hint">{joined.length} {joined.length === 1 ? 'account' : 'accounts'} · newest first</p>
                {resetDone && (
                  <div className="note stack tight" role="status">
                    <p><strong>{resetDone.name}</strong>'s login is reset. They log in with their number and set a new password; nothing else changes.</p>
                    <a className="btn ghost" href={`https://wa.me/91${resetDone.phone}?text=${encodeURIComponent(resetMsg(resetDone))}`} target="_blank" rel="noreferrer">Tell them on WhatsApp</a>
                    <button type="button" className="link" onClick={() => setResetDone(null)}>Done</button>
                  </div>
                )}
                {resetErr && <p className="error" role="alert">{resetErr}</p>}
                <ol className="su-list">
                  {joined.map((p) => (
                    <li key={`${p.phone}-${p.name}`}>
                      <div className="su-row"><span>{p.name}</span><strong className="tabular">{Number(p.km)} km</strong></div>
                      <span className="muted small">{fmtPhone(p.phone)} · joined {ago(p.joined)} · last opened {ago(p.last_seen)}</span>
                      {resetAsk === p.phone ? (
                        <div className="reset-ask">
                          <span className="muted small">Wipe {p.name.split(' ')[0]}'s password? They'll set a new one at next login. Runs, badges and bookings stay.</span>
                          <div className="row-actions">
                            <button type="button" className="btn small-btn" disabled={resetBusy === p.phone} onClick={() => resetLogin(p)}>{resetBusy === p.phone ? 'Resetting…' : 'Yes, reset login'}</button>
                            <button type="button" className="link" onClick={() => setResetAsk(null)}>Cancel</button>
                          </div>
                        </div>
                      ) : (
                        <button type="button" className="link small reset-link" onClick={() => { setResetAsk(p.phone); setResetDone(null); setResetErr(''); }}>Reset login</button>
                      )}
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {view === 'checks' && (
              <section className="stack tight" aria-label="Profiles to check">
                <h2 className="section-title">Same name, different numbers</h2>
                <p className="hint">Usually one person with a typo in one entry, so their runs are split. Could also be two different people.</p>
                {(data.same_name || []).length === 0 && <p className="muted">None.</p>}
                {(data.same_name || []).map((g) => (
                  <div className="check-card" key={g.name}>
                    {g.people.map((p) => (
                      <div className="su-row" key={p.phone}>
                        <span>{p.name} <span className="muted">· {fmtPhone(p.phone)}</span>{p.joined && <span className="pill-mini">on app</span>}</span>
                        <strong className="tabular">{Number(p.km)} km</strong>
                      </div>
                    ))}
                  </div>
                ))}
                <h2 className="section-title">Missing or broken numbers</h2>
                <p className="hint">These runners can't log in or be matched until they have a proper 10-digit number.</p>
                {(data.bad_numbers || []).length === 0 && <p className="muted">None.</p>}
                <ol className="su-list">
                  {(data.bad_numbers || []).map((p) => (
                    <li key={`${p.phone}-${p.name}`}>
                      <div className="su-row"><span>{p.name}</span><strong className="tabular">{Number(p.km)} km</strong></div>
                      <span className="muted small">{fmtPhone(p.phone)}</span>
                    </li>
                  ))}
                </ol>
                <p className="hint">To merge or fix any of these, tell Claude the names and which number is right.</p>
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}

// ---------- Badges ----------
export function AdminBadges() {
  const [badges, setBadges] = useState(undefined);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  useEffect(() => { adminListBadges().then(setBadges).catch((e) => setError(messageFor(e.code))); }, []);
  return (
    <main className="shell">
      <AdminBar />
      <AdminTabs active="badges" />
      <div className="stack">
        <h1 className="display">Badges</h1>
        <p className="muted">Program badges are given automatically when someone finishes every class. You can also give any badge by hand, for example to people who finished a program before the app.</p>
        {!adding
          ? <button className="btn" onClick={() => setAdding(true)}>+ New badge</button>
          : <NewBadgeForm onCancel={() => setAdding(false)} onSaved={(b) => go(`admin/badge/${b.id}`)} />}
        {error && <p className="error" role="alert">{error}</p>}
        {!error && badges === undefined && <p className="muted">Loading…</p>}
        <TierDiscounts />
        <h2 className="section-title">Program badges</h2>
        {badges && badges.length === 0 && <p className="muted">No badges yet. Add one, or create it while setting up a program.</p>}
        {badges && badges.length > 0 && (
          <ul className="admin-list">
            {badges.map((b) => (
              <li key={b.id}>
                <a href={href(`admin/badge/${b.id}`)}>
                  <span className="badge-row">
                    <BadgeImg badge={b} size={48} />
                    <span className="badge-row-copy">
                      <span className="run-name">{b.name}</span>
                      <span className="muted">{b.awarded} {b.awarded === 1 ? 'person has it' : 'people have it'}{b.programs ? ` · used in ${b.programs} ${b.programs === 1 ? 'program' : 'programs'}` : ''}{b.discount_pct > 0 ? ` · ${b.discount_pct}% off` : ''}</span>
                    </span>
                  </span>
                  <span className="chev" aria-hidden="true">›</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}

export function AdminBadgeDetail({ id }) {
  const [badge, setBadge] = useState(undefined);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [q, setQ] = useState('');
  const [found, setFound] = useState([]);
  const [note, setNote] = useState('');
  const [on, setOn] = useState(today());
  const [newPerson, setNewPerson] = useState(false);
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [needName, setNeedName] = useState(false);
  const [notice, setNotice] = useState('');
  const [takeAsk, setTakeAsk] = useState('');

  useEffect(() => { adminBadgeDetail(id).then(setBadge).catch((e) => setError(messageFor(e.code))); }, [id]);
  useEffect(() => {
    if (q.trim().length < 2) { setFound([]); return undefined; }
    const t = setTimeout(() => { adminFindMembers(q, id).then(setFound).catch(() => setFound([])); }, 250);
    return () => clearTimeout(t);
  }, [q, id]);

  async function give(args, who) {
    setBusy(args.memberId || 'phone'); setError(''); setNotice('');
    try {
      setBadge(await adminGiveBadge(id, { ...args, note, on }));
      setNotice(`${who} now has ${badge.name}.`);
      setFound((list) => list.map((m) => (m.member_id === args.memberId ? { ...m, has_badge: true } : m)));
      if (!args.memberId) { setPhone(''); setName(''); setNeedName(false); setNewPerson(false); }
    } catch (e) {
      if (e.code === 'name_needed') setNeedName(true);
      setError(messageFor(e.code));
    } finally { setBusy(''); }
  }
  async function take(m) {
    setBusy(m.member_id); setError(''); setNotice('');
    try { setBadge(await adminTakeBadge(id, m.member_id)); setTakeAsk(''); setNotice(`Took ${badge.name} back from ${m.name}.`); }
    catch (e) { setError(messageFor(e.code)); } finally { setBusy(''); }
  }

  if (!badge) {
    return (
      <main className="shell">
        <AdminBar back="admin/badges" label="‹ Badges" />
        {error ? <p className="error" role="alert">{error}</p> : <p className="muted">Loading…</p>}
      </main>
    );
  }
  const holders = badge.holders || [];
  return (
    <main className="shell">
      <AdminBar back="admin/badges" label="‹ Badges" />
      <div className="stack">
        <div className="badge-hero">
          <BadgeImg badge={badge} size={96} />
          <div>
            <h1 className="display">{badge.name}</h1>
            <p className="muted">{holders.length} {holders.length === 1 ? 'person has it' : 'people have it'}</p>
          </div>
        </div>
        {badge.programs.length > 0 && (
          <p className="hint">Given automatically for finishing: {badge.programs.map((p) => `${p.name}${p.classes ? ` (${p.classes} classes)` : ''}`).join(', ')}.</p>
        )}

        <BadgeDescription badge={badge} onChange={setBadge} />
        <BadgeDiscount badge={badge} onChange={setBadge} />

        <section className="builder" aria-labelledby="give-h">
          <h2 className="section-title" id="give-h">Give this badge</h2>
          <input className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a name or number" aria-label="Search members" />
          {q.trim().length >= 2 && found.length === 0 && <p className="muted small">Nobody found. Check the spelling, or add them by number below.</p>}
          {found.length > 0 && (
            <ul className="find-list">
              {found.map((m) => (
                <li key={m.member_id}>
                  <span className="find-copy">
                    <span>{m.name}{m.on_app && <span className="pill-mini">on app</span>}</span>
                    <span className="muted small">{fmtPhone(m.phone)}</span>
                  </span>
                  {m.has_badge
                    ? <span className="signed-tag">✓ Has it</span>
                    : <button className="btn small-btn" disabled={!!busy} onClick={() => give({ memberId: m.member_id }, m.name)}>{busy === m.member_id ? '…' : 'Give'}</button>}
                </li>
              ))}
            </ul>
          )}
          <div className="two">
            <label className="field">
              <span className="label">Earned on</span>
              <input className="input" type="date" value={on} max={today()} onChange={(e) => setOn(e.target.value)} />
            </label>
            <label className="field">
              <span className="label">Note</span>
              <input className="input" value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} placeholder="Sept batch" />
            </label>
          </div>
          <span className="hint">The date and note apply to everyone you give it to from this screen. The member sees the badge and date on their profile.</span>
          {!newPerson ? (
            <button type="button" className="link inline" onClick={() => setNewPerson(true)}>Not in the list? Add by number</button>
          ) : (
            <div className="stack tight add-att">
              <label className="field">
                <span className="label">Their number</span>
                <input className="input" type="tel" inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" />
              </label>
              {needName && (
                <label className="field">
                  <span className="label">Their name</span>
                  <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
                </label>
              )}
              <button className="btn" disabled={busy === 'phone'} onClick={() => {
                const p = normalisePhone(phone);
                if (!p) { setError(messageFor('invalid_phone')); return; }
                give({ phone: p, name }, name || fmtPhone(p));
              }}>{busy === 'phone' ? 'Giving…' : 'Give badge'}</button>
              <button type="button" className="link" onClick={() => { setNewPerson(false); setNeedName(false); setError(''); }}>Cancel</button>
            </div>
          )}
          {notice && !error && <p className="saved" role="status">{notice}</p>}
          {error && <p className="error" role="alert">{error}</p>}
        </section>

        <section aria-labelledby="holders-h">
          <h2 className="section-title" id="holders-h">Who has it · {holders.length}</h2>
          {holders.length === 0 && <p className="muted">Nobody yet.</p>}
          <ol className="su-list">
            {holders.map((m) => (
              <li key={m.member_id}>
                <div className="su-row">
                  <span>{m.name}</span>
                  {takeAsk === m.member_id ? (
                    <span className="att-right">
                      <button className="link inline danger-link" onClick={() => take(m)} disabled={busy === m.member_id}>Yes, take back</button>
                      <button className="link inline" onClick={() => setTakeAsk('')}>Keep</button>
                    </span>
                  ) : (
                    <button className="link inline" onClick={() => setTakeAsk(m.member_id)} aria-label={`Take back from ${m.name}`}>Take back</button>
                  )}
                </div>
                <span className="muted small">
                  {fmtPhone(m.phone)} · {dayMonth(m.on)} · {m.how === 'auto' ? `finished ${m.note || 'the program'}` : `given by you${m.note ? ` · ${m.note}` : ''}`}
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </main>
  );
}

// ---------- List ----------
export function AdminRuns() {
  const [runs, setRuns] = useState(undefined);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try { setRuns(await adminListRuns()); } catch (e) { setError(messageFor(e.code)); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const upcoming = (runs || []).filter((r) => !r.is_past).reverse();
  const past = (runs || []).filter((r) => r.is_past);

  return (
    <main className="shell">
      <AdminBar />
      <AdminTabs active="runs" />
      <div className="stack">
        <h1 className="display">Events</h1>
        <a className="btn" href={href('admin/run/new')}>Add an event</a>
        {error && <p className="error" role="alert">{error}</p>}
        {!error && runs === undefined && <p className="muted">Loading…</p>}
        {runs && (
          <>
            <AdminGroup title="Upcoming & running" runs={upcoming} empty="Nothing scheduled. Add the next one." />
            {past.length > 0 && <AdminGroup title="Past events" runs={past.slice(0, 20)} />}
          </>
        )}
      </div>
    </main>
  );
}

function AdminGroup({ title, runs, empty }) {
  return (
    <section aria-label={title}>
      <h2 className="section-title">{title}</h2>
      {runs.length === 0 && <p className="muted">{empty}</p>}
      <ul className="admin-list">
        {runs.map((r) => (
          <li key={r.id}>
            <a href={href(`admin/run/${r.id}`)}>
              <span>
                <span className="run-name">{r.name}</span>
                <span className="muted">
                  {[r.kind === 'program' ? `${r.check_in_live || r.is_past ? 'Started' : 'Starts'} ${runDate(r.date)}` : runDate(r.date),
                    r.kind === 'program' && r.classes ? `${r.classes} classes` : runTime(r.time), r.venue].filter(Boolean).join(' · ')}
                </span>
              </span>
              <span className="flags">
                {r.is_today && r.kind !== 'program' && !r.ended && <span className="today">Today</span>}
                {r.ended && <span className="flag flag-ended">Ended</span>}
                {r.published === false && <span className="flag flag-draft">Draft</span>}
                {r.kind === 'program' && r.started && !r.ended && <span className="flag flag-live">In progress</span>}
                {r.pb_run && <span className="flag flag-pb">PB run</span>}
                <span className="kind-tag">{KIND_LABEL[r.kind] || 'Run'}</span>
                {r.signup_count > 0 && <span className="count">{r.signup_count} signed up</span>}
                {r.pending_count > 0 && <span className="flag flag-pending">{r.pending_count} pending</span>}
                {r.attendees?.length > 0 && <span className="count">{r.kind === 'program' ? `${new Set(r.attendees.map((a) => a.member_id)).size} attending` : `${r.attendees.length} checked in`}</span>}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------- Add / edit ----------
const EMPTY = { kind: 'run', name: '', date: '', time: '06:00', venue: '', map_url: '', description: '', run_km: '5', poster_url: '',
  signup_enabled: true, signup_fields: [], capacity: '', price: '', payment_qr_url: '', upi_id: '', classes: '', badge_id: '', payment_mode: 'online', pay_at_venue: false, checkin_mode: 'venue_qr', published: true, discounts_allowed: true, class_dates: [], late_join: false, waiver_required: true, pb_run: false, difficulty: '', trek_km: '', theme: 'none', cause: '', amenities: [], route_points: [], donation_inr: '', slug: '' };
const CHECKIN = [['venue_qr', 'They scan the venue QR'], ['ticket', 'You scan their ticket'], ['both', 'Either']];
const KIND_LABEL = { run: 'Run', event: 'Event', trek: 'Trek', program: 'Program' };
const DIFFICULTY = [['easy', 'Easy'], ['moderate', 'Moderate'], ['hard', 'Hard'], ['extreme', 'Extreme']];
const KIND_HINT = {
  run: "Check-ins log km toward runners' totals and badges.",
  event: 'One-day workshops, socials, anything else. Check-in records attendance; no km.',
  trek: 'A day or weekend trek. Set a difficulty and distance so people know what they are signing up for. Attendance, no km on the board.',
  program: 'A course of classes, e.g. 4 weeks of Animal Flow. People check in at every class; finishing them all can earn a badge.',
};
const LAST_FIELDS = 'mvmnt.lastSignupFields';
const lastFields = () => { try { return JSON.parse(recall(LAST_FIELDS) || '[]').map((f) => ({ ...f, id: newId() })); } catch { return []; } };
const rupees = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const newId = () => `f_${Math.random().toString(36).slice(2, 10)}`;

export function AdminRunEdit({ id }) {
  const isNew = id === 'new';
  const [form, setForm] = useState(isNew ? { ...EMPTY, run_km: recall(LAST_KM) || '5', signup_fields: lastFields() } : null);
  const [saved, setSaved] = useState(null); // the run as stored (has the QR code)
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileRef = useRef(null);
  const payRef = useRef(null);
  const kind = form?.kind || 'run';
  const isEvent = kind !== 'run';
  const isProgram = kind === 'program';
  const noun = kind;
  const [endAsk, setEndAsk] = useState(false);
  const [publishAsk, setPublishAsk] = useState(false); // going live with test sign-ups present: clear or keep?
  const goingLive = !isNew && saved && saved.published === false && form?.published;

  useEffect(() => {
    if (isNew) { setForm({ ...EMPTY, run_km: recall(LAST_KM) || '5', signup_fields: lastFields() }); setSaved(null); setError(''); setNotice(''); return; } // fresh form when coming from an edit page
    adminListRuns()
      .then((all) => {
        const r = all.find((x) => x.id === id);
        if (!r) { setError(messageFor('run_not_found')); return; }
        setSaved(r);
        setForm({ ...EMPTY, ...Object.fromEntries(Object.keys(EMPTY).map((k) => [k, r[k] ?? ''])),
                  price: r.price ? String(r.price) : '', kind: r.kind || 'run',
                  classes: r.classes ? String(r.classes) : '', badge_id: r.badge_id || '', payment_mode: r.payment_mode || 'manual', pay_at_venue: !!r.pay_at_venue, checkin_mode: r.checkin_mode || 'venue_qr', published: r.published !== false, discounts_allowed: r.discounts_allowed !== false, class_dates: r.class_dates || [], late_join: !!r.late_join, waiver_required: r.waiver_required !== false, pb_run: !!r.pb_run, difficulty: r.difficulty || '', trek_km: r.trek_km ?? '', theme: r.theme || 'none', cause: r.cause || '', amenities: r.amenities || [], route_points: r.route_points || [], donation_inr: r.donation_inr ? String(r.donation_inr) : '', slug: r.slug || '' });
      })
      .catch((e) => setError(messageFor(e.code)));
  }, [id, isNew]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const donationMode = !!(form?.cause || '').trim() && !(Number(form?.price) > 0);
  // Sticky tabs on an existing event: Edit · Sign-ups · Check-in · More. Remembered per event for the session.
  const TAB_KEY = `mt.admin.tab.${id}`;
  const [tab, setTabState] = useState(() => { try { return sessionStorage.getItem(TAB_KEY) || 'edit'; } catch { return 'edit'; } });
  const setTab = (t) => { setTabState(t); try { sessionStorage.setItem(TAB_KEY, t); } catch { /* fine */ } window.scrollTo({ top: 0 }); };
  const isProgramForm = form?.kind === 'program';
  const jumps = form ? [
    ['basics-h', 'Basics'], ...(!isProgramForm ? [['route-h', 'Route']] : []), ['amen-h', 'Included'], ['look-h', 'Look'],
    ...(isProgramForm ? [['prog-h', 'Program']] : []), ['b-title', 'Form'], ['ci-h', 'Check-in'], ['pay-h', 'Payment'], ['vis-h', 'Visibility'],
  ] : [];

  async function pickPoster(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(''); setBusy('poster');
    try {
      const url = await uploadPoster(file);
      setForm((f) => ({ ...f, poster_url: url }));
    } catch (err) {
      setError(messageFor(err.code));
    } finally {
      setBusy('');
    }
  }

  async function pickPayQr(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(''); setBusy('payqr');
    try { const url = await uploadPoster(file); setForm((f) => ({ ...f, payment_qr_url: url })); }
    catch (err) { setError(messageFor(err.code)); }
    finally { setBusy(''); }
  }

  async function save(e, keepTests) {
    e?.preventDefault?.();
    if (goingLive && saved.test_count > 0 && keepTests === undefined) { setPublishAsk(true); return; }
    setPublishAsk(false);
    setError(''); setNotice(''); setBusy('save');
    try {
      const r = await adminSaveRun({ ...form, id: isNew ? null : id, keep_tests: !!keepTests });
      if (r.run_km) remember(LAST_KM, String(r.run_km));
      remember(LAST_FIELDS, JSON.stringify(r.signup_fields || []));
      setForm((f) => ({ ...f, signup_fields: r.signup_fields || [] }));
      setSaved(r);
      if (isNew) { go(`admin/run/${r.id}`); }
      setNotice(r.published === false ? 'Saved as a draft. Only people with the link can open it.' : 'Saved. Members can see it now.');
    } catch (err) {
      setError(messageFor(err.code));
    } finally {
      setBusy('');
    }
  }

  async function endIt(end) {
    setBusy('end'); setError('');
    try { setSaved(await adminEndEvent(id, end)); setEndAsk(false); setNotice(end ? 'Ended. It now shows under Past events.' : 'Reopened.'); }
    catch (err) { setError(messageFor(err.code)); }
    finally { setBusy(''); }
  }

  async function clearTests() {
    setBusy('tests'); setError('');
    try { setSaved(await adminClearTests(id)); setNotice('Test sign-ups cleared.'); }
    catch (err) { setError(messageFor(err.code)); }
    finally { setBusy(''); }
  }

  async function remove() {
    setBusy('delete');
    try { await adminDeleteRun(id); go('admin'); } catch (err) { setError(messageFor(err.code)); setBusy(''); }
  }

  if (!form) {
    return (
      <main className="shell">
        <AdminBar back="admin" label="‹ Events" />
        {error ? <p className="error" role="alert">{error}</p> : <p className="muted">Loading…</p>}
      </main>
    );
  }

  const todayLive = saved && !saved.ended && (saved.kind === 'program' ? saved.class_today : saved.is_today);
  return (
    <main className="shell admin-event">
      <AdminBar back="admin" label="‹ Events" />
      {!isNew && saved && (
        <nav className="atabs" role="tablist" aria-label="Event sections">
          {[['edit', 'Edit'], ['signups', `Sign-ups${saved.signup_count ? ` · ${saved.signup_count}` : ''}`], ['checkin', `Check-in${(saved.attendees || []).length ? ` · ${(saved.attendees || []).length}` : ''}`], ['tools', `Tools${saved.tool && saved.tool !== 'none' ? ' · 1' : ''}`], ['more', 'More']].map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} className={`atab${tab === k ? ' on' : ''}${k === 'checkin' && todayLive ? ' live' : ''}`} onClick={() => setTab(k)}>{label}</button>
          ))}
        </nav>
      )}
      <form className="stack" onSubmit={save} noValidate hidden={!isNew && tab !== 'edit'}>
        {!isNew && <JumpBar items={jumps} />}
        <div className="title-row" id="basics-h">
          <h1 className="display">{isNew ? `New ${noun}` : `Edit ${noun}`}</h1>
          {!isNew && saved && <ShareButton run={saved} />}
        </div>
        {!isNew && saved && !saved.ended && (saved.kind === 'program' ? saved.class_today : saved.is_today) && (
          <a className="jump-today" href="#att-title" onClick={(e) => { e.preventDefault(); setTab('checkin'); }}>
            <strong>{saved.kind === 'program' ? 'Class today' : 'Today'}</strong> · {(saved.signups || []).length} signed up, {(saved.attendees || []).filter((x) => x.date === (saved.kind === 'program' ? new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10) : saved.date)).length} checked in · Jump to check-in ↓
          </a>
        )}

        <label className="field type-pick">
          <span className="label">What is it?</span>
          <select className="input" value={kind} onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value }))} aria-label="Type of event">
            {Object.entries(KIND_LABEL).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
          <span className="hint">{KIND_HINT[kind]}</span>
        </label>
        {kind === 'trek' && (
          <div className="two-col">
            <label className="field">
              <span className="label">Difficulty</span>
              <select className="input" value={form.difficulty || ''} onChange={set('difficulty')} aria-label="Difficulty">
                <option value="">Not set</option>
                {DIFFICULTY.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            <label className="field">
              <span className="label">Distance (km) <span className="muted">(optional)</span></span>
              <input className="input" inputMode="decimal" value={form.trek_km ?? ''} placeholder="12"
                     onChange={(e) => setForm((f) => ({ ...f, trek_km: e.target.value.replace(/[^0-9.]/g, '').slice(0, 5) }))} />
            </label>
          </div>
        )}

        <div className="field">
          <span className="label">Poster</span>
          <button type="button" className={`poster-pick${form.poster_url ? ' has' : ''}`}
                  onClick={() => fileRef.current?.click()} disabled={busy === 'poster'}>
            {form.poster_url
              ? <img src={form.poster_url} alt="Poster" />
              : <span>{busy === 'poster' ? 'Uploading…' : 'Add a poster or photo'}</span>}
          </button>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={pickPoster} />
          {form.poster_url && (
            <div className="row">
              <button type="button" className="link inline" onClick={() => fileRef.current?.click()}>
                {busy === 'poster' ? 'Uploading…' : 'Change poster'}
              </button>
              <button type="button" className="link inline" onClick={() => setForm((f) => ({ ...f, poster_url: '' }))}>
                Remove
              </button>
            </div>
          )}
        </div>

        <Field label="Title" required>
          <input className="input" value={form.name} onChange={set('name')} placeholder={isProgram ? 'Animal Flow Level 1 · 4 weeks' : kind === 'trek' ? 'Siruvani Trek' : isEvent ? 'Mudgar Workshop' : 'Saturday 5K'} required />
        </Field>
        <Field label="Short link" hint={isNew ? 'Made from the title when you save. You can change it afterwards.' : saved?.published === false ? 'Works once the event is published. Until then share the preview link below.' : 'Letters, numbers and dashes. This is the link to share.'}>
          <div className="slug-row">
            <span className="slug-prefix">mvmnttribe.com/</span>
            <input className="input" value={form.slug || ''} onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+/, '').slice(0, 40) }))} placeholder={isNew ? 'auto' : 'santa-run'} aria-label="Short link" />
            {!isNew && saved?.slug && saved.slug === form.slug && saved.published !== false && <CopyLink url={`${window.location.origin}/${saved.slug}`} />}
          </div>
        </Field>
        <div className="two">
          <Field label={isProgram ? 'First class' : 'Date'} required>
            <input className="input" type="date" value={form.date} onChange={set('date')} required />
          </Field>
          <Field label="Start time">
            <input className="input" type="time" value={form.time} onChange={set('time')} />
          </Field>
        </div>
        <Field label="Venue">
          <input className="input" value={form.venue} onChange={set('venue')} placeholder="Race Course, Coimbatore" />
        </Field>
        <Field label="Location link" hint="Paste the Google Maps share link.">
          <input className="input" type="url" inputMode="url" value={form.map_url} onChange={set('map_url')} placeholder="https://maps.app.goo.gl/…" />
        </Field>
        <Field label="Details" hint={isEvent ? 'Optional: what happens, who it is for, what to bring.' : 'Optional: route, distance, what to bring.'}>
          <textarea className="input area" rows={3} value={form.description} onChange={set('description')} />
        </Field>
        {!isProgram && <RouteSection point={(form.route_points || [])[0] || null} onChange={(pt) => setForm((f) => ({ ...f, route_points: pt ? [pt] : [] }))} />}

        <section className="builder" aria-labelledby="amen-h">
          <h2 className="section-title" id="amen-h">What's included</h2>
          <p className="hint">Tick what people get on the day. Shows as an "Included" list on the event page.</p>
          <div className="amen-grid" role="group" aria-label="Amenities">
            {AMENITIES.map((a) => {
              const on = (form.amenities || []).includes(a.key);
              return (
                <button type="button" key={a.key} className={`amen-chip${on ? ' on' : ''}`} aria-pressed={on}
                        onClick={() => setForm((f) => ({ ...f, amenities: on ? f.amenities.filter((k) => k !== a.key) : [...(f.amenities || []), a.key] }))}>
                  {a.icon}<span>{a.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="builder" aria-labelledby="look-h">
          <h2 className="section-title" id="look-h">Look & feel</h2>
          <Field label="Theme" hint={form.theme === 'christmas' ? 'Snow falls over the event page and the header gets a festive tag.' : 'Plain, like every other event.'}>
            <select className="input" value={form.theme || 'none'} onChange={set('theme')} aria-label="Theme">
              <option value="none">Default</option>
              <option value="christmas">Christmas · snow</option>
            </select>
          </Field>
          <Field label="Sign-up for a cause" hint={Number(form.price) > 0
              ? 'Optional. On a priced event this turns the sign-up button green with a shine and puts this line under it.'
              : 'Optional. On a free event people get two buttons: plain “Sign up”, and a green “Sign up & donate” that shows your UPI QR after they sign up. Donors get a green ticket.'}>
            <input className="input" value={form.cause || ''} onChange={set('cause')} maxLength={140} placeholder="Every rupee goes towards planting trees" />
          </Field>
          {donationMode && (
            <>
              <Field label="Suggested donation (₹)" hint="Optional. Pre-fills the UPI amount and the Confirm button in your sign-up list. People can still give any amount.">
                <input className="input" inputMode="numeric" value={form.donation_inr ?? ''} placeholder="Any amount"
                       onChange={(e) => setForm((f) => ({ ...f, donation_inr: e.target.value.replace(/\D/g, '').slice(0, 6) }))} />
              </Field>
              {!(form.payment_qr_url || form.upi_id) && <p className="hint warn">Add your UPI QR or UPI ID under Payment below, or the donate button won't appear.</p>}
            </>
          )}
        </section>

        {isProgram && (
          <section className="builder" aria-labelledby="prog-h">
            <h2 className="section-title" id="prog-h">Program</h2>
            <ClassDates dates={form.class_dates || []} start={form.date} onChange={(d) => setForm((f) => ({ ...f, class_dates: d, classes: d.length ? String(d.length) : f.classes }))} />
            <Field label="Number of classes" required hint={(form.class_dates || []).length ? 'Set by the class dates above.' : 'How many times people check in to complete it, e.g. 4 for a once-a-week, 4-week program. One check-in per person per day, any day from the start date.'}>
              <input className="input" inputMode="numeric" value={form.classes ?? ''} placeholder="4" disabled={(form.class_dates || []).length > 0}
                     onChange={(e) => setForm((f) => ({ ...f, classes: e.target.value.replace(/\D/g, '').slice(0, 3) }))} />
            </Field>
            <label className="toggle-row">
              <input type="checkbox" checked={!!form.late_join} onChange={(e) => setForm((f) => ({ ...f, late_join: e.target.checked }))} />
              <span>
                <strong>Allow joining after it starts</strong>
                <small>Off: sign-ups close automatically once the first class date arrives (you can still add people by number). On: people can sign up mid-way.</small>
              </span>
            </label>
            <BadgePicker value={form.badge_id} classes={form.classes} onChange={(v) => setForm((f) => ({ ...f, badge_id: v }))} />
          </section>
        )}

        <SignupBuilder form={form} setForm={setForm} hasSignups={(saved?.signup_count || 0) > 0} />

        <fieldset className="field type-pick" id="ci-h">
          <legend className="label">How do people check in?</legend>
          <div className="seg three-seg checkin-seg" role="radiogroup">
            {CHECKIN.map(([v, l]) => (
              <button key={v} type="button" role="radio" aria-checked={form.checkin_mode === v} className={form.checkin_mode === v ? 'on' : ''}
                      onClick={() => setForm((f) => ({ ...f, checkin_mode: v }))}>{l}</button>
            ))}
          </div>
          <span className="hint">{form.checkin_mode === 'ticket'
            ? 'Everyone who signs up gets a ticket with a QR. At the door you tap Scan tickets and point your camera at each one. No venue QR needed.'
            : form.checkin_mode === 'both' ? 'You can scan tickets at the door, and people can also scan the venue QR themselves.'
            : 'You print the venue QR; people open the app and scan it to check in.'}</span>
        </fieldset>

        {!isEvent && (
          <Field label="Distance (km)" hint="What a QR check-in logs by default. Runners can change it if they ran more or less.">
            <input className="input" inputMode="decimal" value={form.run_km ?? ''} placeholder="5"
                   onChange={(e) => setForm((f) => ({ ...f, run_km: e.target.value.replace(/[^0-9.]/g, '').slice(0, 5) }))} />
          </Field>
        )}
        {form.kind === 'run' && (
          <label className="toggle-row">
            <input type="checkbox" checked={!!form.pb_run} onChange={(e) => setForm((f) => ({ ...f, pb_run: e.target.checked }))} />
            <span>
              <strong>Personal best run</strong>
              <small>Runners can enter their finish time when they scan in. A 5 km time that beats their record becomes their 5K PB on their profile. Other runs don't ask for a time.</small>
            </span>
          </label>
        )}

        <section className="builder" aria-labelledby="pay-h">
          <h2 className="section-title" id="pay-h">Payment</h2>
          <Field label="Price (₹)" hint="Leave empty for free. When there's a price, people see the payment QR after signing up.">
            <input className="input" inputMode="numeric" value={form.price ?? ''} placeholder="Free"
                   onChange={(e) => setForm((f) => ({ ...f, price: e.target.value.replace(/\D/g, '').slice(0, 6) }))} />
          </Field>
          {Number(form.price) > 0 && (
            <fieldset className="field type-pick">
              <legend className="label">How do people pay?</legend>
              <div className="seg two-seg" role="radiogroup">
                <button type="button" role="radio" aria-checked={form.payment_mode === 'online'} className={form.payment_mode === 'online' ? 'on' : ''}
                        onClick={() => setForm((f) => ({ ...f, payment_mode: 'online' }))}>In the app</button>
                <button type="button" role="radio" aria-checked={form.payment_mode !== 'online'} className={form.payment_mode !== 'online' ? 'on' : ''}
                        onClick={() => setForm((f) => ({ ...f, payment_mode: 'manual' }))}>UPI QR</button>
              </div>
              <span className="hint">{form.payment_mode === 'online'
                ? 'Razorpay: UPI, cards, netbanking. The spot is booked only when the payment goes through. Razorpay keeps about 2.36%.'
                : 'People sign up, pay your UPI QR and tap "I\'ve paid"; you mark each one paid. No fees.'}</span>
            </fieldset>
          )}
          {Number(form.price) > 0 && form.payment_mode === 'online' && (
            <label className="toggle-row">
              <input type="checkbox" checked={!!form.pay_at_venue} onChange={(e) => setForm((f) => ({ ...f, pay_at_venue: e.target.checked }))} />
              <span>
                <strong>Allow pay at the venue</strong>
                <small>Adds a second button: "Sign up, pay at the venue". Those people hold a spot and show as "Pay at venue" until you mark them paid.</small>
              </span>
            </label>
          )}
          {Number(form.price) > 0 && (
            <label className="toggle-row disc-toggle">
              <input type="checkbox" checked={!!form.discounts_allowed} onChange={(e) => setForm((f) => ({ ...f, discounts_allowed: e.target.checked }))} />
              <span>
                <strong>Badge discounts apply</strong>
                <small>Members with a badge that carries a discount can use it here (one per booking). Set the percentages under Badges. Switch off for events run at cost.</small>
              </span>
            </label>
          )}
          {((Number(form.price) > 0 && form.payment_mode !== 'online') || donationMode) && (
            <>
              {donationMode && <p className="hint">Free event with a cause: this QR and UPI ID are what donors see.</p>}
              <div className="field">
                <span className="label">{donationMode ? 'Donation QR' : 'Payment QR'}</span>
                <button type="button" className={`poster-pick qr-pick${form.payment_qr_url ? ' has' : ''}`}
                        onClick={() => payRef.current?.click()} disabled={busy === 'payqr'}>
                  {form.payment_qr_url
                    ? <img src={form.payment_qr_url} alt="Payment QR" />
                    : <span>{busy === 'payqr' ? 'Uploading…' : 'Add your UPI QR image'}</span>}
                </button>
                <input ref={payRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={pickPayQr} />
                {form.payment_qr_url && (
                  <div className="row">
                    <button type="button" className="link inline" onClick={() => payRef.current?.click()}>Change QR</button>
                    <button type="button" className="link inline" onClick={() => setForm((f) => ({ ...f, payment_qr_url: '' }))}>Remove</button>
                  </div>
                )}
              </div>
              <Field label="UPI ID" hint="Recommended. People view the QR on their own phone, so they can't scan it; this gives them a Pay with UPI app button.">
                <input className="input" value={form.upi_id ?? ''} onChange={set('upi_id')} placeholder="mvmnttribe@okhdfc" autoCapitalize="off" autoCorrect="off" />
              </Field>
            </>
          )}
        </section>

        <label className="toggle-row">
          <input type="checkbox" checked={!!form.waiver_required} onChange={(e) => setForm((f) => ({ ...f, waiver_required: e.target.checked }))} />
          <span>
            <strong>Requires agreeing to the participation terms</strong>
            <small>People tick the terms once (at sign-up or first check-in); they're asked again only if you change the text under Admin → Terms. Switch off for a purely social event.</small>
          </span>
        </label>

        <section className="builder" aria-labelledby="vis-h">
          <h2 className="section-title" id="vis-h">Visibility</h2>
          <label className="toggle-row live-toggle">
            <input type="checkbox" checked={!!form.published} onChange={(e) => { setForm((f) => ({ ...f, published: e.target.checked })); setPublishAsk(false); }} />
            <span>
              <strong>{form.published ? 'Active · live for members' : 'Draft · hidden from members'}</strong>
              <small>{form.published
                ? 'Listed under Events and on the home page. Switch off to take it down without deleting it.'
                : 'Not listed anywhere, but anyone with the link can open it, sign up, pay (a test payment, no money moves) and be checked in. Those are test entries: they don\'t count for km or badges and are cleared when you go live.'}</small>
            </span>
          </label>
          {!form.published && !isNew && saved && (
            <div className="stack tight preview-box">
              <span className="label">Preview link</span>
              <ShareButton run={saved} label="Share preview link" />
              {saved.test_count > 0 && (
                <p className="muted small">{saved.test_count} test {saved.test_count === 1 ? 'entry' : 'entries'} so far.{' '}
                  <button type="button" className="link inline" onClick={clearTests} disabled={busy === 'tests'}>{busy === 'tests' ? 'Clearing…' : 'Clear them'}</button>
                </p>
              )}
            </div>
          )}
        </section>

        {error && <p className="error" role="alert">{error}</p>}
        {notice && !error && <p className="saved" role="status">{notice}</p>}
        {publishAsk ? (
          <div className="stack tight publish-ask" role="group" aria-label="Going live">
            <p className="muted">Going live. There {saved.test_count === 1 ? 'is 1 test entry' : `are ${saved.test_count} test entries`} on this {noun}. Clear them so it starts clean?</p>
            <button className="btn" type="button" onClick={(e) => save(e, false)} disabled={!!busy}>{busy === 'save' ? 'Saving…' : 'Clear tests & go live'}</button>
            <button className="btn ghost" type="button" onClick={(e) => save(e, true)} disabled={!!busy}>Keep them as real sign-ups</button>
            <button className="link" type="button" onClick={() => setPublishAsk(false)}>Cancel</button>
          </div>
        ) : (
          <button className="btn" type="submit" disabled={!!busy}>
            {busy === 'save' ? 'Saving…' : isNew ? (form.published ? `Publish ${noun}` : 'Save draft') : goingLive ? 'Save & go live' : 'Save changes'}
          </button>
        )}
      </form>

      {!isNew && saved && tab === 'checkin' && <Attendance run={saved} onChange={setSaved} />}
      {!isNew && saved && tab === 'signups' && <Signups run={saved} onChange={setSaved} />}
      {!isNew && saved && tab === 'checkin' && !saved.ended && saved.checkin_mode !== 'venue_qr' && (
        <section className="qr-card" aria-labelledby="scan-h">
          <h2 className="section-title" id="scan-h">Scan tickets</h2>
          <p className="muted">At the door, point your camera at each person's ticket QR. It checks them in and tells you if money is due.</p>
          <a className="btn" href={href(`admin/scan?e=${saved.id}`)}>Scan tickets</a>
        </section>
      )}
      {!isNew && saved && tab === 'checkin' && !saved.ended && saved.checkin_mode !== 'ticket' && <VenueQr run={saved} onChange={setSaved} />}

      {!isNew && saved && tab === 'tools' && <ToolsTab run={saved} onChange={setSaved} />}

      {!isNew && saved && tab === 'more' && (
        <section className="end-zone" aria-labelledby="end-h">
          <h2 className="section-title" id="end-h">{saved.ended ? 'Ended' : `End this ${noun}`}</h2>
          {saved.ended ? (
            <>
              <p className="muted">Ended on {runDate(saved.ended_on)}. It shows under Past events, with no Sign up or Check in buttons.</p>
              <button className="btn ghost" onClick={() => endIt(false)} disabled={busy === 'end'}>{busy === 'end' ? 'Working…' : 'Reopen it'}</button>
            </>
          ) : !endAsk ? (
            <>
              <p className="muted">{isProgram ? 'When the last class is done, end the program.' : 'Once it’s over, end it.'} It moves to Past events and sign-ups and check-ins close.{isProgram ? ' Badges already earned stay.' : ''}</p>
              <button className="btn ghost" onClick={() => setEndAsk(true)}>End {noun}</button>
            </>
          ) : (
            <div className="stack">
              <p className="muted">End “{form.name}” now? You can reopen it later if you need to.</p>
              <button className="btn" onClick={() => endIt(true)} disabled={busy === 'end'}>{busy === 'end' ? 'Ending…' : `Yes, end the ${noun}`}</button>
              <button className="btn ghost" onClick={() => setEndAsk(false)}>Not yet</button>
            </div>
          )}
        </section>
      )}

      {!isNew && tab === 'more' && (
        <section className="danger-zone">
          {!confirmDelete ? (
            <button className="link" onClick={() => setConfirmDelete(true)}>Delete this {noun}</button>
          ) : (
            <div className="stack">
              <p className="muted">Remove “{form.name}” from the app? Members won't see it any more.</p>
              <button className="btn danger" onClick={remove} disabled={busy === 'delete'}>
                {busy === 'delete' ? 'Deleting…' : 'Yes, delete it'}
              </button>
              <button className="btn ghost" onClick={() => setConfirmDelete(false)}>Keep it</button>
            </div>
          )}
        </section>
      )}
    </main>
  );
}

function Field({ label, hint, required, children }) {
  return (
    <label className="field">
      <span className="label">{label}{required && <span className="req"> *</span>}</span>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

// ---------- Badge picker (badges are saved and reusable) ----------
function NewBadgeForm({ onSaved, onCancel }) {
  const [name, setName] = useState('');
  const [img, setImg] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const fileRef = useRef(null);
  async function pick(e) {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    setBusy('img'); setError('');
    try { setImg(await uploadBadgeImage(file)); } catch (err) { setError(messageFor(err.code)); } finally { setBusy(''); }
  }
  async function save() {
    setBusy('save'); setError('');
    try { onSaved(await adminSaveBadge({ name, image_url: img })); }
    catch (err) { setError(messageFor(err.code)); } finally { setBusy(''); }
  }
  return (
    <div className="new-badge stack tight">
      <div className="new-badge-row">
        <button type="button" className={`badge-drop${img ? ' has' : ''}`} onClick={() => fileRef.current?.click()} disabled={busy === 'img'} aria-label="Badge image">
          {img ? <img src={img} alt="New badge" /> : <span>{busy === 'img' ? 'Uploading…' : 'Add image'}</span>}
        </button>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={pick} />
        <label className="field grow">
          <span className="label">Badge name</span>
          <input className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Animal Flow · Level 1" />
        </label>
      </div>
      <span className="hint">A square PNG with a transparent background looks best. Saved badges can be reused for later programs.</span>
      <button type="button" className="btn" onClick={save} disabled={!!busy}>{busy === 'save' ? 'Saving…' : 'Save badge'}</button>
      <button type="button" className="link" onClick={onCancel}>Cancel</button>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

function BadgePicker({ value, classes, onChange }) {
  const [badges, setBadges] = useState(undefined);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { adminListBadges().then(setBadges).catch((e) => { setBadges([]); setError(messageFor(e.code)); }); }, []);

  const chosen = (badges || []).find((b) => b.id === value);
  return (
    <div className="field">
      <span className="label">Badge for finishing</span>
      <span className="hint">
        {chosen
          ? `Given automatically to anyone who checks in to all ${classes || 'the'} classes.`
          : 'Optional. Pick a saved badge or add a new one. It’s given automatically to everyone who completes every class.'}
      </span>
      {badges === undefined && <p className="muted">Loading badges…</p>}
      {badges && (
        <div className="badge-pick" role="radiogroup" aria-label="Badge">
          <button type="button" role="radio" aria-checked={!value} className={`badge-opt${!value ? ' on' : ''}`} onClick={() => onChange('')}>
            <span className="badge-img none"><span>—</span></span>
            <span className="badge-opt-name">No badge</span>
          </button>
          {badges.map((b) => (
            <button type="button" role="radio" key={b.id} aria-checked={value === b.id} className={`badge-opt${value === b.id ? ' on' : ''}`} onClick={() => onChange(b.id)}>
              <BadgeImg badge={b} size={56} />
              <span className="badge-opt-name">{b.name}</span>
              {b.awarded > 0 && <span className="muted small">{b.awarded} earned</span>}
            </button>
          ))}
        </div>
      )}
      {!adding ? (
        <button type="button" className="btn ghost" onClick={() => setAdding(true)}>+ New badge</button>
      ) : (
        <NewBadgeForm onCancel={() => setAdding(false)}
                      onSaved={(b) => { setBadges((list) => [b, ...(list || [])]); onChange(b.id); setAdding(false); }} />
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

// ---------- Sign-up form builder ----------
const TYPES = [
  ['text', 'Short answer'],
  ['long_text', 'Paragraph'],
  ['number', 'Number'],
  ['choice', 'Single choice'],
  ['checkboxes', 'Checkboxes'],
  ['yes_no', 'Yes / No'],
  ['file', 'File upload'],
];

function SignupBuilder({ form, setForm, hasSignups }) {
  const fields = form.signup_fields || [];
  const setFields = (fn) => setForm((f) => ({ ...f, signup_fields: fn(f.signup_fields || []) }));
  const update = (i, patch) => setFields((fs) => fs.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const move = (i, d) => setFields((fs) => {
    const a = [...fs]; const j = i + d;
    if (j < 0 || j >= a.length) return a;
    [a[i], a[j]] = [a[j], a[i]]; return a;
  });

  return (
    <section className="builder" aria-labelledby="b-title">
      <div className="builder-head">
        <h2 className="section-title" id="b-title">Sign-up form</h2>
        <label className="toggle">
          <input type="checkbox" checked={!!form.signup_enabled}
                 onChange={(e) => setForm((f) => ({ ...f, signup_enabled: e.target.checked }))} />
          <span>{form.signup_enabled ? 'Open' : 'Closed'}</span>
        </label>
      </div>
      {form.signup_enabled ? (
        <>
          <p className="hint">Runners log in to sign up, so their <strong>name and number</strong> come with every sign-up. Add anything else you need below.</p>
          <label className="field">
            <span className="label">Spots</span>
            <input className="input" inputMode="numeric" value={form.capacity ?? ''} placeholder="No limit"
                   onChange={(e) => setForm((f) => ({ ...f, capacity: e.target.value.replace(/\D/g, '').slice(0, 4) }))} />
            <span className="hint">Sign-ups stop when it's full. Leave empty for no limit.</span>
          </label>

          {fields.map((q, i) => (
            <div className="q-card" key={q.id}>
              <div className="q-top">
                <span className="q-num">Q{i + 1}</span>
                <span className="q-tools">
                  <button type="button" className="icon-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">↑</button>
                  <button type="button" className="icon-btn" onClick={() => move(i, 1)} disabled={i === fields.length - 1} aria-label="Move down">↓</button>
                  <button type="button" className="icon-btn" onClick={() => setFields((fs) => fs.filter((_, k) => k !== i))} aria-label="Remove question">✕</button>
                </span>
              </div>
              <input className="input" value={q.label} placeholder="Question, e.g. T-shirt size"
                     onChange={(e) => update(i, { label: e.target.value })} aria-label={`Question ${i + 1}`} />
              <div className="q-row">
                <select className="input" value={q.type} onChange={(e) => update(i, { type: e.target.value })} aria-label="Answer type">
                  {TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
                <label className="check">
                  <input type="checkbox" checked={!!q.required} onChange={(e) => update(i, { required: e.target.checked })} />
                  <span>Required</span>
                </label>
              </div>
              {q.type === 'file' && <span className="hint">People upload a photo or PDF (up to 10 MB). Only you can open the files, from the sign-up list.</span>}
              {(q.type === 'choice' || q.type === 'checkboxes') && (
                <label className="field">
                  <span className="hint">Options, one per line · {q.type === 'checkboxes' ? 'runners can tick several' : 'runners pick one'}</span>
                  <textarea className="input area" rows={3} value={(q.options || []).join('\n')}
                            placeholder={'S\nM\nL'}
                            onChange={(e) => update(i, { options: e.target.value.split('\n') })} />
                </label>
              )}
            </div>
          ))}
          <button type="button" className="btn ghost" onClick={() => setFields((fs) => [...fs, { id: newId(), label: '', type: 'text', required: false, options: [] }])}>
            + Add a question
          </button>
          {hasSignups && fields.length > 0 && (
            <p className="hint">People have already signed up. If you add a required question now, they won't be asked again; their earlier answers stay.</p>
          )}
        </>
      ) : (
        <p className="hint">The Sign up button is hidden. People already signed up stay signed up.</p>
      )}
    </section>
  );
}

// ---------- Who ran ----------
const today = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10); // IST

function Attendance({ run, onChange }) {
  if (run.kind === 'program') return <ProgramAttendance run={run} onChange={onChange} />;
  return <DayAttendance run={run} onChange={onChange} />;
}

function AddAttendee({ run, onChange, withDate = false }) {
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [km, setKm] = useState('');
  const [timeTxt, setTimeTxt] = useState('');
  const [date, setDate] = useState(today());
  const [needName, setNeedName] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  async function add(e) {
    e.preventDefault();
    const p = normalisePhone(phone);
    if (!p) { setError(messageFor('invalid_phone')); return; }
    setBusy(true); setError('');
    try {
      const secs = parseTime(timeTxt);
      if (Number.isNaN(secs)) { setError(messageFor('bad_time')); setBusy(false); return; }
      onChange(await adminAddAttendee(run.id, p, km ? Number(km) : null, name, withDate ? date : null, secs));
      setPhone(''); setName(''); setKm(''); setNeedName(false); setOpen(false);
    } catch (err) {
      if (err.code === 'name_needed') setNeedName(true);
      setError(messageFor(err.code));
    } finally { setBusy(false); }
  }
  if (!open) return <button className="btn ghost" onClick={() => setOpen(true)}>+ Add someone who couldn't scan</button>;
  return (
    <form className="stack add-att" onSubmit={add} noValidate>
      <label className="field">
        <span className="label">Their number</span>
        <input className="input" type="tel" inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" />
      </label>
      {needName && (
        <label className="field">
          <span className="label">Their name</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
      )}
      {withDate && (
        <label className="field">
          <span className="label">Class date</span>
          <input className="input" type="date" value={date} min={run.date} max={today()} onChange={(e) => setDate(e.target.value)} />
        </label>
      )}
      {run.kind === 'run' && (
        <label className="field">
          <span className="label">Their time <span className="muted">(optional, mm:ss)</span></span>
          <input className="input" inputMode="numeric" value={timeTxt} onChange={(e) => setTimeTxt(e.target.value.replace(/[^0-9:]/g, '').slice(0, 8))} placeholder="28:30" />
        </label>
      )}
      {run.kind === 'run' && (
        <label className="field">
          <span className="label">Distance (km)</span>
          <input className="input" inputMode="decimal" value={km} placeholder={String(run.run_km ?? 5)}
                 onChange={(e) => setKm(e.target.value.replace(/[^0-9.]/g, '').slice(0, 5))} />
        </label>
      )}
      <button className="btn" type="submit" disabled={busy}>{busy ? 'Adding…' : 'Check them in'}</button>
      <button type="button" className="link" onClick={() => { setOpen(false); setError(''); setNeedName(false); }}>Cancel</button>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}

function ProgramAttendance({ run, onChange }) {
  const list = run.attendees || [];
  const total = Number(run.classes || 0);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const people = Object.values(list.reduce((acc, a) => {
    const p = acc[a.member_id] || (acc[a.member_id] = { member_id: a.member_id, name: a.name, phone: a.phone, dates: [], badge: a.badge });
    p.dates.push(a.date); return acc;
  }, {})).map((p) => ({ ...p, dates: [...p.dates].sort() })).sort((x, y) => y.dates.length - x.dates.length || x.name.localeCompare(y.name));
  const byDay = Object.entries(list.reduce((acc, a) => ({ ...acc, [a.date]: (acc[a.date] || 0) + 1 }), {})).sort();
  const finished = total ? people.filter((p) => p.dates.length >= total).length : 0;

  async function remove(m, d) {
    setBusy(`${m}-${d}`); setError('');
    try { onChange(await adminRemoveAttendee(run.id, m, d)); } catch (err) { setError(messageFor(err.code)); } finally { setBusy(''); }
  }

  return (
    <section className="signups" aria-labelledby="att-title">
      <h2 className="section-title" id="att-title">Attendance · {people.length} {people.length === 1 ? 'person' : 'people'}</h2>
      {byDay.length > 0 && (
        <p className="hint">
          {byDay.length} {byDay.length === 1 ? 'class' : 'classes'} so far: {byDay.map(([d, n]) => `${dayMonth(d)} (${n})`).join(', ')}.
          {total ? ` ${finished} finished all ${total}.` : ''}
        </p>
      )}
      {people.length === 0 && <p className="muted">{run.check_in_live ? 'Nobody has checked in yet.' : 'Check-ins open at the first class.'}</p>}
      {people.length > 0 && (
        <ol className="su-list">
          {people.map((p) => (
            <li key={p.member_id}>
              <div className="su-row">
                <span>{p.name}{p.badge && <span className="pill-mini badge-pill">badge ✓</span>}</span>
                <strong className="tabular">{total ? `${Math.min(p.dates.length, total)}/${total}` : p.dates.length}</strong>
              </div>
              <span className="muted small">{p.phone}</span>
              <div className="date-chips">
                {p.dates.map((d) => (
                  <span key={d} className="date-chip">
                    {dayMonth(d)}
                    <button className="chip-x" onClick={() => remove(p.member_id, d)} disabled={busy === `${p.member_id}-${d}`}
                            aria-label={`Remove ${p.name}'s check-in on ${dayMonth(d)}`}>×</button>
                  </span>
                ))}
              </div>
            </li>
          ))}
        </ol>
      )}
      {!run.ended && <QuickCheckIn run={run} onChange={onChange} />}
      {!run.ended && <AddAttendee run={run} onChange={onChange} withDate />}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}

// One-tap check-in from the sign-up list: no numbers to type. Programs check in for today; runs/events for the event day.
function QuickCheckIn({ run, onChange }) {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [open, setOpen] = useState(true);
  const day = run.kind === 'program' ? today() : run.date;
  const live = run.kind === 'program' ? run.class_today : run.check_in_live || run.is_today;
  const done = new Set((run.attendees || []).filter((a) => a.date === day).map((a) => a.member_id));
  const signups = (run.signups || []).filter((s) => s.status !== 'cancelled');
  const pending = signups.filter((s) => !done.has(s.member_id));
  const shown = pending.filter((s) => !q.trim() || `${s.name} ${s.phone}`.toLowerCase().includes(q.trim().toLowerCase()));
  if (!signups.length) return null;

  async function checkIn(s) {
    setBusy(s.member_id); setError('');
    try { onChange(await adminAddAttendee(run.id, s.phone, null, s.name, run.kind === 'program' ? day : null, null)); }
    catch (err) { setError(messageFor(err.code)); } finally { setBusy(''); }
  }

  return (
    <div className="quick-ci">
      <div className="su-row">
        <span className="label">{live ? (run.kind === 'program' ? "Today's class" : 'Check in from the list') : 'Signed up'} · {pending.length} of {signups.length} still to check in</span>
        <button type="button" className="link small" onClick={() => setOpen((o) => !o)}>{open ? 'Hide' : 'Show'}</button>
      </div>
      {open && (
        <>
          {!live && <p className="hint">{run.kind === 'program' ? "It's not a class day, so check-ins here would count for today's date anyway. Use \"add by number\" with a date if you're backfilling." : 'Check-ins made here count for the event day.'}</p>}
          {pending.length > 6 && <input className="input" type="search" placeholder="Find a name" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a name" />}
          {pending.length === 0 ? <p className="muted small">Everyone who signed up is checked in{run.kind === 'program' ? ' today' : ''}. 🎉</p> : (
            <ul className="quick-list">
              {shown.map((s) => (
                <li key={s.member_id}>
                  <span className="quick-copy">
                    <span>{s.name}{s.test && <span className="pill-mini test-pill">Test</span>}</span>
                    <span className="muted small">{s.phone}{s.payment === 'venue' && s.due > 0 ? ` · ₹${Number(s.due).toLocaleString('en-IN')} due at venue` : s.status === 'pending' && run.price > 0 ? ' · payment pending' : ''}</span>
                  </span>
                  <button type="button" className="btn small-btn" disabled={busy === s.member_id} onClick={() => checkIn(s)}>{busy === s.member_id ? '…' : 'Check in'}</button>
                </li>
              ))}
              {shown.length === 0 && <li className="muted small">No match.</li>}
            </ul>
          )}
          {error && <p className="error" role="alert">{error}</p>}
        </>
      )}
    </div>
  );
}

function DayAttendance({ run, onChange }) {
  const list = run.attendees || [];
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [km, setKm] = useState('');
  const [timeTxt, setTimeTxt] = useState('');
  const [needName, setNeedName] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);

  async function add(e) {
    e.preventDefault();
    const p = normalisePhone(phone);
    if (!p) { setError(messageFor('invalid_phone')); return; }
    const secs = run.kind === 'run' ? parseTime(timeTxt) : null;
    if (Number.isNaN(secs)) { setError(messageFor('bad_time')); return; }
    setBusy('add'); setError('');
    try {
      onChange(await adminAddAttendee(run.id, p, km ? Number(km) : null, name, null, secs));
      setPhone(''); setName(''); setKm(''); setTimeTxt(''); setNeedName(false); setAdding(false);
    } catch (err) {
      if (err.code === 'name_needed') setNeedName(true);
      setError(messageFor(err.code));
    } finally { setBusy(''); }
  }
  async function remove(m) {
    setBusy(m); setError('');
    try { onChange(await adminRemoveAttendee(run.id, m)); } catch (err) { setError(messageFor(err.code)); } finally { setBusy(''); }
  }

  return (
    <section className="signups" aria-labelledby="att-title">
      <h2 className="section-title" id="att-title">Checked in · {list.length}</h2>
      {list.length === 0 && <p className="muted">{run.is_past || run.is_today ? 'Nobody has checked in.' : 'Check-ins open on the day.'}</p>}
      {list.length > 0 && (
        <ol className="su-list">
          {list.map((p) => (
            <li key={p.member_id}>
              <div className="su-row">
                <span>{p.name}{p.by === 'admin check-in' && <span className="muted"> · added by you</span>}</span>
                <span className="att-right">
                  {p.km != null && <strong className="tabular">{Number(p.km)} km{p.time_sec ? <span className="muted"> · {fmtTime(p.time_sec)}</span> : ''}</strong>}
                  <button className="link inline" onClick={() => remove(p.member_id)} disabled={busy === p.member_id}
                          aria-label={`Remove ${p.name}`}>Remove</button>
                </span>
              </div>
              <span className="muted small">{p.phone}</span>
            </li>
          ))}
        </ol>
      )}
      {!run.ended && <QuickCheckIn run={run} onChange={onChange} />}
      {!adding ? (
        <button className="btn ghost" onClick={() => setAdding(true)}>+ Add someone who couldn't scan</button>
      ) : (
        <form className="stack add-att" onSubmit={add} noValidate>
          <label className="field">
            <span className="label">Their number</span>
            <input className="input" type="tel" inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" />
          </label>
          {needName && (
            <label className="field">
              <span className="label">Their name</span>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
          )}
          {run.kind !== 'event' && (
            <label className="field">
              <span className="label">Distance (km)</span>
              <input className="input" inputMode="decimal" value={km} placeholder={String(run.run_km ?? 5)}
                     onChange={(e) => setKm(e.target.value.replace(/[^0-9.]/g, '').slice(0, 5))} />
            </label>
          )}
          {run.kind === 'run' && (
            <label className="field">
              <span className="label">Their time <span className="muted">(optional, mm:ss)</span></span>
              <input className="input" inputMode="numeric" value={timeTxt} placeholder="28:30"
                     onChange={(e) => setTimeTxt(e.target.value.replace(/[^0-9:]/g, '').slice(0, 8))} />
            </label>
          )}
          <button className="btn" type="submit" disabled={busy === 'add'}>{busy === 'add' ? 'Adding…' : 'Check them in'}</button>
          <button type="button" className="link" onClick={() => { setAdding(false); setError(''); setNeedName(false); }}>Cancel</button>
        </form>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}

// ---------- Who has signed up ----------
const PAY_LABEL = { none: 'Not paid', claimed: 'Says paid', confirmed: 'Paid', venue: 'Pay at venue' };
const payState = (p) => (p.status === 'confirmed' && (p.payment || 'none') !== 'confirmed' ? 'confirmed' : (p.payment || 'none'));

function Signups({ run, onChange }) {
  const list = run.signups || [];
  const fields = run.signup_fields || [];
  const paid = run.price > 0;
  const online = run.payment_mode === 'online';
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  async function setPay(memberId, status) {
    setBusy(memberId); setError('');
    try { onChange(await adminSetPayment(run.id, memberId, status)); } catch (e) { setError(messageFor(e.code)); } finally { setBusy(''); }
  }
  const fileFields = fields.filter((f) => f.type === 'file');
  const filePaths = fileFields.length ? list.flatMap((p) => fileFields.map((f) => p.answers?.[f.id])).filter(Boolean) : [];
  const fileKey = filePaths.join('|');
  const [urls, setUrls] = useState({});
  useEffect(() => {
    if (!fileKey) return;
    signedFileUrls(fileKey.split('|')).then(setUrls).catch(() => setUrls({}));
  }, [fileKey]);
  const counts = paid ? list.reduce((c, p) => ({ ...c, [payState(p)]: (c[payState(p)] || 0) + 1 }), {}) : {};
  const confirmedN = list.filter((p) => p.status === 'confirmed').length;
  const pendingN = list.length - confirmedN;

  async function downloadCsv() {
    let links = {};
    try { links = filePaths.length ? await signedFileUrls(filePaths, 7 * 24 * 3600) : {}; } catch { /* leave file cells as a note */ }
    const cell = (f, v) => (f.type === 'file' ? (v ? links[v] || 'uploaded (open in the app)' : '') : answerText(v));
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const ran = Object.fromEntries((run.attendees || []).map((a) => [a.phone, a.km]));
    const checked = new Set((run.attendees || []).map((a) => a.phone));
    const classesOf = (phone) => (run.attendees || []).filter((a) => a.phone === phone).length;
    const head = ['Name', 'Number', 'Signed up at', run.kind === 'program' ? 'Classes attended' : run.kind === 'event' ? 'Checked in' : 'Checked in (km)', ...(paid ? ['Payment'] : []), ...fields.map((f) => f.label)];
    const rows = list.map((p) => [p.name, p.phone, new Date(p.at).toLocaleString('en-IN'),
      run.kind === 'program' ? `${classesOf(p.phone)}/${run.classes || ''}` : run.kind === 'event' ? (checked.has(p.phone) ? 'Yes' : '') : (ran[p.phone] ?? ''),
      ...(paid ? [p.status === 'pending' ? `Pending (${PAY_LABEL[payState(p)]})` : PAY_LABEL[payState(p)]] : []), ...fields.map((f) => cell(f, p.answers?.[f.id]))]);
    const csv = [head, ...rows].map((r) => r.map(esc).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }));
    a.download = `signups-${run.date}-${run.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.csv`;
    a.click();
  }

  return (
    <section className="signups" aria-labelledby="su-title">
      {run.revenue && <Revenue rev={run.revenue} />}
      <h2 className="section-title" id="su-title">
        Signed up · {confirmedN}{run.capacity != null ? ` of ${run.capacity}` : ''}{pendingN ? ` · ${pendingN} pending` : ''}
      </h2>
      {!run.ended && <AddSignup run={run} onChange={onChange} />}
      {paid && online && list.length > 0 && (
        <p className="hint">{rupees(run.price)} each · {list.filter((p) => p.status === 'confirmed').length} paid{run.pay_at_venue ? ` · ${list.filter((p) => p.payment === 'venue').length} paying at the venue` : ''}. Spots are booked only once paid{run.pay_at_venue ? ' or marked pay-at-venue' : ''}.</p>
      )}
      {paid && !online && list.length > 0 && (
        <p className="hint">{rupees(run.price)} each · {counts.confirmed || 0} paid · {counts.claimed || 0} say paid, check and confirm · {counts.none || 0} not paid yet. Pending people hold a spot until you confirm or remove them.</p>
      )}
      {list.length === 0 ? (
        <p className="muted">{run.signup_enabled ? 'No sign-ups yet.' : 'Sign-ups are closed.'}</p>
      ) : (
        <>
          <ol className="su-list">
            {list.map((p, i) => (
              <li key={`${p.phone}-${i}`}>
                <div className="su-row"><span>{p.name}{p.test && <span className="pill-mini test-pill">Test</span>}{run.waiver_required && p.agreed === false && <span className="pill-mini warn-pill" title="Hasn't agreed to the participation terms yet">Terms pending</span>}</span><span className="muted">{p.phone}</span></div>
                {paid && (
                  <div className="pay-row">
                    <span className={`pay-chip pay-${p.status === 'pending' && p.holds === false ? 'cancelled' : payState(p)}`}>
                      {p.payment_ref ? `Paid online · ${rupees(p.amount ?? p.due ?? run.price)}`
                        : p.payment === 'venue' ? `Pay at venue · ${rupees(p.due ?? run.price)} due`
                        : p.status === 'pending' ? `Pending · ${PAY_LABEL[payState(p)].toLowerCase()}`
                        : PAY_LABEL[payState(p)]}
                    </span>
                    {p.discount_pct > 0 && <span className="pay-chip pay-disc">−{p.discount_pct}% {p.discount}</span>}
                    {p.status === 'pending' ? (
                      <>
                        <button className="link inline" disabled={busy === p.member_id} onClick={() => setPay(p.member_id, 'confirmed')}>Mark paid</button>
                        <button className="link inline" disabled={busy === p.member_id} onClick={() => setPay(p.member_id, 'remove')}>Remove</button>
                      </>
                    ) : (
                      <button className="link inline" disabled={busy === p.member_id} onClick={() => setPay(p.member_id, 'none')}>Undo</button>
                    )}
                  </div>
                )}
                {(run.donation_on || p.donation !== 'none') && p.donation && p.donation !== 'none' && (
                  <DonationRow run={run} p={p} busy={busy === `don-${p.member_id}`} onChange={onChange} setBusy={setBusy} setError={setError} />
                )}
                {fields.some((f) => answerText(p.answers?.[f.id], f)) && (
                  <div className="su-answers">
                    {fields.filter((f) => answerText(p.answers?.[f.id], f)).map((f) => (
                      <span key={f.id}><span className="muted">{f.label}:</span>{' '}
                        {f.type === 'file'
                          ? (urls[p.answers[f.id]]
                            ? <a className="link inline file-link" href={urls[p.answers[f.id]]} target="_blank" rel="noreferrer">{/\.pdf$/i.test(p.answers[f.id]) ? 'Open PDF' : 'View photo'}</a>
                            : <span className="muted">loading…</span>)
                          : answerText(p.answers[f.id])}
                      </span>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ol>
          <button className="btn ghost" onClick={downloadCsv}>Download list (CSV)</button>
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}

// ---------- The QR that sits at the start line ----------
function VenueQr({ run, onChange }) {
  const [src, setSrc] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const link = checkinLink(run.id, run.check_in_code);
  const local = /localhost|127\.0\.0\.1/.test(window.location.hostname);

  useEffect(() => {
    QRCode.toDataURL(link, { width: 720, margin: 2, errorCorrectionLevel: 'M' }).then(setSrc).catch(() => setSrc(''));
  }, [link]);

  async function download() {
    const img = new Image();
    img.src = src;
    await img.decode();
    const W = 1000, H = 1280;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#0a0a0a'; g.textAlign = 'center';
    g.font = '900 60px "DM Sans", system-ui, sans-serif';
    g.fillText('SCAN TO ATTEND', W / 2, 120);
    g.drawImage(img, 140, 170, 720, 720);
    g.font = '800 42px "DM Sans", system-ui, sans-serif';
    g.fillText(run.name.toUpperCase(), W / 2, 980, W - 120);
    g.font = '500 32px "DM Sans", system-ui, sans-serif';
    g.fillStyle = '#6b6b6b';
    g.fillText([runDate(run.date, { weekday: 'long', day: 'numeric', month: 'long' }), runTime(run.time)].filter(Boolean).join(' · '), W / 2, 1040, W - 120);
    g.fillText('Open the Mvmnt Tribe app → Attend run, or use your camera.', W / 2, 1180, W - 80);
    const a = document.createElement('a');
    a.href = c.toDataURL('image/png');
    a.download = `mvmnt-qr-${run.date}.png`;
    a.click();
  }

  async function regenerate() {
    setBusy(true); setError('');
    try { onChange(await adminNewQr(run.id)); setConfirm(false); }
    catch (e) { setError(messageFor(e.code)); }
    finally { setBusy(false); }
  }

  return (
    <section className="qr-card" aria-labelledby="qr-title">
      <h2 className="section-title" id="qr-title">Venue QR</h2>
      <p className="muted">Print this and keep it at the venue. People scan it in the app to check in. {run.kind === 'program' ? 'Use the same QR at every class: it works from the first class until you end the program, once per person per day.' : 'It only works on the day, and only for this one.'}</p>
      {local && <p className="flag-note">You're on a test copy. Make the QR from the live site so it points to the right address.</p>}
      {src && <img className="qr" src={src} alt="Check-in QR code for this run" />}
      <button className="btn" onClick={download} disabled={!src}>Download QR</button>
      {!confirm ? (
        <button className="link" onClick={() => setConfirm(true)}>Make a new code</button>
      ) : (
        <div className="stack">
          <p className="muted">The old QR stops working straight away. Use this if a photo of it got shared.</p>
          <button className="btn ghost" onClick={regenerate} disabled={busy}>{busy ? 'Working…' : 'Yes, make a new code'}</button>
          <button className="link" onClick={() => setConfirm(false)}>Cancel</button>
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}

// ---------- Scan tickets at the door ----------
export function AdminScan({ eventId, code }) {
  const [phase, setPhase] = useState(code ? 'busy' : 'scan'); // scan | busy | result | error
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [typed, setTyped] = useState('');
  const [count, setCount] = useState(0);
  const [busyPay, setBusyPay] = useState(false);
  const [camErr, setCamErr] = useState('');

  const lookup = useCallback(async (raw) => {
    const s = readScan(raw);
    if (s.kind !== 'ticket') { setError(messageFor('ticket_not_found')); setPhase('error'); return; }
    setPhase('busy'); setError('');
    try {
      const r = await adminScanTicket(s.code, eventId || null);
      setResult(r);
      if (r.ok && !r.already) setCount((c) => c + 1);
      setPhase('result');
    } catch (e) { setError(messageFor(e.code)); setPhase('error'); }
  }, [eventId]);

  useEffect(() => { if (code) lookup(code); }, [code, lookup]);

  async function markPaid() {
    setBusyPay(true);
    try { await adminSetPayment(result.event_id, result.member_id, 'confirmed'); setResult((r) => ({ ...r, payment: 'confirmed', status: 'confirmed', due: 0 })); }
    catch (e) { setError(messageFor(e.code)); }
    finally { setBusyPay(false); }
  }
  const back = eventId ? href(`admin/run/${eventId}`) : href('admin');
  const ok = result?.ok;

  return (
    <main className="shell scan-shell">
      <header className="topbar">
        <a className="link back" href={back}>‹ Back</a>
        <span className="admin-tag">{count} checked in</span>
      </header>
      <h1 className="display">Scan tickets</h1>
      {phase === 'scan' && (
        <>
          <p className="lede">Point the camera at a ticket QR.</p>
          {camErr
            ? <p className="note">{camErr} You can still type the code from the ticket.</p>
            : <Suspense fallback={<div className="scanner" />}><Scanner onResult={lookup} onError={(c) => setCamErr(messageFor(c))} /></Suspense>}
          <form className="row code-row" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) lookup(typed.trim()); }}>
            <input className="input" value={typed} onChange={(e) => setTyped(e.target.value.toUpperCase())} placeholder="or type the code, e.g. MT-ABC123" aria-label="Ticket code" autoCapitalize="characters" autoCorrect="off" />
            <button className="btn small-btn" type="submit" disabled={!typed.trim()}>Go</button>
          </form>
        </>
      )}
      {phase === 'busy' && <p className="status">Checking…</p>}
      {phase === 'result' && result && (
        <div className={`scan-result ${ok ? (result.already ? 'again' : 'ok') : 'bad'}`} role="status">
          <p className="scan-big">{ok ? (result.already ? 'Already in' : 'Checked in') : messageFor(result.error)}</p>
          <p className="scan-name">{result.name}{result.test && <span className="pill-mini test-pill">Test</span>}</p>
          <p className="muted">{result.event}{result.phone ? ` · ${result.phone}` : ''}</p>
          {ok && result.kind === 'program' && result.classes && <p className="muted">Class {Math.min(result.done, result.classes)} of {result.classes}{result.badge ? ' · badge earned' : ''}</p>}
          {ok && result.kind === 'run' && result.km != null && <p className="muted">Logged {Number(result.km)} km</p>}
          {ok && result.due > 0 && (
            <div className="scan-due">
              <p className="pending-banner">Collect {rupees(result.due)}{result.payment === 'venue' ? ' · pay at venue' : ''}{result.discount_pct > 0 ? ` · ${result.discount_pct}% ${result.discount} discount applied` : ''}</p>
              <button className="btn" onClick={markPaid} disabled={busyPay}>{busyPay ? 'Saving…' : 'Mark paid'}</button>
            </div>
          )}
          {ok && result.due === 0 && result.payment === 'confirmed' && <p className="signed-banner"><span aria-hidden="true">✓</span> Paid</p>}
          {!ok && result.error === 'wrong_event' && result.event_id && (
            <a className="link inline" href={href(`admin/scan?e=${result.event_id}`)}>Switch to {result.event}</a>
          )}
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn" onClick={() => { setResult(null); setError(''); setPhase('scan'); }}>Scan next</button>
        </div>
      )}
      {phase === 'error' && (
        <div className="stack scan-error">
          <p className="error" role="alert">{error}</p>
          <button className="btn" onClick={() => { setError(''); setPhase('scan'); }}>Scan again</button>
        </div>
      )}
    </main>
  );
}


// ---------- Badge discounts ----------
const TIER_NAMES = { PACER: 'Pacer', STRIDER: 'Strider', RANGER: 'Ranger', WAYFARER: 'Wayfarer', VOYAGER: 'Voyager' };

function TierDiscounts() {
  const [tiers, setTiers] = useState(undefined);
  const [edits, setEdits] = useState({});
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => { adminTierDiscounts().then(setTiers).catch((e) => { setTiers([]); setError(messageFor(e.code)); }); }, []);

  async function save(t) {
    const pct = Number(edits[t.tier] ?? t.pct);
    setBusy(t.tier); setError(''); setNotice('');
    try {
      setTiers(await adminSetTierDiscount(t.tier, pct));
      setEdits((e) => { const n = { ...e }; delete n[t.tier]; return n; });
      setNotice(pct > 0 ? `${TIER_NAMES[t.tier]} badge now gives ${pct}% off.` : `${TIER_NAMES[t.tier]} badge gives no discount.`);
    } catch (e) { setError(messageFor(e.code)); } finally { setBusy(''); }
  }

  return (
    <section className="builder" aria-labelledby="tier-disc-h">
      <h2 className="section-title" id="tier-disc-h">Run badge discounts</h2>
      <p className="muted">Percent off paid events for runners who've earned each badge. A runner can use their own tier or any tier below it, one per booking. Leave at 0 for no discount.</p>
      {tiers === undefined && <p className="muted">Loading…</p>}
      {tiers && (
        <ul className="tier-disc-list">
          {tiers.map((t) => {
            const val = edits[t.tier] ?? String(t.pct);
            const dirty = edits[t.tier] !== undefined && Number(edits[t.tier]) !== t.pct;
            return (
              <li key={t.tier}>
                <Badge tier={t.tier} size={44} />
                <span className="tier-disc-copy">
                  <strong>{t.name}</strong>
                  <span className="muted small">{t.km} km · {t.holders} {t.holders === 1 ? 'runner' : 'runners'} on this tier</span>
                </span>
                <span className="pct-field">
                  <input className="input pct-input" inputMode="numeric" value={val} aria-label={`${t.name} discount percent`}
                         onChange={(e) => setEdits((x) => ({ ...x, [t.tier]: e.target.value.replace(/\D/g, '').slice(0, 3) }))} />
                  <span>%</span>
                </span>
                <button type="button" className="btn small-btn" disabled={!dirty || busy === t.tier} onClick={() => save(t)}>{busy === t.tier ? '…' : 'Save'}</button>
              </li>
            );
          })}
        </ul>
      )}
      {notice && !error && <p className="saved" role="status">{notice}</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}

// Upcoming birthdays, soonest first. Members add their own from the home-page sheet or their profile.
function Birthdays({ list }) {
  const soon = list.filter((b) => (new Date(b.next) - Date.now()) / 864e5 <= 30);
  const later = list.filter((b) => !soon.includes(b));
  const row = (b) => (
    <li key={`${b.phone}-${b.name}`}>
      <div className="su-row"><span>{b.name}</span><strong>{runDate(b.next, { day: 'numeric', month: 'short' })}</strong></div>
      <span className="muted small">{fmtPhone(b.phone)} · turns {b.age}{String(b.next) === today() ? ' · today' : ''}</span>
    </li>
  );
  if (!list.length) return <p className="muted">Nobody has added a birthday yet. Members get asked on the home page after they log in.</p>;
  return (
    <section aria-label="Birthdays" className="stack tight">
      <h2 className="section-title">Next 30 days · {soon.length}</h2>
      {soon.length ? <ol className="su-list">{soon.map(row)}</ol> : <p className="muted small">None coming up.</p>}
      {later.length > 0 && (<><h2 className="section-title">Later · {later.length}</h2><ol className="su-list">{later.map(row)}</ol></>)}
    </section>
  );
}

function BadgeDescription({ badge, onChange }) {
  const [v, setV] = useState(badge.description || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const dirty = v.trim() !== (badge.description || '');
  async function save() {
    setBusy(true); setError(''); setNotice('');
    try { onChange(await adminSaveBadge({ id: badge.id, description: v.trim() })); setNotice('Saved.'); }
    catch (e) { setError(messageFor(e.code)); } finally { setBusy(false); }
  }
  return (
    <section className="builder" aria-labelledby="bdesc-h">
      <h2 className="section-title" id="bdesc-h">Description</h2>
      <p className="muted">What this badge stands for. Members see it when they open the badge, and it goes on the card they share.</p>
      <textarea className="input" rows={3} maxLength={280} value={v} aria-label="Badge description" placeholder="Four classes of mudgar, two swings learnt, one sore pair of shoulders." onChange={(e) => setV(e.target.value)} />
      <div className="pct-row">
        <span className="muted small">{280 - v.length} left</span>
        <button type="button" className="btn small-btn" disabled={!dirty || busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>
      </div>
      {notice && !error && <p className="saved" role="status">{notice}</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}

function BadgeDiscount({ badge, onChange }) {
  const [pct, setPct] = useState(String(badge.discount_pct ?? 0));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const dirty = Number(pct) !== Number(badge.discount_pct ?? 0);
  async function save() {
    setBusy(true); setError(''); setNotice('');
    try {
      onChange(await adminSaveBadge({ id: badge.id, discount_pct: Number(pct || 0) }));
      setNotice(Number(pct) > 0 ? `Holders of ${badge.name} now get ${Number(pct)}% off paid events.` : 'No discount for this badge.');
    } catch (e) { setError(messageFor(e.code)); } finally { setBusy(false); }
  }
  return (
    <section className="builder" aria-labelledby="disc-h">
      <h2 className="section-title" id="disc-h">Discount</h2>
      <p className="muted">Percent off paid events for everyone who holds this badge. They choose whether to use it when signing up; one badge discount per booking.</p>
      <div className="pct-row">
        <span className="pct-field">
          <input className="input pct-input" inputMode="numeric" value={pct} aria-label="Discount percent"
                 onChange={(e) => setPct(e.target.value.replace(/\D/g, '').slice(0, 3))} />
          <span>%</span>
        </span>
        <button type="button" className="btn small-btn" disabled={!dirty || busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>
      </div>
      {notice && !error && <p className="saved" role="status">{notice}</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}


// ---------- Program class dates ----------
function ClassDates({ dates, start, onChange }) {
  const [adding, setAdding] = useState('');
  const sorted = [...dates].sort();
  const add = () => {
    if (!adding || dates.includes(adding)) { setAdding(''); return; }
    onChange([...dates, adding].sort()); setAdding('');
  };
  const weekly = (n) => {
    // n classes, one a week from the start date
    if (!start) return;
    const out = []; const d = new Date(start + 'T00:00:00');
    for (let i = 0; i < n; i++) { out.push(d.toISOString().slice(0, 10)); d.setDate(d.getDate() + 7); }
    onChange(out);
  };
  return (
    <div className="field">
      <span className="label">Class dates <span className="muted">(optional)</span></span>
      <span className="hint">When set, check-in works only on these days and the class count follows. Leave empty to allow a check-in on any day from the start date.</span>
      {sorted.length > 0 && (
        <ul className="date-chips" aria-label="Class dates">
          {sorted.map((d, i) => (
            <li key={d}>
              <span>{i + 1}. {runDate(d, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
              <button type="button" className="chip-x" aria-label={`Remove ${d}`} onClick={() => onChange(dates.filter((x) => x !== d))}>×</button>
            </li>
          ))}
        </ul>
      )}
      <div className="row-actions">
        <input className="input" type="date" value={adding} min={start || undefined} aria-label="Add a class date" onChange={(e) => setAdding(e.target.value)} />
        <button type="button" className="btn small-btn" onClick={add} disabled={!adding}>Add</button>
      </div>
      {start && sorted.length === 0 && (
        <p className="muted small">Quick fill: <button type="button" className="link inline" onClick={() => weekly(4)}>4 weekly classes</button> · <button type="button" className="link inline" onClick={() => weekly(6)}>6</button> · <button type="button" className="link inline" onClick={() => weekly(8)}>8</button> from the start date.</p>
      )}
    </div>
  );
}


// ---------- Participation terms ----------
export function AdminTerms() {
  const [data, setData] = useState(undefined);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirm, setConfirm] = useState(false);
  useEffect(() => { adminWaiver().then((d) => { setData(d); setText(d.text || ''); }).catch((e) => { setData(null); setError(messageFor(e.code)); }); }, []);
  const dirty = data && text.trim() !== (data.text || '').trim();

  async function save() {
    if (!confirm && data?.agreed > 0) { setConfirm(true); return; }
    setBusy(true); setError(''); setNotice(''); setConfirm(false);
    try { const d = await adminSetWaiver(text); setData(d); setText(d.text); setNotice('Saved. Everyone will be asked to agree to the new wording next time they sign up or check in.'); }
    catch (e) { setError(messageFor(e.code)); } finally { setBusy(false); }
  }

  return (
    <main className="shell">
      <AdminBar />
      <AdminTabs active="terms" />
      <h1 className="display">Participation terms</h1>
      <p className="lede">Shown to every member once, with a tick box, before their first sign-up or check-in. Events can opt out individually in their settings.</p>
      {data === undefined && <p className="muted">Loading…</p>}
      {data && (
        <div className="stack">
          <p className="muted small">{data.agreed} of {data.members} members with a login have agreed to the current wording{data.updated_at ? ` · last changed ${new Date(data.updated_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}.</p>
          <textarea className="input terms-edit" rows={12} value={text} onChange={(e) => { setText(e.target.value); setConfirm(false); }} aria-label="Participation terms" />
          <p className="hint">Blank line between paragraphs. {text.length}/5000. A lawyer can tighten this wording for Indian law; this is an acknowledgement of risk, not a full liability release.</p>
          {confirm && <p className="note">Changing the wording means all {data.agreed} people who've agreed will be asked again. Save anyway?</p>}
          {notice && !error && <p className="saved" role="status">{notice}</p>}
          {error && <p className="error" role="alert">{error}</p>}
          <div className="row-actions">
            <button type="button" className="btn" disabled={!dirty || busy} onClick={save}>{busy ? 'Saving…' : confirm ? 'Yes, save new wording' : 'Save'}</button>
            {dirty && <button type="button" className="link" onClick={() => { setText(data.text); setConfirm(false); }}>Discard changes</button>}
          </div>
        </div>
      )}
    </main>
  );
}


// ---------- Revenue (paid events) ----------
// Online = money that came through Razorpay. Marked paid = organiser confirmed a UPI/cash payment by hand; older ones
// never recorded an amount, so they're valued at what was due (price minus any badge discount). Tests are left out.
function Revenue({ rev }) {
  const n = (k) => Number(rev[k] || 0);
  const total = n('online_amt') + n('manual_amt') + n('donation_amt');
  const people = n('online_count') + n('manual_count') + n('donation_count');
  if (!people && !n('pending_count') && !n('refund_count') && !n('donation_claimed') && !n('donation_pledged')) return null;
  return (
    <section className="revenue" aria-labelledby="rev-title">
      <h2 className="section-title" id="rev-title">Revenue</h2>
      <div className="rev-total">
        <span className="rev-amt">{rupees(total)}</span>
        <span className="muted">collected from {people} {people === 1 ? 'person' : 'people'}</span>
      </div>
      <dl className="rev-rows">
        {(n('online_count') > 0 || n('manual_count') > 0 || !n('donation_count')) && <div><dt>Paid online (Razorpay)</dt><dd>{rupees(n('online_amt'))}<small> · {n('online_count')}</small></dd></div>}
        {n('donation_count') > 0 && <div className="rev-donation"><dt>Donations confirmed</dt><dd>{rupees(n('donation_amt'))}<small> · {n('donation_count')}</small></dd></div>}
        {n('donation_claimed') > 0 && <div className="rev-pending"><dt>Say they've donated · check & confirm</dt><dd><small>{n('donation_claimed')}</small></dd></div>}
        {n('donation_pledged') > 0 && <div><dt>Chose to donate, not paid yet</dt><dd><small>{n('donation_pledged')}</small></dd></div>}
        {n('manual_count') > 0 && <div><dt>Marked paid by you <span className="muted">(UPI / cash)</span></dt><dd>{rupees(n('manual_amt'))}<small> · {n('manual_count')}</small></dd></div>}
        {n('discount_count') > 0 && <div><dt>Badge discounts given</dt><dd>−{rupees(n('discount_amt'))}<small> · {n('discount_count')}</small></dd></div>}
        {n('pending_count') > 0 && <div className="rev-pending"><dt>Still to collect</dt><dd>{rupees(n('pending_amt'))}<small> · {n('pending_count')} pending</small></dd></div>}
        {n('refund_count') > 0 && <div className="rev-refund"><dt>Paid online, then removed</dt><dd>{rupees(n('refund_amt'))}<small> · {n('refund_count')}</small></dd></div>}
      </dl>
      {n('refund_count') > 0 && <p className="hint">Removed people who paid online still have their money with you unless you refund them in the Razorpay dashboard — this total doesn't include them.</p>}
      {n('manual_count') > 0 && <p className="hint">Amounts you marked paid by hand are what was due, not what was verified in a bank statement.</p>}
    </section>
  );
}


// ---------- Route: one photo of the loop plus a description ----------
function RouteSection({ point, onChange }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const p = point || { label: 'Route', image_url: '', note: '' };
  const update = (patch) => { const next = { ...p, label: 'Route', ...patch }; onChange(next.image_url || (next.note || '').trim() ? next : null); };
  async function pick(e) {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    setErr(''); setBusy(true);
    try { update({ image_url: await uploadRouteImage(file) }); }
    catch (x) { setErr(messageFor(x.code)); }
    finally { setBusy(false); }
  }
  return (
    <section className="builder route-builder" aria-labelledby="route-h">
      <h2 className="section-title" id="route-h">Route</h2>
      <p className="hint">Optional. A picture of the route (a map screenshot works) and a few words on it — where it starts, the loop, where to regroup.</p>
      <label className={`route-img wide${p.image_url ? ' has' : ''}`}>
        {p.image_url ? <img src={p.image_url} alt="" /> : <span>{busy ? 'Uploading…' : '+ Route photo or map'}</span>}
        <input type="file" accept="image/*" hidden onChange={pick} disabled={busy} />
      </label>
      {p.image_url && <button type="button" className="link small" onClick={() => update({ image_url: '' })}>Remove photo</button>}
      <textarea className="input area" rows={3} value={p.note || ''} maxLength={600} placeholder="Starts and ends at the main gate. One loop of the park, about 3.4 km, water at the halfway point."
                aria-label="Route description" onChange={(e) => update({ note: e.target.value })} />
      {err && <p className="error" role="alert">{err}</p>}
    </section>
  );
}

// ---------- Donation state per sign-up ----------
const DON_LABEL = { pledged: 'Chose to donate', claimed: 'Says donated', confirmed: 'Donated' };
function DonationRow({ run, p, busy, onChange, setBusy, setError }) {
  const [amt, setAmt] = useState(run.donation_inr ? String(run.donation_inr) : '');
  const [ask, setAsk] = useState(false);
  async function set(state, amount) {
    setBusy(`don-${p.member_id}`); setError('');
    try { onChange(await adminSetDonation(run.id, p.member_id, state, amount)); setAsk(false); }
    catch (e) { setError(messageFor(e.code)); } finally { setBusy(''); }
  }
  return (
    <div className="pay-row don-row">
      <span className={`pay-chip don-${p.donation}`}>🌱 {DON_LABEL[p.donation]}{p.donation === 'confirmed' && p.donation_inr ? ` · ${rupees(p.donation_inr)}` : ''}</span>
      {p.donation === 'confirmed'
        ? <button className="link inline" disabled={busy} onClick={() => set('none')}>Undo</button>
        : ask
          ? (
            <span className="don-confirm">
              <input className="input mini" inputMode="numeric" value={amt} placeholder="₹" aria-label="Donation amount" onChange={(e) => setAmt(e.target.value.replace(/\D/g, '').slice(0, 6))} />
              <button className="link inline" disabled={busy} onClick={() => set('confirmed', amt ? Number(amt) : null)}>Confirm</button>
              <button className="link inline" onClick={() => setAsk(false)}>Cancel</button>
            </span>
          )
          : <button className="link inline" disabled={busy} onClick={() => (run.donation_inr ? set('confirmed', Number(run.donation_inr)) : setAsk(true))}>{run.donation_inr ? `Confirm ${rupees(run.donation_inr)}` : 'Confirm donation'}</button>}
    </div>
  );
}


function CopyLink({ url }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setDone(true); setTimeout(() => setDone(false), 1500); }
    catch { window.prompt('Copy this link', url); }
  };
  return <button type="button" className="link inline" onClick={copy}>{done ? 'Copied' : 'Copy'}</button>;
}


// ---------- Organiser adds someone to the list (works past capacity and after sign-ups close) ----------
function AddSignup({ run, onChange }) {
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [paid, setPaid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const full = run.capacity != null && run.spots_left <= 0;
  const priced = run.price > 0;
  async function add(e) {
    e.preventDefault(); setBusy(true); setErr(''); setOk('');
    try {
      const before = (run.signups || []).length;
      const r = await adminAddSignup(run.id, phone, name, priced && paid);
      onChange(r);
      const added = (r.signups || []).length > before;
      setOk(added ? `Added${full ? ' — over capacity, on your say-so' : ''}.` : 'Already on the list.');
      setPhone(''); setName(''); setPaid(false);
    } catch (x) { setErr(messageFor(x.code)); } finally { setBusy(false); }
  }
  if (!open) {
    return (
      <p className="add-signup-row">
        <button type="button" className="link inline" onClick={() => setOpen(true)}>+ Add someone to the list</button>
        {full && <span className="muted small"> · sold out — you can still add people here</span>}
      </p>
    );
  }
  return (
    <form className="add-signup" onSubmit={add}>
      <div className="two">
        <input className="input" inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^\d+ ]/g, '').slice(0, 14))} placeholder="Mobile number" aria-label="Mobile number" required />
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name (if new to the Tribe)" aria-label="Name" />
      </div>
      {priced && (
        <label className="agree-row">
          <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} />
          <span>Mark as paid ({rupees(run.price)}){!paid && ' — otherwise they go in as pending'}</span>
        </label>
      )}
      <div className="row-actions">
        <button className="btn small" type="submit" disabled={busy || phone.replace(/\D/g, '').length < 10}>{busy ? 'Adding…' : full ? 'Add anyway' : 'Add'}</button>
        <button type="button" className="link" onClick={() => { setOpen(false); setErr(''); setOk(''); }}>Close</button>
      </div>
      <p className="hint">{full ? 'This event is sold out; adding here goes over the limit.' : 'Skips the form and sign-up rules. The person gets a ticket like anyone else.'}</p>
      {err && <p className="error" role="alert">{err}</p>}
      {ok && <p className="ok" role="status">{ok}</p>}
    </form>
  );
}


// Jump bar inside the Edit tab: chips that scroll to each part of the long form; the current one is highlighted.
function JumpBar({ items }) {
  const [active, setActive] = useState(items[0]?.[0]);
  useEffect(() => {
    const els = items.map(([id]) => document.getElementById(id)).filter(Boolean);
    if (!els.length || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver((entries) => {
      const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (vis[0]) setActive(vis[0].target.id);
    }, { rootMargin: '-120px 0px -60% 0px', threshold: 0 });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [items]);
  const jump = (id) => (e) => {
    e.preventDefault();
    const el = document.getElementById(id);
    if (!el) return;
    const y = el.getBoundingClientRect().top + window.scrollY - 112;
    window.scrollTo({ top: y, behavior: 'smooth' });
    setActive(id);
  };
  useEffect(() => {   // keep the active chip in view, sideways only (scrollIntoView would also hijack the page scroll)
    const chip = document.querySelector('.jumpbar .jump.on'), nav = chip?.parentElement;
    if (chip && nav) nav.scrollTo({ left: chip.offsetLeft - nav.clientWidth / 2 + chip.clientWidth / 2, behavior: 'smooth' });
  }, [active]);
  return (
    <nav className="jumpbar" aria-label="Jump to section">
      {items.map(([id, label]) => <a key={id} href={`#${id}`} className={`jump${active === id ? ' on' : ''}`} onClick={jump(id)}>{label}</a>)}
    </nav>
  );
}


// ---------- Tools tab: which tool this event offers, and what people saved with it ----------
function ToolsTab({ run, onChange }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const current = run.tool || 'none';
  const t = toolFor(current);
  async function pick(e) {
    const key = e.target.value;
    setBusy(true); setErr(''); setOk('');
    try { onChange(await adminSetTool(run.id, key)); setOk(key === 'none' ? 'Tool switched off.' : `${TOOLS[key].name} is on for this event.`); }
    catch (x) { setErr(messageFor(x.code)); } finally { setBusy(false); }
  }
  const results = (run.tool_results || []).filter((r) => r.tool === current);
  const [settings, setSettings] = useState(() => withDefaults(t, run.tool_settings));
  useEffect(() => { setSettings(withDefaults(toolFor(run.tool), run.tool_settings)); }, [run.tool, run.tool_settings]);
  const cleaned = t?.clean ? t.clean(settings) : settings;
  const dirty = t?.settings && JSON.stringify(cleaned) !== JSON.stringify(withDefaults(t, run.tool_settings));
  async function saveSettings() {
    setBusy(true); setErr(''); setOk('');
    try { onChange(await adminSetTool(run.id, current, cleaned)); setOk('Settings saved.'); }
    catch (x) { setErr(messageFor(x.code)); } finally { setBusy(false); }
  }
  const fmtWhen = (iso) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return (
    <section className="tools-admin" aria-labelledby="tools-h">
      <h2 className="section-title" id="tools-h">Tools</h2>
      <p className="hint">A tool is something signed-up members open from this event's page on the day: a timer, a guided run, a results sheet. None by default.</p>
      <label className="field">
        <span className="label">Tool for this event</span>
        <select className="input" value={current} onChange={pick} disabled={busy} aria-label="Tool for this event">
          {TOOL_OPTIONS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
        {t && <span className="hint">{t.adminHint}</span>}
      </label>
      {t?.settings && (
        <ToolSettings t={t} value={settings} onChange={setSettings}>
          <button type="button" className="btn small" disabled={busy || !dirty} onClick={saveSettings}>{busy ? 'Saving…' : 'Save settings'}</button>
        </ToolSettings>
      )}
      {err && <p className="error" role="alert">{err}</p>}
      {ok && <p className="ok" role="status">{ok}</p>}
      {t && (
        <div className="tools-preview">
          <p className="eyebrow">What members see</p>
          <p><strong>{t.name}</strong> · {t.blurb}</p>
          <p className="muted small">Visible only to people on the sign-up list, only on {runDate(run.date, { weekday: 'long', day: 'numeric', month: 'long' })}. As an organiser you can open it any day to try it: <a className="link inline" href={href(`run/${run.id}/tool`)}>open {t.name}</a>.</p>
        </div>
      )}
      {t && (
        <>
          <h3 className="section-title small-title">Results · {results.length}</h3>
          {results.length === 0
            ? <p className="muted">Nothing saved yet. Results appear here as people use the tool.</p>
            : (
              <ul className="tools-results">
                {results.map((r) => (
                  <li key={r.member_id}>
                    <span className="name">{r.name}<small className="muted"> · {formatPhone(r.phone)}</small></span>
                    <span className={`res${r.result?.finished ? ' ok' : ''}`}>{t.summary(r.result)}</span>
                    <small className="muted">{fmtWhen(r.at)}</small>
                  </li>
                ))}
              </ul>
            )}
        </>
      )}
    </section>
  );
}


// ---------- Admin › Tools: review every tool and try it in test mode ----------
export function AdminTools() {
  const [runs, setRuns] = useState(null);
  useEffect(() => { adminListRuns().then(setRuns).catch(() => setRuns([])); }, []);
  const using = (key) => (runs || []).filter((r) => r.tool === key && !r.ended);
  return (
    <main className="shell">
      <AdminBar />
      <AdminTabs active="tools" />
      <h1 className="display">Tools</h1>
      <p className="muted">Things members can open from an event page on the day: guided runs, timers, result sheets. Switch one on per event from that event's <strong>Tools</strong> tab. Try any of them here first; test mode saves nothing.</p>
      <ul className="tool-list">
        {Object.entries(TOOLS).map(([key, t]) => {
          const on = using(key);
          return (
            <li key={key} className="tool-item">
              <div className="tool-head">
                <h2 className="tools-name">{t.name}</h2>
                <span className="kind-tag">{t.tag}</span>
              </div>
              <p>{t.blurb}</p>
              <p className="muted small">{t.adminHint}</p>
              <p className="muted small">{runs === null ? '…' : on.length ? <>On for: {on.map((r, i) => <span key={r.id}>{i ? ', ' : ''}<a className="link inline" href={href(`admin/run/${r.id}`)}>{r.name}</a></span>)}</> : 'Not on any upcoming event yet.'}</p>
              <a className="btn small" href={href(`admin/tools/${key}`)}>Try it · test mode</a>
            </li>
          );
        })}
      </ul>
    </main>
  );
}

// Test mode: the real tool, with a stand-in event, and nothing saved.
export function AdminToolTest({ toolKey }) {
  const t = toolFor(toolKey);
  const [last, setLast] = useState(null);
  const onResult = useCallback((r) => setLast(r), []);
  const [settings, setSettings] = useState(() => withDefaults(t, {}));
  const [open, setOpen] = useState(false);
  const fake = useMemo(() => ({ id: `test-${toolKey}`, name: `${t?.name} · test`, date: new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10), kind: 'run', tool: toolKey, tool_open: true, signed_up: true }), [toolKey, t?.name]);
  if (!t) return <main className="shell"><AdminBar back="admin/tools" label="‹ Tools" /><p className="error">No such tool.</p></main>;
  const C = t.component;
  const cleaned = t.clean ? t.clean(settings) : settings;
  return (
    <>
      <div className="test-banner" role="status">
        <a className="link inline" href={href('admin/tools')}>‹ Tools</a>
        <span>Test mode · nothing is saved{last ? ` · last result: ${t.summary(last)}` : ''}</span>
        {t.settings && <button type="button" className="link inline" onClick={() => setOpen((o) => !o)}>{open ? 'Hide settings' : 'Settings'}</button>}
      </div>
      {open && t.settings && (
        <div className="shell test-settings">
          <ToolSettings t={t} value={settings} onChange={setSettings} />
        </div>
      )}
      <Suspense fallback={<main className="shell"><p className="muted">Loading…</p></main>}>
        <C run={fake} settings={cleaned} onResult={onResult} />
      </Suspense>
    </>
  );
}


// Generic settings form for a tool, driven by the tool's `settings` list, with its live preview underneath.
function withDefaults(t, saved) {
  const out = {};
  (t?.settings || []).forEach((f) => { const v = Number(saved?.[f.key]); out[f.key] = Number.isFinite(v) ? v : f.default; });
  return t?.clean ? t.clean(out) : out;
}
function ToolSettings({ t, value, onChange, children }) {
  const rows = t.preview ? t.preview(value) : null;
  return (
    <div className="tool-settings">
      <div className="two-col">
        {t.settings.map((f) => (
          <label className="field" key={f.key}>
            <span className="label">{f.label}</span>
            <input className="input" type="number" inputMode="numeric" min={f.min} max={f.max} value={value[f.key] ?? ''} aria-label={f.label}
                   onChange={(e) => onChange({ ...value, [f.key]: e.target.value === '' ? '' : Number(e.target.value) })}
                   onBlur={() => onChange(t.clean ? t.clean(value) : value)} />
            <span className="hint">{f.hint}</span>
          </label>
        ))}
      </div>
      {children}
      {rows && (
        <ol className="plan-preview" aria-label="Generated plan">
          {rows.map((r, i) => <li key={i} className={`band-${r.band}`}><span className="t">{r.at}</span><span className="bar" /><span className="n">{r.name}</span><span className="lvl">{r.spm} spm · {r.len}</span></li>)}
        </ol>
      )}
    </div>
  );
}
