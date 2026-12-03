import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { runDetail, ticketLink, messageFor, runDate, runTime, priceFor } from './api.js';
import { href } from './router.js';

const rupees = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const when = (r) => [runDate(r.date, { weekday: 'long', day: 'numeric', month: 'long' }), runTime(r.time)].filter(Boolean).join(' · ');

// A calendar file (.ics) for the event; opens in Apple/Google Calendar on tap. Programs get the first class.
function calendarLink(run) {
  if (!run?.date) return null;
  const d = run.date.replace(/-/g, '');
  const t = run.time ? run.time.replace(':', '').slice(0, 4) + '00' : '';
  const start = t ? `${d}T${t}` : d;
  const [hh, mm] = run.time ? run.time.split(':').map(Number) : [0, 0];
  const endH = String(Math.min(23, hh + 2)).padStart(2, '0');
  const end = t ? `${d}T${endH}${String(mm).padStart(2, '0')}00` : d;
  const esc = (x) => String(x || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, (m) => '\\' + m);
  const desc = [run.description, run.map_url, `Ticket: ${run.my_ticket || ''}`, run.slug ? `https://mvmnttribe.com/${run.slug}` : `https://mvmnttribe.com/#/run/${run.id}`].filter(Boolean).join('\n');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mvmnt Tribe//Ticket//EN', 'BEGIN:VEVENT',
    `UID:${run.id}@mvmnttribe.com`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    t ? `DTSTART;TZID=Asia/Kolkata:${start}` : `DTSTART;VALUE=DATE:${start}`,
    t ? `DTEND;TZID=Asia/Kolkata:${end}` : `DTEND;VALUE=DATE:${end}`,
    `SUMMARY:${esc(run.name)}`, run.venue ? `LOCATION:${esc(run.venue)}` : null, `DESCRIPTION:${esc(desc)}`,
    'BEGIN:VALARM', 'TRIGGER:-PT12H', 'ACTION:DISPLAY', `DESCRIPTION:${esc(run.name)} tomorrow`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'].filter(Boolean);
  return 'data:text/calendar;charset=utf-8,' + encodeURIComponent(lines.join('\r\n'));
}

// Everything they need on the day: when, where (with a map link), class dates for programs, and any notes.
function TicketDetails({ run }) {
  const dates = Array.isArray(run.class_dates) ? run.class_dates.filter(Boolean) : [];
  const ics = calendarLink(run);
  return (
    <dl className="ticket-details">
      <div>
        <dt>When</dt>
        <dd>
          {runDate(run.date, { weekday: 'long', day: 'numeric', month: 'long' })}
          {run.time && <><br /><strong>{runTime(run.time)}</strong>{run.kind === 'run' || run.kind === 'trek' ? ' · be there 10 min early' : ''}</>}
          {run.kind === 'program' && run.classes ? <><br />{run.classes} classes{dates.length ? '' : ' · dates from the organiser'}</> : null}
        </dd>
      </div>
      {dates.length > 0 && (
        <div>
          <dt>Class dates</dt>
          <dd className="class-dates">{dates.map((d) => <span key={d} className={`date-chip${d < new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10) ? ' done' : ''}`}>{runDate(d, { weekday: 'short', day: 'numeric', month: 'short' })}</span>)}</dd>
        </div>
      )}
      {(run.venue || run.map_url) && (
        <div>
          <dt>Where</dt>
          <dd>
            {run.venue && <>{run.venue}<br /></>}
            {run.map_url && <a className="link inline" href={run.map_url} target="_blank" rel="noreferrer">Open in Maps ↗</a>}
          </dd>
        </div>
      )}
      {run.description && <div><dt>Notes</dt><dd className="pre">{run.description}</dd></div>}
      {ics && <div><dt /><dd><a className="link inline" href={ics} download={`${run.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.ics`}>Add to calendar</a></dd></div>}
    </dl>
  );
}

// The ticket: name, event, a QR the organiser scans, and the code in case the camera can't.
export function Ticket({ run, name, onDone, backHref }) {
  const [qr, setQr] = useState('');
  const [png, setPng] = useState(null); // the ticket as an image, ready before the tap so the share sheet opens straight away
  const [canShare, setCanShare] = useState(false);
  const [saved, setSaved] = useState('');
  const code = run.my_ticket;
  const due = priceFor(run);
  const venueDue = run.my_payment === 'venue' && due > 0;
  const paid = run.price > 0 && run.my_payment === 'confirmed';
  const donated = run.my_donation === 'claimed' || run.my_donation === 'confirmed';
  const discNote = run.my_discount ? ` · ${run.my_discount.pct}% ${run.my_discount.name} badge discount` : '';
  const scanMode = run.checkin_mode === 'ticket' || run.checkin_mode === 'both';

  useEffect(() => {
    if (!code) return;
    QRCode.toDataURL(ticketLink(code), { width: 640, margin: 1, errorCorrectionLevel: 'M' }).then(setQr).catch(() => setQr(''));
  }, [code]);

  // Build the ticket image as soon as the QR is ready.
  useEffect(() => {
    if (!qr) return;
    let dead = false;
    (async () => {
      try {
        const img = new Image(); img.src = qr; await img.decode();
      const W = 1080, H = 1500;
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d');
      g.fillStyle = donated ? '#f1faf3' : '#fff'; g.fillRect(0, 0, W, H);
      if (donated) { g.fillStyle = '#0b7a3b'; g.fillRect(0, 0, W, 18); }
      g.fillStyle = donated ? '#0b7a3b' : '#0a0a0a';
      g.font = '800 40px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'left';
      g.fillText(donated ? 'MVMNT TRIBE · TICKET · TREE PLANTER' : 'MVMNT TRIBE · TICKET', 80, 110);
      g.fillStyle = '#0a0a0a';
      g.font = '900 86px "Barlow Condensed", "Arial Narrow", sans-serif';
      wrap(g, run.name.toUpperCase(), 80, 210, W - 160, 88, 2);
      g.font = '500 40px Barlow, Arial, sans-serif'; g.fillStyle = '#6b6b6b';
      g.fillText(runDate(run.date, { weekday: 'long', day: 'numeric', month: 'long' }) + (run.time ? ` · ${runTime(run.time)}` : ''), 80, 420);
      if (run.venue) g.fillText(run.venue, 80, 475);
      else if (run.map_url) g.fillText('Location: see the event page in the app', 80, 475);
      g.fillStyle = '#0a0a0a'; g.font = '700 46px Barlow, Arial, sans-serif';
      g.fillText(name || '', 80, 560);
      g.drawImage(img, 240, 620, 600, 600);
      g.textAlign = 'center';
      g.font = '800 54px "Barlow Condensed", "Arial Narrow", sans-serif';
      g.fillText(code, W / 2, 1300);
      g.font = '500 32px Barlow, Arial, sans-serif'; g.fillStyle = '#6b6b6b';
      g.fillText(run.my_test ? 'TEST TICKET · not a real booking' : venueDue ? `Pay ${rupees(due)} at the venue${discNote}` : paid ? `Paid ${rupees(due)}${discNote}` : donated ? 'Donated to the cause · thank you' : 'Show this at the door', W / 2, 1360);
      g.fillText('mvmnttribe', W / 2, 1440);
      const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      if (!dead && blob) {
        const file = new File([blob], `ticket-${run.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`, { type: 'image/png' });
        setPng(file);
        setCanShare(!!navigator.share && !!navigator.canShare && navigator.canShare({ files: [file] }));
      }
      } catch { /* the on-screen ticket still works; the button will say so */ }
    })();
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qr]);

  async function save() {
    if (!png) { setSaved("Couldn't make the image. Take a screenshot instead."); return; }
    try {
      if (canShare) {
        // Opens the phone's share sheet: AirDrop, WhatsApp, Save Image, etc.
        await navigator.share({ files: [png], title: `Ticket · ${run.name}` });
        return;
      }
      const url = URL.createObjectURL(png);
      const a = document.createElement('a'); a.href = url; a.download = png.name; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      setSaved('Downloaded');
      setTimeout(() => setSaved(''), 2500);
    } catch (e) {
      if (e?.name === 'AbortError') return; // they closed the share sheet
      setSaved("Couldn't share. Take a screenshot instead.");
    }
  }

  return (
    <main className="shell ticket-shell">
      {backHref && <header className="topbar"><a className="link back" href={backHref}>‹ Back</a></header>}
      <section className={`ticket${donated ? ' donor' : ''}`} aria-label="Your ticket">
        <div className="ticket-head">
          <p className="eyebrow">{onDone ? "You're in" : 'Your ticket'}{donated && <span className="donor-tag"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 2l5 7h-3l4 5h-4l3 4H7l3-4H6l4-5H7z" /><path d="M12 18v4" /></svg>Tree planter</span>}</p>
          <h1 className="display">{run.name}</h1>
          <p className="muted">{when(run)}{run.venue ? ` · ${run.venue}` : ''}</p>
        </div>
        <div className="ticket-tear" aria-hidden="true" />
        <div className="ticket-body">
          <p className="ticket-name">{name}</p>
          {qr ? <img className="ticket-qr" src={qr} alt={`Ticket QR, code ${code}`} /> : <div className="ticket-qr blank" />}
          <p className="ticket-code" aria-label="Ticket code">{code}</p>
          {run.my_test && <p className="preview-banner ticket-note">Test ticket · not a real booking</p>}
          {venueDue && <p className="pending-banner ticket-note">Pay {rupees(due)} at the venue</p>}
          {paid && <p className="signed-banner ticket-note"><span aria-hidden="true">✓</span> Paid {rupees(due)}</p>}
          {donated && <p className="signed-banner ticket-note donor-note">🌳 {run.my_donation === 'confirmed' ? `Donated${run.my_donation_inr ? ` ${rupees(run.my_donation_inr)}` : ''} — thank you` : 'Donation noted — thank you'}</p>}
          {run.my_discount && (paid || venueDue) && <p className="muted small center">{run.my_discount.pct}% off with your {run.my_discount.name} badge</p>}
          <p className="hint center">
            {scanMode
              ? 'Show this at the door. The organiser scans it to check you in.'
              : 'Keep this as proof of your spot. On the day, scan the venue QR to check in.'}
          </p>
        </div>
        <div className="ticket-tear" aria-hidden="true" />
        <TicketDetails run={run} />
      </section>
      <div className="stack tight">
        <button className="btn" onClick={save} disabled={!png}>{canShare ? 'Save or share ticket' : 'Save as image'}</button>
        {saved && <p className="saved center" role="status">{saved}</p>}
        {onDone && <button className="btn ghost" onClick={onDone}>Done</button>}
      </div>
    </main>
  );
}

function wrap(g, text, x, y, maxW, lineH, maxLines) {
  const words = text.split(' '); let line = ''; let n = 0;
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (g.measureText(t).width > maxW && line) {
      g.fillText(line, x, y + n * lineH); n += 1; line = w;
      if (n === maxLines - 1) { line = `${line}…`; break; }
    } else line = t;
  }
  g.fillText(line, x, y + n * lineH);
}

// #/run/:id/ticket — the ticket for a sign-up already made.
export default function TicketPage({ id, profile }) {
  const [run, setRun] = useState(undefined);
  const [error, setError] = useState('');
  useEffect(() => { runDetail(id).then(setRun).catch((e) => setError(messageFor(e.code))); }, [id]);
  if (error || run === null) {
    return <main className="shell"><header className="topbar"><a className="link back" href={href(`run/${id}`)}>‹ Back</a></header><p className="error" role="alert">{error || messageFor('run_not_found')}</p></main>;
  }
  if (!run) return <main className="shell"><p className="muted">Loading…</p></main>;
  if (!run.my_ticket) {
    return (
      <main className="shell">
        <header className="topbar"><a className="link back" href={href(`run/${id}`)}>‹ Back</a></header>
        <p className="muted">You haven't signed up for this one yet.</p>
      </main>
    );
  }
  return <Ticket run={run} name={profile?.name} backHref={href(`run/${id}`)} />;
}

// #/ticket/:code — what a ticket QR opens. Organisers get sent to the scanner; anyone else just sees what it is.
export function TicketLanding({ code, profile }) {
  if (profile?.is_admin) {
    window.location.replace(`#/admin/scan?t=${encodeURIComponent(code)}`);
    return null;
  }
  return (
    <main className="shell">
      <header className="topbar"><a className="link back" href={href('')}>‹ Home</a></header>
      <h1 className="display">Event ticket</h1>
      <p className="lede">This QR is someone's ticket for a Mvmnt Tribe event. The organiser scans it at the door to check them in.</p>
    </main>
  );
}
