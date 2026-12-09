import { useEffect, useRef, useState } from 'react';
import { setDob, messageFor } from './api.js';

// Asks for a date of birth once the member is on the home page. "Maybe later" waits 14 days,
// a second "later" waits 90; saving ends it. Shown at most once per session, never on event pages.
const LATER_KEY = 'mt.dob.later';
const SEEN_KEY = 'mt.dob.seen';

export function wantsBirthday(profile) {
  if (!profile || profile.dob) return false;
  try {
    if (sessionStorage.getItem(SEEN_KEY)) return false;
    const later = JSON.parse(localStorage.getItem(LATER_KEY) || 'null');
    if (later) {
      const wait = (later.n >= 2 ? 90 : 14) * 864e5;
      if (Date.now() - later.at < wait) return false;
    }
  } catch { /* storage off: still ask */ }
  return true;
}

const iso = (d) => d.toISOString().slice(0, 10);

export default function BirthdaySheet({ onDone }) {
  const [v, setV] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const ref = useRef(null);
  const drag = useRef({ y0: null, dy: 0 });
  useEffect(() => {
    try { sessionStorage.setItem(SEEN_KEY, '1'); } catch { /* fine */ }
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);
  const now = new Date();
  const max = iso(new Date(now.getFullYear() - 10, now.getMonth(), now.getDate()));
  const min = iso(new Date(now.getFullYear() - 100, now.getMonth(), now.getDate()));

  function later() {
    try {
      const prevN = JSON.parse(localStorage.getItem(LATER_KEY) || 'null')?.n || 0;
      localStorage.setItem(LATER_KEY, JSON.stringify({ n: prevN + 1, at: Date.now() }));
    } catch { /* fine */ }
    onDone(false);
  }
  async function save(e) {
    e.preventDefault();
    if (!v) { setErr(messageFor('bad_dob')); return; }
    setBusy(true); setErr('');
    try { await setDob(v); try { localStorage.removeItem(LATER_KEY); } catch { /* fine */ } onDone(true); }
    catch (x) { setErr(messageFor(x.code)); setBusy(false); }
  }
  // swipe down on the handle = later
  const onStart = (e) => { drag.current = { y0: e.touches[0].clientY, dy: 0 }; };
  const onMove = (e) => {
    if (drag.current.y0 === null) return;
    const dy = Math.max(0, e.touches[0].clientY - drag.current.y0); drag.current.dy = dy;
    if (ref.current) { ref.current.style.transform = `translateY(${dy}px)`; ref.current.style.transition = 'none'; }
  };
  const onEnd = () => {
    const dy = drag.current.dy; drag.current = { y0: null, dy: 0 };
    if (ref.current) { ref.current.style.transition = ''; ref.current.style.transform = ''; }
    if (dy > 110) later();
  };
  return (
    <div className="sheet-overlay" onClick={(e) => { if (e.target === e.currentTarget) later(); }}>
      <form className="sheet dob-sheet" ref={ref} role="dialog" aria-modal="true" aria-labelledby="dob-h" onSubmit={save} noValidate>
        <div className="sheet-handle" onTouchStart={onStart} onTouchMove={onMove} onTouchEnd={onEnd}><span /></div>
        <div className="dob-body">
          <div className="dob-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 21h16" /><path d="M5 21v-7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7" /><path d="M8 12V9" /><path d="M12 12V8" /><path d="M16 12V9" /><path d="M12 8c-1.2-1 0-2.6 0-3.5" /><path d="M8 9c-1-.8 0-2.1 0-2.8" /><path d="M16 9c-1-.8 0-2.1 0-2.8" /></svg>
          </div>
          <p className="eyebrow">One small thing</p>
          <h2 className="dob-h" id="dob-h">When's your birthday?</h2>
          <p className="dob-p">So we can wish you properly and send a little something on the day. A free run, a discount, the odd surprise. Only the team sees it. It's never shown to other members.</p>
          <label className="dob-field">
            <span>Date of birth</span>
            <input className="input dob-input" type="date" value={v} min={min} max={max} required aria-label="Date of birth" onChange={(e) => { setV(e.target.value); setErr(''); }} />
          </label>
          {err && <p className="error small" role="alert">{err}</p>}
          <button className="btn dob-save" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save my birthday'}</button>
          <button type="button" className="link dob-later" onClick={later}>Maybe later</button>
        </div>
      </form>
    </div>
  );
}
