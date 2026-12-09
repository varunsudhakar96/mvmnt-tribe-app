import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { upcomingRuns, pastEvents, runDetail, runBySlug, checkInRun, shareRun, signUp, cancelSignup, claimPayment, setDonation, donor, payOnline, testPay, uploadSignupFile, priceFor, discounted, waiver, fmtTime, parseTime, pace, prefill, readScan, messageFor, runDate, runTime, formatPhone } from './api.js';
import { go, href } from './router.js';
import Badge from './Badge.jsx';
import { Ticket } from './Ticket.jsx';
import { amenity } from './amenities.jsx';
import { tool as toolFor } from './tools/index.jsx';

// A draft the organiser shared for testing: not listed anywhere, sign-ups and payments are tests.
const preview = (r) => r && r.published === false;
// A program whose first class has happened and that hasn't been ended.
export const ongoing = (r) => r && r.kind === 'program' && r.started && !r.ended;
const nextClass = (r) => (r?.next_class ? runDate(r.next_class, { weekday: 'short', day: 'numeric', month: 'short' }) : '');
const Scanner = lazy(() => import('./Scanner.jsx'));

const digits = (p) => String(p || '').replace(/\D/g, '').slice(-10);
// Checkbox answers are lists; everything else is text.
export const answerText = (v, f) => (f?.type === 'file' ? (v ? 'File uploaded' : '') : Array.isArray(v) ? v.join(', ') : String(v ?? ''));
const isBlank = (v) => (Array.isArray(v) ? v.length === 0 : !String(v ?? '').trim());
const isRun = (r) => (r?.kind ?? 'run') === 'run';
const isProgram = (r) => r?.kind === 'program';
const noun = (r) => (isProgram(r) ? 'program' : isRun(r) ? 'run' : 'event');
export const KIND_TAG = { event: 'Event', trek: 'Trek', program: 'Program' };
const DIFF = { easy: 'Easy', moderate: 'Moderate', hard: 'Hard', extreme: 'Extreme' };
export const trekInfo = (r) => [DIFF[r?.difficulty], r?.trek_km ? `${Number(r.trek_km)} km` : ''].filter(Boolean).join(' · ');
export const holding = (r) => r?.my_status === 'pending' || r?.my_status === 'confirmed';
const pending = (r) => r?.my_status === 'pending';
const online = (r) => r?.payment_mode === 'online';
const venueDue = (r) => r?.my_payment === 'venue';
const ticketScan = (r) => r?.checkin_mode === 'ticket' || r?.checkin_mode === 'both';
const venueScan = (r) => r?.checkin_mode !== 'ticket';
export const rupees = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const upiLink = (r) => `upi://pay?pa=${encodeURIComponent(r.upi_id)}&pn=${encodeURIComponent('Mvmnt Tribe')}&am=${priceFor(r)}&cu=INR&tn=${encodeURIComponent(r.name.slice(0, 40))}`;
const kmText = (n) => { const v = Number(n || 0); return Number.isInteger(v) ? String(v) : String(+v.toFixed(2)); };
const when = (r) => [runDate(r.date), runTime(r.time)].filter(Boolean).join(' · ');

export function Poster({ src, alt, className }) {
  if (!src) {
    return (
      <div className={`${className} poster-blank`} aria-hidden="true">
        <span>RUN</span>
      </div>
    );
  }
  return <img className={className} src={src} alt={alt} loading="lazy" />;
}

// ---------- Home section ----------
export function UpcomingRuns({ runs: given, error: givenError, reload } = {}) {
  const [own, setOwn] = useState(undefined);
  const [ownError, setOwnError] = useState('');
  const load = useCallback(async () => {
    if (reload) return reload();
    setOwnError('');
    try { setOwn(await upcomingRuns()); } catch (e) { setOwnError(messageFor(e.code)); }
  }, [reload]);
  useEffect(() => { if (given === undefined && !reload) load(); }, [load, given, reload]);
  const runs = given !== undefined ? given : own;
  const error = givenError || ownError;

  const live = (runs || []).filter(ongoing);
  const coming = (runs || []).filter((r) => !ongoing(r));
  return (
    <>
    {live.length > 0 && (
      <section aria-labelledby="ongoing" className="ongoing-section">
        <h2 className="section-title" id="ongoing">Ongoing</h2>
        <ul className="run-cards">
          {live.map((r) => (
            <li key={r.id}>
              <a className="run-card" href={href(`run/${r.id}`)}>
                <Poster src={r.poster_url} alt="" className="run-thumb" />
                <span className="run-card-copy">
                  <span className="run-when">
                    <span className="live-tag">In progress</span>
                    {KIND_TAG[r.kind] && <span className="kind-tag">{KIND_TAG[r.kind]}</span>}
                    {`Started ${runDate(r.date, { day: 'numeric', month: 'short' })}`}
                  </span>
                  <span className="run-name">{r.name}</span>
                  {r.venue && <span className="muted run-venue">{r.venue}</span>}
                  {r.kind === 'trek' && trekInfo(r) && <span className={`diff-tag diff-${r.difficulty || 'none'}`}>{trekInfo(r)}</span>}
                  <span className="muted run-venue">
                    {r.classes ? `${r.classes} classes` : ''}{r.my_classes ? ` · you've done ${r.my_classes}` : ''}
                    {r.class_today ? ' · class today' : r.next_class ? ` · next class ${nextClass(r)}` : ''}
                  </span>
                  {holding(r) ? <span className="signed-tag">✓ You're in</span> : <span className="muted small">Sign-ups closed</span>}
                </span>
                <span className="chev" aria-hidden="true">›</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    )}
    <section aria-labelledby="upcoming">
      <h2 className="section-title" id="upcoming">Coming up</h2>
      {error && (
        <p className="muted">
          {error} <button className="link inline" onClick={load}>Retry</button>
        </p>
      )}
      {!error && runs === undefined && <p className="muted">Loading runs…</p>}
      {runs && coming.length === 0 && <p className="muted">{live.length ? 'Nothing else posted yet.' : 'No runs posted yet. Check back soon.'}</p>}
      {runs && coming.length > 0 && (
        <ul className="run-cards">
          {coming.map((r) => (
            <li key={r.id}>
              <a className="run-card" href={href(`run/${r.id}`)}>
                <Poster src={r.poster_url} alt="" className="run-thumb" />
                <span className="run-card-copy">
                  <span className="run-when">
                    {r.is_today && <span className="today">Today</span>}
                    {KIND_TAG[r.kind] && <span className="kind-tag">{KIND_TAG[r.kind]}</span>}
                    {isProgram(r) ? `Starts ${when(r)}` : when(r)}
                  </span>
                  <span className="run-name">{r.name}</span>
                  {r.venue && <span className="muted run-venue">{r.venue}</span>}
                  {r.kind === 'trek' && trekInfo(r) && <span className={`diff-tag diff-${r.difficulty || 'none'}`}>{trekInfo(r)}</span>}
                  {isProgram(r) && r.classes && <span className="muted run-venue">{r.classes} classes{r.my_classes ? ` · you've done ${r.my_classes}` : ''}</span>}
                  {r.price > 0 && <span className="price-tag">{rupees(r.price)}</span>}
                  {r.signed_up && <span className="signed-tag">✓ Signed up</span>}
                  {pending(r) && <span className="signed-tag pending-tag">{venueDue(r) ? 'Signed up · pay at venue' : r.my_payment === 'claimed' ? 'Payment being checked' : 'Payment pending'}</span>}
                </span>
                <span className="chev" aria-hidden="true">›</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
    </>
  );
}

// ---------- Past events (home) ----------
export function PastEvents({ showAll = false }) {
  const [list, setList] = useState(undefined);
  const [all, setAll] = useState(showAll);
  useEffect(() => { pastEvents().then(setList).catch(() => setList([])); }, []);
  if (!list || list.length === 0) return null;
  const shown = all ? list : list.slice(0, 5);
  return (
    <section aria-labelledby="past" className="past-section">
      <h2 className="section-title" id="past">Past events</h2>
      <ul className="past-list">
        {shown.map((r) => (
          <li key={r.id}>
            <a href={href(`run/${r.id}`)}>
              <span className="past-copy">
                <span className="run-name">{r.name}</span>
                <span className="muted">
                  {KIND_TAG[r.kind] ? `${KIND_TAG[r.kind]} · ` : ''}{runDate(r.ended_on && isProgram(r) ? r.ended_on : r.date)}
                </span>
              </span>
              {r.checked_in || r.my_classes > 0
                ? <span className="signed-tag">{isProgram(r) ? `✓ ${r.my_classes}/${r.classes} classes` : '✓ Attended'}</span>
                : <span className="chev" aria-hidden="true">›</span>}
            </a>
          </li>
        ))}
      </ul>
      {list.length > 5 && !all && <button className="link inline" onClick={() => setAll(true)}>Show all {list.length}</button>}
    </section>
  );
}

// A program's progress: classes done, and the badge waiting at the end.
export function ProgramProgress({ run }) {
  const total = Number(run.classes || 0);
  const done = Math.min(total, Number(run.my_classes || 0));
  if (!total) return null;
  return (
    <section className="program-card" aria-label="Your progress">
      <div className="program-top">
        <div>
          <p className="eyebrow">Your classes</p>
          <p className="program-count"><strong>{done}</strong> of {total}</p>
        </div>
        {run.badge && <BadgeImg badge={run.badge} size={64} dim={!run.my_badge_earned} />}
      </div>
      <ol className="class-dots" aria-hidden="true">
        {Array.from({ length: total }, (_, i) => <li key={i} className={i < done ? 'on' : ''} />)}
      </ol>
      {run.badge && (
        <p className="muted">
          {run.my_badge_earned
            ? <>You've earned <strong>{run.badge.name}</strong>.</>
            : <>Check in to all {total} classes to earn <strong>{run.badge.name}</strong>.</>}
        </p>
      )}
      {!run.ended && (run.class_today ? <p className="muted small">Class today. Scan the venue QR to check in.</p>
        : run.next_class ? <p className="muted small">Next class {nextClass(run)}.</p> : null)}
    </section>
  );
}

export function BadgeImg({ badge, size = 72, dim = false }) {
  return (
    <span className={`badge-img${dim ? ' dim' : ''}`} style={{ width: size, height: size }}>
      {badge.image_url ? <img src={badge.image_url} alt={badge.name} /> : <span>{badge.name?.[0] || '★'}</span>}
    </span>
  );
}

// ---------- Run event page (public: works logged out) ----------
export function RunPage({ id: idProp, slug, profile }) {
  const loggedIn = Boolean(profile);
  const [run, setRun] = useState(undefined);
  const [error, setError] = useState('');
  const [cancelAsk, setCancelAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const id = idProp || run?.id;   // opened by short name: the id arrives with the event

  const refresh = useCallback(async () => {
    try { setRun((await (idProp ? runDetail(idProp) : runBySlug(slug))) ?? null); } catch (e) { setError(messageFor(e.code)); }
  }, [idProp, slug]);
  useEffect(() => { refresh(); }, [refresh]);

  async function cancel() {
    setBusy(true); setError('');
    try { setRun(await cancelSignup(id)); setCancelAsk(false); }
    catch (e) { setError(messageFor(e.code)); }
    finally { setBusy(false); }
  }

  const answered = run?.signed_up
    ? (run.signup_fields || []).filter((f) => !isBlank(run.my_answers?.[f.id]))
    : [];

  return (
    <main className="shell has-dock">
      <header className="topbar">
        <a className="link back" href={href('')}>‹ Home</a>
        <span className="top-actions">
          {run && <ShareButton run={run} />}
          {!loggedIn && <a className="link" href={href(`login?next=run/${id}`)}>Log in</a>}
        </span>
      </header>

      {error && <p className="error" role="alert">{error}</p>}
      {!error && run === undefined && <p className="muted">Loading…</p>}
      {!error && run === null && <p className="muted">{messageFor('run_not_found')}</p>}

      {run && run.theme === 'christmas' && <Snow />}
      {run && <BodyTheme theme={run.theme} />}
      {run && (
        <article className={`event${run.theme && run.theme !== 'none' ? ` theme-${run.theme}` : ''}`}>
          {run.poster_url && <img className="event-poster" src={run.poster_url} alt={`${run.name} poster`} />}
          <div className="event-copy">
            {preview(run) && <p className="preview-banner">Preview · not live yet. Sign-ups here are tests and don't count.</p>}
            {run.ended && <p className="ended-banner">{isProgram(run) ? 'Program ended' : 'Ended'}</p>}
            {ongoing(run) && <p className="live-banner">In progress · started {runDate(run.date, { day: 'numeric', month: 'short' })}{run.class_today ? ' · class today' : run.next_class ? ` · next class ${nextClass(run)}` : ''}</p>}
            {run.ended ? null : run.checked_in ? (
              <p className="signed-banner"><span aria-hidden="true">✓</span> {isRun(run) ? `Run logged · ${kmText(run.my_checkin_km)} km` : isProgram(run) ? 'Checked in today' : 'Checked in'}</p>
            ) : run.signed_up && !run.is_past ? (
              <p className="signed-banner"><span aria-hidden="true">✓</span> You're signed up</p>
            ) : pending(run) && !run.is_past && (
              <p className="pending-banner">{venueDue(run) ? `Signed up · pay ${rupees(priceFor(run))} at the venue` : run.my_payment === 'claimed' ? 'Waiting for payment confirmation' : 'Payment pending'}</p>
            )}
            <p className="eyebrow">
              {run.is_today && !isProgram(run) && <span className="today">Today</span>}
              {KIND_TAG[run.kind] && <span className="kind-tag">{KIND_TAG[run.kind]}</span>}
              {run.theme === 'christmas' && <span className="xmas-tag">Christmas special</span>}
              {isProgram(run) ? `${run.is_today || run.check_in_live || run.is_past ? 'Started' : 'Starts'} ${when(run)}` : when(run)}
            </p>
            <h1 className="display">{run.name}</h1>
            {run.venue && (
              <div className="venue">
                <span className="venue-name">{run.venue}</span>
                {run.map_url && (
                  <a className="link inline" href={run.map_url} target="_blank" rel="noreferrer">Open in Maps</a>
                )}
              </div>
            )}
            {!run.venue && run.map_url && (
              <a className="link inline" href={run.map_url} target="_blank" rel="noreferrer">Open in Maps</a>
            )}
            {run.description && <p className="event-desc">{run.description}</p>}
            {Array.isArray(run.route_points) && run.route_points.length > 0 && <RouteSection point={run.route_points[0]} />}
            {Array.isArray(run.amenities) && run.amenities.length > 0 && <Included keys={run.amenities} />}
            {isProgram(run) && run.classes && !run.my_classes && !holding(run) && (
              <p className="spots">{run.classes} classes{run.badge ? ` · finish them all to earn ${run.badge.name}` : ''}</p>
            )}
            {isProgram(run) && (run.my_classes > 0 || holding(run)) && <ProgramProgress run={run} />}
            {run.price > 0 && !holding(run) && !run.is_past && (
              <p className="spots">{rupees(run.price)}{online(run) ? (run.pay_at_venue ? ' · pay in the app or at the venue' : ' · pay in the app to book') : ' · pay after you sign up'}</p>
            )}
            {!run.is_past && run.signup_enabled && run.capacity != null && !holding(run) && run.spots_left <= 3 && (
              <p className={`spots${run.spots_left > 0 ? ' few-left' : ''}`}>{run.spots_left > 1 ? `Only ${run.spots_left} spots left` : run.spots_left === 1 ? 'Last spot left' : 'Sold out.'}</p>
            )}
            {run.kind === 'trek' && trekInfo(run) && <p className="spots"><span className={`diff-tag diff-${run.difficulty || 'none'}`}>{trekInfo(run)}</span></p>}
            {run.is_past && <p className="note">This {noun(run)} has {run.ended ? 'ended' : 'finished'}.</p>}
            {!run.is_past && !run.check_in_live && !run.signed_up && run.can_attend && venueScan(run) && (
              <p className="hint">{isProgram(run) ? 'Check-in opens at the first class.' : 'Check-in opens on the day.'} Scan the QR at the venue to check in.</p>
            )}
            {isProgram(run) && run.check_in_live && !run.checked_in && venueScan(run) && <p className="hint">Scan the QR at each class to check in.</p>}
            {holding(run) && !run.is_past && !venueScan(run) && <p className="hint">The organiser scans your ticket at the door{isProgram(run) ? ' at every class' : ''}.</p>}
            {run.is_today && !run.can_attend && <p className="hint">Check-in isn't open yet.</p>}
            {run.checked_in && run.is_today && isRun(run) && (
              <p className="hint">Wrong distance? Tap Attend run and scan the QR again to fix it.</p>
            )}

            {holding(run) && run.price > 0 && !run.is_past && <PayCard run={run} onChange={setRun} />}
            {holding(run) && run.donation_on && !run.is_past && <DonateCard run={run} onChange={setRun} />}
            {run.signed_up && !run.ended && toolFor(run.tool) && <ToolCard run={run} />}

            {holding(run) && !run.is_past && !(run.checked_in && !isProgram(run)) && !(isProgram(run) && run.my_classes > 0) && (
              <div className="my-signup">
                {answered.length > 0 && (
                  <dl className="confirm-facts">
                    {answered.map((f) => (
                      <div key={f.id}><dt>{f.label}</dt><dd>{f.type === 'file' ? '✓ Uploaded' : answerText(run.my_answers[f.id])}</dd></div>
                    ))}
                  </dl>
                )}
                <div className="row">
                  {run.my_ticket && <a className="link inline" href={href(`run/${run.id}/ticket`)}>My ticket</a>}
                  {(run.signup_fields || []).length > 0 && (
                    <a className="link inline" href={href(`run/${run.id}/signup`)}>Change answers</a>
                  )}
                  {!cancelAsk && <button className="link inline" onClick={() => setCancelAsk(true)}>Can't make it?</button>}
                </div>
                {cancelAsk && (
                  <div className="stack">
                    <p className="muted">Cancel your sign-up? You can sign up again later{run.capacity != null ? ' if spots are left' : ''}.</p>
                    <button className="btn ghost" onClick={cancel} disabled={busy}>{busy ? 'Cancelling…' : 'Yes, cancel my sign-up'}</button>
                    <button className="link" onClick={() => setCancelAsk(false)}>Keep my spot</button>
                  </div>
                )}
              </div>
            )}
          </div>

          <RunActions run={run} loggedIn={loggedIn} />
        </article>
      )}
    </main>
  );
}

function PayCard({ run, onChange }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const status = run.my_payment || 'none';
  if (online(run)) {
    if (status === 'confirmed') return <p className="pay-done"><span aria-hidden="true">✓</span> Paid {rupees(priceFor(run))}{run.my_discount ? ` (${run.my_discount.pct}% ${run.my_discount.name} discount)` : ''}. Thank you.</p>;
    if (status !== 'venue') return null; // a checkout in progress is nothing yet
    const pay = async () => {
      setBusy(true); setErr('');
      try { onChange(await (preview(run) ? testPay(run.id) : payOnline(run.id))); }
      catch (e) { setErr(messageFor(e.code)); }
      finally { setBusy(false); }
    };
    return (
      <section className="pay-card" aria-labelledby="pay-title">
        <h2 className="section-title" id="pay-title">Pay at the venue</h2>
        <p className="muted">You've chosen to pay {rupees(priceFor(run))}{run.my_discount ? ` (${run.my_discount.pct}% off with your ${run.my_discount.name} badge)` : ''} at the venue. You can also pay now in the app if that's easier.</p>
        <button className="btn ghost" onClick={pay} disabled={busy}>{busy ? 'Opening payment…' : `Pay ${rupees(priceFor(run))} now${preview(run) ? ' (test)' : ''}`}</button>
        {err && <p className={err === messageFor('payment_cancelled') ? 'note' : 'error'} role="alert">{err}</p>}
      </section>
    );
  }
  async function claim() {
    setBusy(true); setErr('');
    try { onChange(await claimPayment(run.id)); } catch (e) { setErr(messageFor(e.code)); } finally { setBusy(false); }
  }
  if (status === 'confirmed') {
    return <p className="pay-done"><span aria-hidden="true">✓</span> Paid {rupees(priceFor(run))}. Thank you.</p>;
  }
  return (
    <section className="pay-card" aria-labelledby="pay-title">
      <h2 className="section-title" id="pay-title">Pay {rupees(priceFor(run))}</h2>
      {run.my_discount && <p className="muted small">{rupees(run.price)} less {run.my_discount.pct}% with your {run.my_discount.name} badge.</p>}
      {status === 'claimed' ? (
        <p className="muted">Thanks. We're checking your payment. Your spot is confirmed as soon as the organiser marks it paid.</p>
      ) : (
        <p className="muted">Your spot is held. Pay with any UPI app, then tap “I've paid”.</p>
      )}
      {status === 'none' && run.payment_qr_url && <img className="pay-qr" src={run.payment_qr_url} alt="Payment QR code" />}
      {status === 'none' && run.upi_id && <a className="btn" href={upiLink(run)}>Pay with UPI app</a>}
      {status === 'none' && run.payment_qr_url && (
        <a className="link inline center-link" href={run.payment_qr_url} download target="_blank" rel="noreferrer">
          Save the QR to pay from another app
        </a>
      )}
      {status === 'none' && run.upi_id && <p className="hint center">UPI ID: <strong>{run.upi_id}</strong></p>}
      {status === 'none' && (
        <button className={run.upi_id ? 'btn ghost' : 'btn'} onClick={claim} disabled={busy}>{busy ? 'Saving…' : "I've paid"}</button>
      )}
      {err && <p className="error" role="alert">{err}</p>}
    </section>
  );
}

// Participation terms with a required tick. Shown until the member has agreed to the current version.
export function Terms({ terms, agreed, onChange }) {
  const [open, setOpen] = useState(false);
  if (terms === null) return <p className="muted small">Loading the participation terms…</p>;
  const paras = String(terms.text || '').split(/\n\s*\n/).filter(Boolean);
  const long = (terms.text || '').length > 420;
  return (
    <section className="terms" aria-labelledby="terms-h">
      <h2 className="section-title" id="terms-h">Before you take part</h2>
      <div className={`terms-text${long && !open ? ' clipped' : ''}`}>
        {paras.length ? paras.map((t, i) => <p key={i}>{t}</p>) : <p className="muted">Terms unavailable right now. You can still continue.</p>}
      </div>
      {long && !open && <button type="button" className="link inline" onClick={() => setOpen(true)}>Read all</button>}
      <label className="agree-row">
        <input type="checkbox" checked={!!agreed} onChange={(e) => onChange(e.target.checked)} />
        <span>I've read this and I agree. I understand there's a risk of injury and I'm taking part by my own choice.</span>
      </label>
    </section>
  );
}

export function ShareButton({ run, className = 'share-btn', label = 'Share' }) {
  const [note, setNote] = useState('');
  async function share() {
    const r = await shareRun(run);
    if (r === 'copied') { setNote('Link copied'); setTimeout(() => setNote(''), 2200); }
  }
  return (
    <button type="button" className={className} onClick={share} aria-label={`Share ${run.name}`}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" /></svg>
      <span>{note || label}</span>
    </button>
  );
}

function RunActions({ run, loggedIn }) {
  if (run.is_past) return null;
  // Programs: check-in is only for people who are signed up.
  const attendLive = run.check_in_live && venueScan(run) && (!isProgram(run) || holding(run) || run.my_classes > 0);
  const checkedIn = run.checked_in;
  const attendLabel = isRun(run) ? 'Attend run' : isProgram(run) ? 'Check in to class' : 'Check in';
  const attendLocked = !attendLive && run.signed_up && venueScan(run) && (isProgram(run) || !run.is_today);
  const showTicket = holding(run) && !venueScan(run) && !(checkedIn && !isProgram(run));
  const open = run.signups_open ?? run.signup_enabled;
  const closedNow = ongoing(run) && !open && !holding(run) && !(run.my_classes > 0); // started, no late joining
  const canSignup = open && !holding(run) && !checkedIn && !(run.my_classes > 0);
  const full = canSignup && run.capacity != null && run.spots_left <= 0;
  if (!attendLive && !attendLocked && !canSignup && !showTicket && !closedNow) return null;
  const to = (path) => (loggedIn ? href(path) : href(`login?next=${path}`));
  return (
    <div className="dock">
      <div className="dock-inner">
        {attendLive && !(checkedIn && !isRun(run)) && <a className={checkedIn ? 'btn ghost' : 'btn'} href={to(`run/${run.id}/scan`)}>{checkedIn ? 'Scan again to fix distance' : attendLabel}</a>}
        {attendLive && checkedIn && isProgram(run) && <button className="btn" disabled>Checked in today ✓</button>}
        {showTicket && <a className="btn" href={href(`run/${run.id}/ticket`)}>Show my ticket</a>}
        {attendLocked && (
          <div className="locked">
            <button className="btn" disabled aria-describedby="attend-note">{attendLabel}</button>
            <p className="hint" id="attend-note">{isProgram(run) ? 'Activates at the first class.' : 'Activates on the day.'} Scan the QR at the venue to check in.</p>
          </div>
        )}
        {closedNow && (
          <div className="locked">
            <button className="btn" disabled>Sign-ups closed</button>
            <p className="hint">This program is already under way.</p>
          </div>
        )}
        {canSignup && (full
          ? <button className="btn" disabled>Sold out</button>
          : run.donation_on && !attendLive
            ? (
              <div className="cause-cta">
                <a className="btn cause" href={to(`run/${run.id}/signup`)}><span className="shine" aria-hidden="true" />Sign up</a>
                <p className="cause-line">{run.cause}</p>
              </div>
            )
          : run.cause && !attendLive
            ? (
              <div className="cause-cta">
                <a className="btn cause" href={to(`run/${run.id}/signup`)}>
                  <span className="shine" aria-hidden="true" />
                  <LeafIcon />Sign up
                </a>
                <p className="cause-line">{run.cause}</p>
              </div>
            )
            : <a className={attendLive ? 'btn ghost' : 'btn'} href={to(`run/${run.id}/signup`)}>Sign up</a>)}
        {!loggedIn && (canSignup || attendLive) && (
          <p className="hint center">You'll log in with your number first.</p>
        )}
      </div>
    </div>
  );
}

// ---------- Sign-up form ----------
export function SignupPage({ id, profile }) {
  const [run, setRun] = useState(undefined);
  const [answers, setAnswers] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [missing, setMissing] = useState([]);
  const [uploading, setUploading] = useState([]);
  const [disc, setDisc] = useState(''); // chosen badge discount key, '' = none
  const [terms, setTerms] = useState(null);   // participation terms, when they still need agreeing
  const [agreed, setAgreed] = useState(false);
  const [wantsDonate, setWantsDonate] = useState(false); // set by the button they press at the bottom of the form
  const [donating, setDonating] = useState(false); // after sign-up: show the donate screen before the ticket

  useEffect(() => {
    runDetail(id)
      .then((r) => { setRun(r); setAnswers(r?.my_answers || {}); setDisc(r?.my_discount?.key || '');
        if (r && r.waiver_required && !r.waiver_ok) waiver().then(setTerms).catch(() => setTerms({ text: '', version: '' })); })
      .catch((e) => setError(messageFor(e.code)));
  }, [id]);

  const fields = run?.signup_fields || [];
  const set = (fid, v) => { setAnswers((a) => ({ ...a, [fid]: v })); setMissing((m) => m.filter((x) => x !== fid)); setError(''); };

  const payFirst = run && run.price > 0 && online(run) && !holding(run);
  // Badge discounts: offered on paid events to members who hold one, until the booking is locked by a payment.
  const offers = (run?.my_discounts || []);
  const canDiscount = run && run.price > 0 && offers.length > 0 && (!holding(run) || (pending(run) && run.my_payment === 'none' && !online(run)));
  const chosen = canDiscount ? offers.find((o) => o.key === disc) : null;
  const due = run ? (canDiscount ? discounted(run.price, chosen?.pct) : priceFor(run)) : 0;
  const needTerms = run && run.waiver_required && !run.waiver_ok && !holding(run);

  async function submit(e, how = 'default') {
    e?.preventDefault?.();
    const donate = how === 'donate';
    if (donate) setWantsDonate(true);
    const miss = fields.filter((f) => f.required && isBlank(answers[f.id])).map((f) => f.id);
    setMissing(miss);
    if (miss.length) { setError(messageFor('answer_required')); return; }
    if (needTerms && !agreed) { setError(messageFor('waiver_required')); return; }
    setBusy(how); setError('');
    try {
      const clean = Object.fromEntries(fields
        .map((f) => [f.id, f.type === 'checkboxes' ? (answers[f.id] || []) : String(answers[f.id] ?? '').trim()])
        .filter(([, v]) => !isBlank(v)));
      if (payFirst && how === 'pay') {
        const held = await signUp(id, clean, false, canDiscount ? disc : null, agreed); // reserve the spot while they pay (invisible unless paid)
        if (held.signed_up) { setDone(held); return; }                            // a 100% badge discount: nothing to pay
        try { setDone(await (preview(run) ? testPay(id) : payOnline(id))); }
        catch (err) {
          if (err.code === 'payment_cancelled') await cancelSignup(id).catch(() => {});
          throw err;
        }
      } else {
        let r = await signUp(id, clean, payFirst && how === 'venue', canDiscount ? disc : null, agreed);
        if (donate && r.donation_on && r.my_donation === 'none') {
          try { r = await setDonation(id, 'pledged'); } catch { /* the sign-up stands; they can donate from the event page */ }
        }
        if (donate && r.donation_on && r.my_donation === 'pledged') setDonating(true);
        setDone(r);
      }
    } catch (err) {
      setError(messageFor(err.code));
    } finally {
      setBusy('');
    }
  }

  if (done && pending(done) && !online(done)) return <PendingScreen run={done} onChange={setDone} onDone={() => go(`run/${id}`)} />;
  if (done && donating && done.donation_on) return <DonateScreen run={done} onChange={setDone} onDone={() => setDonating(false)} />;
  if (done) return <Ticket run={done} name={profile?.name} onDone={() => go(`run/${id}`)} />;

  const editing = holding(run);
  const closed = run && (run.is_past || !(run.signups_open ?? run.signup_enabled)) && !holding(run);
  const full = run && !editing && run.capacity != null && run.spots_left <= 0;

  return (
    <main className="shell">
      <header className="topbar"><a className="link back" href={href(`run/${id}`)}>‹ Back</a></header>
      {error && !run && <p className="error" role="alert">{error}</p>}
      {run === undefined && !error && <p className="muted">Loading…</p>}
      {run === null && <p className="muted">{messageFor('run_not_found')}</p>}
      {run && (
        <form className="stack" onSubmit={submit} noValidate>
          <div>
            <p className="eyebrow">{when(run)}</p>
            <h1 className="display">{editing ? 'Your answers' : 'Sign up'}</h1>
            <p className="lede">{run.name}</p>
          </div>
          <div className="as-who">
            <span className="muted">Signing up as</span>
            <strong>{profile?.name}</strong>
            <span className="muted tabular">{formatPhone(digits(profile?.phone))}</span>
          </div>

          {closed && <p className="note">{messageFor(run.is_past ? 'run_over' : ongoing(run) && run.signup_enabled ? 'program_started' : 'signups_closed')}</p>}
          {full && <p className="note">{messageFor('run_full')}</p>}

          {!closed && !full && fields.map((f) => (
            <Question key={f.id} f={f} value={answers[f.id] ?? ''} onChange={(v) => set(f.id, v)} invalid={missing.includes(f.id)} eventId={id}
                      onBusy={(b) => setUploading((u) => (b ? [...u, f.id] : u.filter((x) => x !== f.id)))} />
          ))}

          {!closed && !full && canDiscount && (
            <fieldset className="field discount-pick">
              <legend className="label">Badge discount</legend>
              <span className="hint">You've earned {offers.length === 1 ? 'a discount' : 'discounts'}. Use one per booking, or none.</span>
              <div className="disc-list" role="radiogroup" aria-label="Badge discount">
                <button type="button" role="radio" aria-checked={!chosen} className={`disc-opt${!chosen ? ' on' : ''}`} onClick={() => setDisc('')}>
                  <span className="disc-copy"><strong>No discount</strong><small>Pay the full {rupees(run.price)}</small></span>
                </button>
                {offers.map((o) => (
                  <button key={o.key} type="button" role="radio" aria-checked={chosen?.key === o.key} className={`disc-opt${chosen?.key === o.key ? ' on' : ''}`} onClick={() => setDisc(o.key)}>
                    {o.kind === 'run' ? <Badge tier={o.key} size={36} /> : <BadgeImg badge={o} size={36} />}
                    <span className="disc-copy"><strong>{o.name}{o.kind === 'run' ? ' badge' : ''} · {o.pct}% off</strong><small>Pay {rupees(discounted(run.price, o.pct))} instead of {rupees(run.price)}</small></span>
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          {!closed && !full && needTerms && <Terms terms={terms} agreed={agreed} onChange={setAgreed} />}

          {error && run && <p className={error === messageFor('payment_cancelled') ? 'note' : 'error'} role="alert">{error}</p>}
          {!closed && !full && !payFirst && run.donation_on && !editing && (
            <div className="stack tight donate-choice">
              <button className="btn cause" type="button" onClick={(e) => submit(e, 'donate')} disabled={!!busy || uploading.length > 0 || (needTerms && !agreed)}>
                <span className="shine" aria-hidden="true" /><LeafIcon />
                {busy === 'donate' ? 'Saving…' : uploading.length ? 'Uploading…' : needTerms ? 'Agree, sign up & donate' : 'Sign up & donate'}
              </button>
              <p className="cause-line">{run.cause}</p>
              <button className="btn ghost" type="submit" disabled={!!busy || uploading.length > 0 || (needTerms && !agreed)}>
                {busy === 'default' ? 'Saving…' : needTerms ? 'Agree & sign up without donating' : 'Sign up without donating'}
              </button>
            </div>
          )}
          {!closed && !full && !payFirst && !(run.donation_on && !editing) && (
            <button className="btn" type="submit" disabled={!!busy || uploading.length > 0 || (needTerms && !agreed)}>
              {busy ? 'Saving…' : uploading.length ? 'Uploading…' : editing ? 'Save answers' : needTerms ? 'Agree & sign up' : 'Confirm sign-up'}
            </button>
          )}
          {!closed && !full && payFirst && (
            <div className="stack tight">
              <button className="btn" type="button" onClick={(e) => submit(e, 'pay')} disabled={!!busy || uploading.length > 0 || (needTerms && !agreed)}>
                {busy === 'pay' ? 'Opening payment…' : uploading.length ? 'Uploading…' : (due === 0 ? 'Sign up free with badge' : `${needTerms ? 'Agree & sign up' : 'Sign up'} · ${rupees(due)}${preview(run) ? ' (test)' : ''}`)}
              </button>
              {run.pay_at_venue && (
                <button className="btn ghost" type="button" onClick={(e) => submit(e, 'venue')} disabled={!!busy || uploading.length > 0 || (needTerms && !agreed)}>
                  {busy === 'venue' ? 'Saving…' : 'Sign up, pay at the venue'}
                </button>
              )}
              <p className="hint center">{preview(run)
                ? 'Preview: no money is charged. The booking is a test and is cleared when the event goes live.'
                : `Your spot is booked only once you pay${run.pay_at_venue ? ', or choose to pay at the venue' : ''}. Secure payment by Razorpay.`}</p>
            </div>
          )}
        </form>
      )}
    </main>
  );
}

function Question({ f, value, onChange, invalid, eventId, onBusy }) {
  const id = `q-${f.id}`;
  const label = <>{f.label}{f.required && <span className="req"> *</span>}</>;
  if (f.type === 'file') return <FileQuestion id={id} label={label} value={value} onChange={onChange} invalid={invalid} eventId={eventId} onBusy={onBusy} />;
  if (f.type === 'checkboxes') {
    const picked = Array.isArray(value) ? value : [];
    const toggle = (o) => onChange(picked.includes(o) ? picked.filter((x) => x !== o) : (f.options || []).filter((x) => x === o || picked.includes(x)));
    return (
      <fieldset className="field choice" aria-invalid={invalid}>
        <legend className="label">{label}<span className="hint"> · pick any</span></legend>
        <div className="options stacked">
          {(f.options || []).map((o) => (
            <label key={o} className={`option box${picked.includes(o) ? ' on' : ''}`}>
              <input type="checkbox" value={o} checked={picked.includes(o)} onChange={() => toggle(o)} />
              <span><i aria-hidden="true" />{o}</span>
            </label>
          ))}
        </div>
        {invalid && <span className="error small">Tick at least one.</span>}
      </fieldset>
    );
  }
  if (f.type === 'choice' || f.type === 'yes_no') {
    const opts = f.type === 'yes_no' ? ['Yes', 'No'] : f.options || [];
    return (
      <fieldset className="field choice" aria-invalid={invalid}>
        <legend className="label">{label}</legend>
        <div className="options">
          {opts.map((o) => (
            <label key={o} className={`option${value === o ? ' on' : ''}`}>
              <input type="radio" name={id} value={o} checked={value === o} onChange={() => onChange(o)} />
              <span>{o}</span>
            </label>
          ))}
        </div>
        {invalid && <span className="error small">Pick one.</span>}
      </fieldset>
    );
  }
  return (
    <label className="field" htmlFor={id}>
      <span className="label">{label}</span>
      {f.type === 'long_text'
        ? <textarea id={id} className="input area" rows={3} value={value} maxLength={1000} onChange={(e) => onChange(e.target.value)} aria-invalid={invalid} />
        : <input id={id} className="input" value={value} maxLength={1000}
                 type={f.type === 'number' ? 'text' : 'text'} inputMode={f.type === 'number' ? 'decimal' : undefined}
                 onChange={(e) => onChange(e.target.value)} aria-invalid={invalid} />}
      {invalid && <span className="error small">This one's required.</span>}
    </label>
  );
}

function FileQuestion({ id, label, value, onChange, invalid, eventId, onBusy }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [picked, setPicked] = useState(null); // { name, preview }
  const ref = useRef(null);
  async function pick(e) {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    setBusy(true); setErr(''); onBusy?.(true);
    try {
      const path = await uploadSignupFile(eventId, file);
      const preview = /^image\/(jpeg|png|webp)$/.test(file.type) ? URL.createObjectURL(file) : null;
      setPicked({ name: file.name, preview, pdf: file.type === 'application/pdf' });
      onChange(path);
    } catch (x) { setErr(messageFor(x.code)); } finally { setBusy(false); onBusy?.(false); }
  }
  const has = Boolean(value);
  return (
    <div className="field" aria-invalid={invalid}>
      <span className="label" id={`${id}-l`}>{label}</span>
      <button type="button" className={`file-pick${has ? ' has' : ''}`} onClick={() => ref.current?.click()} disabled={busy} aria-labelledby={`${id}-l`}>
        {busy ? <span>Uploading…</span>
          : has ? (
            <span className="file-done">
              {picked?.preview ? <img src={picked.preview} alt="" /> : <span className="file-icon" aria-hidden="true">{picked?.pdf ? 'PDF' : '✓'}</span>}
              <span className="file-name">{picked?.name || 'File uploaded'}<small>Tap to replace</small></span>
            </span>
          ) : <span>Choose a photo or PDF</span>}
      </button>
      <input id={id} ref={ref} type="file" accept="image/*,application/pdf" hidden onChange={pick} />
      <span className="hint">Photo or PDF, up to 10 MB. Only you and the organisers can see it.</span>
      {err && <span className="error small">{err}</span>}
      {invalid && !err && <span className="error small">Upload a file.</span>}
    </div>
  );
}

function PendingScreen({ run, onChange, onDone }) {
  const claimed = run.my_payment === 'claimed';
  return (
    <main className="shell confirm">
      <div className="confirm-body pending-body">
        <p className="pending-banner">{claimed ? 'Waiting for confirmation' : 'Pending'}</p>
        <h1 className="display">{claimed ? 'Payment sent.' : 'One last step.'}</h1>
        <p className="lede">
          {claimed
            ? <>We're checking your payment for <strong>{run.name}</strong>. You'll show as signed up once it's confirmed.</>
            : <>Your spot for <strong>{run.name}</strong> is held{run.payment_mode === 'online' ? ' for 30 minutes' : ''}. Pay {rupees(priceFor(run))} to confirm it.</>}
        </p>
        <dl className="confirm-facts">
          <div><dt>When</dt><dd>{when(run) || runDate(run.date)}</dd></div>
          {run.venue && <div><dt>Where</dt><dd>{run.venue}</dd></div>}
        </dl>
        <PayCard run={run} onChange={onChange} />
      </div>
      <button className={claimed ? 'btn' : 'btn ghost'} onClick={onDone}>{claimed ? 'Done' : "I'll pay later"}</button>
    </main>
  );
}

// ---------- Attend: scan the venue QR ----------
export function ScanPage({ id, profile }) {
  const [state, setState] = useState({ phase: 'scan' });
  const me = { name: profile?.name, phone: digits(profile?.phone) };

  async function handle(text) {
    const s = readScan(text);
    if (s.kind === 'form') {
      setState({ phase: 'going' });
      window.location.assign(prefill(s.url, me));
      return;
    }
    if (s.kind !== 'checkin') {
      setState({ phase: 'error', message: messageFor('not_qr') });
      return;
    }
    go(`run/${s.id}/checkin?c=${s.code}`);
  }

  return (
    <main className="shell scan-shell">
      <header className="topbar">
        <a className="link back" href={href(`run/${id}`)}>‹ Back</a>
      </header>
      <h1 className="display">Scan the QR</h1>
      <p className="lede">Point your camera at the Mvmnt Tribe code at the start line.</p>

      {state.phase === 'scan' && (
        <Suspense fallback={<div className="scanner" />}>
          <Scanner onResult={handle} onError={(code) => setState({ phase: 'error', message: messageFor(code), camera: true })} />
        </Suspense>
      )}
      {state.phase === 'going' && <p className="status">Checking you in…</p>}
      {state.phase === 'error' && (
        <div className="stack scan-error">
          <p className="error" role="alert">{state.message}</p>
          {!state.camera && <button className="btn" onClick={() => setState({ phase: 'scan' })}>Scan again</button>}
          <button className="btn ghost" onClick={() => go(`run/${id}`)}>Back</button>
        </div>
      )}
    </main>
  );
}

// Opened by scanning the venue QR with the phone's own camera: #/run/<id>/checkin?c=<code>
export function CheckInPage({ id, code, onLogged }) {
  const [run, setRun] = useState(undefined);
  const [km, setKm] = useState('');
  const [time, setTime] = useState(''); // optional finish time, mm:ss
  const [terms, setTerms] = useState(null);
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    runDetail(id)
      .then((r) => {
        setRun(r);
        if (r) { setKm(kmText(r.my_checkin_km ?? r.run_km ?? 5)); if (r.my_checkin_time) setTime(fmtTime(r.my_checkin_time)); }
        if (r && r.waiver_required && !r.waiver_ok) waiver().then(setTerms).catch(() => setTerms({ text: '', version: '' }));
        if (r && !venueScan(r)) setError(messageFor('ticket_only'));
        else if (r && isProgram(r) && !r.ended && !(holding(r) || r.my_classes > 0)) setError(messageFor('program_not_joined'));
        else if (r && !r.check_in_live) setError(messageFor(r.ended ? 'event_ended' : isProgram(r) && !r.is_past ? (r.started ? 'not_class_day' : 'program_not_started') : 'not_today'));
      })
      .catch((e) => setError(messageFor(e.code)));
  }, [id]);

  const step = (d) => setKm((v) => kmText(Math.min(60, Math.max(0.5, (Number(v) || 0) + d))));

  async function log() {
    const n = isRun(run) ? Number(km) : null;
    if (isRun(run) && !(n >= 0.5 && n <= 60)) { setError(messageFor('bad_distance')); return; }
    if (needTerms && !agreed) { setError(messageFor('waiver_required')); return; }
    const secs = isRun(run) && run.pb_run ? parseTime(time) : null;
    if (Number.isNaN(secs) || (secs && (secs < 60 || secs < n * 120))) { setError(messageFor('bad_time')); return; }
    setBusy(true); setError('');
    try { setResult(await checkInRun(id, code, n, agreed, secs)); onLogged?.(); }
    catch (e) { setError(messageFor(e.code)); }
    finally { setBusy(false); }
  }

  if (result) return <RunLogged r={result} onDone={() => go('')} />;

  const blocked = run === null || (run && (!run.check_in_live || !venueScan(run) || (isProgram(run) && !(holding(run) || run.my_classes > 0))));
  const needTerms = run && run.waiver_required && !run.waiver_ok;
  return (
    <main className="shell">
      <header className="topbar"><a className="link back" href={href(`run/${id}`)}>‹ Back</a></header>
      {run === undefined && !error && <p className="muted">Loading…</p>}
      {run === null && <p className="error" role="alert">{messageFor('run_not_found')}</p>}
      {run && (
        <div className="stack">
          <div>
            <p className="eyebrow">{run.checked_in && isRun(run) ? 'Fix your distance' : isProgram(run) ? `Class ${Math.min(Number(run.classes || 1), Number(run.my_classes || 0) + (run.checked_in ? 0 : 1))} of ${run.classes}` : 'Check in'}</p>
            <h1 className="display">{run.name}</h1>
            {run.venue && <p className="lede">{run.venue}</p>}
          </div>
          {!blocked && isRun(run) && (
            <div className="distance">
              <span className="label" id="km-label">How far did you run?</span>
              <div className="stepper" role="group" aria-labelledby="km-label">
                <button type="button" onClick={() => step(-0.5)} aria-label="Less">−</button>
                <input inputMode="decimal" value={km} aria-label="Distance in km"
                       onChange={(e) => setKm(e.target.value.replace(/[^0-9.]/g, '').slice(0, 5))} />
                <button type="button" onClick={() => step(0.5)} aria-label="More">+</button>
              </div>
              <span className="hint center">km · today's route is {kmText(run.run_km)} km</span>
            </div>
          )}
          {!blocked && isRun(run) && run.pb_run && (
            <label className="field time-field pb-field">
              <span className="label">Your time today <span className="muted">(personal best run)</span></span>
              <input className="input" inputMode="numeric" placeholder="28:30" value={time} aria-label="Finish time, minutes and seconds"
                     onChange={(e) => setTime(e.target.value.replace(/[^0-9:]/g, '').slice(0, 8))} />
              <span className="hint">Minutes:seconds from your watch. {parseTime(time) > 0 && Number(km) > 0 ? `That's ${pace(parseTime(time), km)}.` : 'Beat your 5K PB and your profile updates.'}</span>
            </label>
          )}
          {!blocked && needTerms && <Terms terms={terms} agreed={agreed} onChange={setAgreed} />}
          {error && <p className="error" role="alert">{error}</p>}
          {!blocked && <button className="btn" onClick={log} disabled={busy || (needTerms && !agreed)}>{busy ? 'Checking in…' : needTerms ? (isRun(run) ? 'Agree & log my run' : 'Agree & check me in') : isRun(run) ? 'Log my run' : 'Check me in'}</button>}
          {blocked && <a className="btn ghost" href={href(`run/${id}`)}>See the {run ? noun(run) : 'event'}</a>}
        </div>
      )}
    </main>
  );
}

function RunLogged({ r, onDone }) {
  if (r.kind === 'program') {
    const total = Number(r.classes || 0);
    const done = Math.min(total || Infinity, Number(r.done || 0));
    return (
      <main className="shell confirm">
        <div className="confirm-body">
          <div className="tick" aria-hidden="true"><svg viewBox="0 0 52 52"><path d="M14 27l8 8 16-18" /></svg></div>
          <h1 className="display">{r.first_time ? `Class ${done} done.` : 'Already in today.'}</h1>
          <p className="lede">{r.first_time ? <>You're checked in to <strong>{r.run}</strong>.</> : <>You'd already checked in to <strong>{r.run}</strong> today. One check-in per class.</>}</p>
          {r.next_class && <p className="muted">Next class {runDate(r.next_class, { weekday: 'long', day: 'numeric', month: 'short' })}.</p>}
          {total > 0 && (
            <>
              <p className="logged-km">{done}<span>of {total}</span></p>
              <ol className="class-dots" aria-label={`${done} of ${total} classes`}>
                {Array.from({ length: total }, (_, i) => <li key={i} className={i < done ? 'on' : ''} />)}
              </ol>
            </>
          )}
          {r.badge_earned && r.badge && (
            <div className="unlock" role="status">
              <BadgeImg badge={r.badge} size={96} />
              <div>
                <p className="eyebrow">New badge</p>
                <p className="badge-name">{r.badge.name}</p>
                <p className="muted">You finished every class. It's on your profile now.</p>
              </div>
            </div>
          )}
          {!r.badge_earned && r.badge && total > done && (
            <p className="muted">{total - done} more {total - done === 1 ? 'class' : 'classes'} to earn <strong>{r.badge.name}</strong>.</p>
          )}
        </div>
        <button className="btn" onClick={onDone}>Done</button>
      </main>
    );
  }
  if (r.kind === 'event') {
    return (
      <main className="shell confirm">
        <div className="confirm-body">
          <div className="tick" aria-hidden="true"><svg viewBox="0 0 52 52"><path d="M14 27l8 8 16-18" /></svg></div>
          <h1 className="display">You're checked in.</h1>
          <p className="lede">Welcome to <strong>{r.run}</strong>. Enjoy it.</p>
        </div>
        <button className="btn" onClick={onDone}>Done</button>
      </main>
    );
  }
  const unlocked = r.first_time && r.badge && r.badge !== r.badge_before; // a distance fix never re-announces
  const title = (s) => s.charAt(0) + s.slice(1).toLowerCase();
  return (
    <main className="shell confirm">
      <div className="confirm-body">
        <div className="tick" aria-hidden="true"><svg viewBox="0 0 52 52"><path d="M14 27l8 8 16-18" /></svg></div>
        <h1 className="display">{r.first_time ? 'Run logged.' : 'Distance updated.'}</h1>
        <p className="logged-km">{r.first_time ? '+' : ''}{kmText(r.km)}<span>km</span></p>
        {r.time_sec > 0 && <p className="logged-time">{fmtTime(r.time_sec)} <span>· {pace(r.time_sec, r.km)}</span></p>}
        {r.new_best_5k && <p className="pb-flash" role="status">New 5K PB!</p>}
        {r.time_sec > 0 && !r.new_best_5k && r.pb_5k?.sec && <p className="muted small center">Your 5K PB stays {fmtTime(r.pb_5k.sec)}.</p>}
        <dl className="confirm-facts">
          <div><dt>Your total</dt><dd>{kmText(r.total_km)} km</dd></div>
          <div><dt>Runs</dt><dd>{r.total_runs}</dd></div>
        </dl>
        {unlocked && (
          <div className="unlock" role="status">
            <Badge tier={r.badge} size={96} />
            <div>
              <p className="eyebrow">New badge</p>
              <p className="badge-name">{title(r.badge)} unlocked</p>
              <p className="muted">Collect it from the Mvmnt Tribe crew.</p>
            </div>
          </div>
        )}
      </div>
      <button className="btn" onClick={onDone}>Done</button>
    </main>
  );
}


// ---------- Route, amenities, donations, theme bits ----------
function RouteSection({ point }) {
  if (!point || (!point.image_url && !point.note)) return null;
  return (
    <section className="route" aria-label="Route">
      <h2 className="section-title">Route</h2>
      {point.image_url && <img className="route-img-full" src={point.image_url} alt="Route" loading="lazy" />}
      {point.note && <p className="route-note">{point.note}</p>}
      {point.map_url && <a className="link inline" href={point.map_url} target="_blank" rel="noreferrer">Open in Maps</a>}
    </section>
  );
}

// Sets a page-wide background for themed events, and clears it on the way out.
function BodyTheme({ theme }) {
  useEffect(() => {
    if (!theme || theme === 'none') return undefined;
    document.documentElement.dataset.theme = theme;
    return () => { delete document.documentElement.dataset.theme; };
  }, [theme]);
  return null;
}

const donateUpi = (r) => `upi://pay?pa=${encodeURIComponent(r.upi_id)}&pn=${encodeURIComponent('Mvmnt Tribe')}${r.donation_inr ? `&am=${Number(r.donation_inr)}` : ''}&cu=INR&tn=${encodeURIComponent(`Donation · ${r.name}`.slice(0, 40))}`;

// The donate step: QR / UPI button, then "I've donated". Shown right after a Sign up & donate, and on the event page until settled.
function DonateCard({ run, onChange, compact = false }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState(false);
  const st = run.my_donation || 'none';
  const mark = async (state) => {
    setBusy(true); setErr('');
    try { onChange(await setDonation(run.id, state)); } catch (e) { setErr(messageFor(e.code)); } finally { setBusy(false); }
  };
  if (st === 'confirmed') return <p className="pay-done donor-done"><TreeIcon /> Donated{run.my_donation_inr ? ` ${rupees(run.my_donation_inr)}` : ''}. Thank you for planting with us.</p>;
  if (st === 'claimed') return <p className="pay-done donor-done"><TreeIcon /> Thanks! Your donation is being confirmed by the organiser.</p>;
  if (st === 'none' && !open) {
    return (
      <div className="donate-offer">
        <button type="button" className="btn cause small" onClick={() => mark('pledged')} disabled={busy}><span className="shine" aria-hidden="true" /><LeafIcon />Donate to the cause</button>
        <p className="cause-line">{run.cause}</p>
      </div>
    );
  }
  return (
    <section className="pay-card donate-card" aria-labelledby="don-title">
      <h2 className="section-title" id="don-title"><TreeIcon /> Donate{run.donation_inr ? ` ${rupees(run.donation_inr)}` : ''}</h2>
      <p className="muted">{run.cause}{run.donation_inr ? '' : ' Any amount helps.'}</p>
      {run.payment_qr_url && <img className="pay-qr" src={run.payment_qr_url} alt="Donation QR code" />}
      {run.upi_id && <a className="btn cause" href={donateUpi(run)}><span className="shine" aria-hidden="true" />Donate with UPI app</a>}
      {run.payment_qr_url && <a className="link inline center-link" href={run.payment_qr_url} download target="_blank" rel="noreferrer">Save the QR to pay from another app</a>}
      {run.upi_id && <p className="hint center">UPI ID: <strong>{run.upi_id}</strong></p>}
      <button type="button" className="btn ghost" onClick={() => mark('claimed')} disabled={busy}>{busy ? 'Saving…' : "I've donated"}</button>
      {!compact && <button type="button" className="link" onClick={() => mark('none')} disabled={busy}>Maybe later</button>}
      {err && <p className="error" role="alert">{err}</p>}
    </section>
  );
}

function DonateScreen({ run, onChange, onDone }) {
  const done = run.my_donation === 'claimed' || run.my_donation === 'confirmed';
  return (
    <main className="shell confirm donate-screen">
      <div className="confirm-body">
        <p className="signed-banner"><span aria-hidden="true">✓</span> You're signed up</p>
        <h1 className="display">{done ? 'Thank you.' : 'Now, the trees.'}</h1>
        <p className="lede">{done ? <>Your ticket for <strong>{run.name}</strong> is ready.</> : <>Your spot for <strong>{run.name}</strong> is booked. Donate now and your ticket turns green.</>}</p>
        <DonateCard run={run} onChange={onChange} compact />
      </div>
      <button className={done ? 'btn' : 'btn ghost'} onClick={onDone}>{done ? 'Show my ticket' : 'Skip for now'}</button>
    </main>
  );
}

const TreeIcon = () => (
  <svg className="tree" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 2l5 7h-3l4 5h-4l3 4H7l3-4H6l4-5H7z" /><path d="M12 18v4" />
  </svg>
);

function Included({ keys }) {
  const items = keys.map(amenity).filter(Boolean);
  if (!items.length) return null;
  return (
    <section className="included" aria-label="What's included">
      <h2 className="section-title">Included</h2>
      <ul className="amen-list">
        {items.map((a) => <li key={a.key}>{a.icon}<span>{a.label}</span></li>)}
      </ul>
    </section>
  );
}

const LeafIcon = () => (
  <svg className="leaf" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M20 4c-8 0-14 4-14 11a5 5 0 0 0 5 5c7 0 9-8 9-16z" /><path d="M6 20c2-5 6-9 10-11" />
  </svg>
);
const PinIcon = () => (
  <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 21s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12z" /><circle cx="12" cy="9" r="2.5" />
  </svg>
);

// Gentle CSS snow for the Christmas theme. Fixed overlay, no pointer events, off when the user prefers reduced motion.
const FLAKES = Array.from({ length: 36 }, (_, i) => ({
  left: (i * 37 + 11) % 100, size: 4 + ((i * 7) % 7), dur: 9 + ((i * 5) % 9), delay: -((i * 3) % 12), drift: ((i % 5) - 2) * 18, op: 0.5 + ((i * 13) % 5) / 10,
}));
function Snow() {
  return (
    <div className="snow" aria-hidden="true">
      {FLAKES.map((f, i) => (
        <span key={i} className="flake" style={{ left: `${f.left}%`, width: f.size, height: f.size, opacity: f.op, animationDuration: `${f.dur}s`, animationDelay: `${f.delay}s`, '--drift': `${f.drift}px` }} />
      ))}
    </div>
  );
}


// ---------- Event tool card: shown to signed-up members; opens on the day ----------
function ToolCard({ run }) {
  const t = toolFor(run.tool);
  if (!t) return null;
  const r = run.my_tool_result;
  return (
    <section className="tools-card" aria-label={t.name}>
      <p className="eyebrow">On the day</p>
      <h2 className="tools-name">{t.name}</h2>
      <p className="muted">{t.blurb}</p>
      {r && <p className="tools-result">{t.summary(r)}</p>}
      {run.tool_open
        ? <a className="btn" href={href(`run/${run.id}/tool`)}>{r?.finished ? 'Open again' : `Open ${t.name}`}</a>
        : <p className="hint">Opens here on {runDate(run.date, { weekday: 'long', day: 'numeric', month: 'long' })}. Bring earphones.</p>}
    </section>
  );
}
