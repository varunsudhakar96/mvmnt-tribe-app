// Run to the Beat: a guided 30-minute run. The phone plays a metronome and runners match their steps to it.
// Modelled on the Tribe Fartlek timer: one phone-first page, a stage card that takes the colour of the current
// block, what's next under it, the plan, and a fixed dock with the start / stop controls.
//
// Timing: every beat is worked out from the start time (see tools/beatPlan.js), never by counting up, so two phones
// that start together stay together and a reload lands on the right beat. Beats are scheduled on the AudioContext
// clock by a lookahead scheduler; the on-screen pulse reads the same beat times.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Wordmark from './Wordmark.jsx';
import { buildPlan, TOTAL, mmss, mins } from './tools/beatPlan.js';

const LOOKAHEAD_MS = 25;      // how often the scheduler runs
const AHEAD_S = 0.14;         // how far ahead beats are booked on the audio clock
const WARN_AT = 15;           // seconds before a change for the heads-up

const bandLabel = { low: 'Easy', mid: 'Lift', high: 'Quick' };
const fmtLeft = (s) => mmss(Math.max(0, Math.ceil(s)));
const fmtDown = (s) => mmss(Math.max(0, Math.floor(s)));
const clockOf = (ms) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

// ---- audio ----
let ac = null;
let interrupted = false;   // set when the phone took the audio away (call, lock, app switch)
function audio() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      ac.onstatechange = () => { if (ac && ac.state !== 'running') interrupted = true; };
    }
    // Safari 17+: play like media, so the ringer switch and screen dimming don't mute the beat
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* fine */ }
    if (ac.state !== 'running') ac.resume().catch(() => {});
  } catch { /* no audio */ }
  return ac;
}
// After coming back to the page: an interrupted context on iOS can report "running" yet stay silent, so if the
// phone took audio away we throw the context out and start a fresh one. If the browser needs a tap for that,
// the "Tap to turn on sound" button shows.
function rearmAudio() {
  try {
    if (ac && (interrupted || ac.state !== 'running')) { const old = ac; ac = null; interrupted = false; old.close().catch(() => {}); }
  } catch { ac = null; }
  audio();
  try { speechSynthesis.resume(); } catch { /* fine */ }
}
// A short, soft click. Triangle wave with a fast decay: clear through earphones, easy on the ears for 30 minutes.
function click(at, { accent = false, vol = 0.5 } = {}) {
  if (!ac) return;
  try {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(accent ? 1760 : 1175, at);
    o.frequency.exponentialRampToValueAtTime(accent ? 1320 : 880, at + 0.03);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, at + (accent ? 0.09 : 0.035));
    o.connect(g); g.connect(ac.destination);
    o.start(at); o.stop(at + 0.12);
  } catch { /* ignore */ }
}
function tone(freq, dur, delay = 0, vol = 0.25) {
  if (!ac) return;
  try {
    const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
  } catch { /* ignore */ }
}

// ---- voice (same selection as the Fartlek page) ----
let voice = null;
function pickVoice() {
  try {
    const vs = speechSynthesis.getVoices().filter((v) => v.lang.replace('_', '-') === 'en-US');
    voice = vs.find((v) => /Samantha|Google US English|Aria|Jenny|Ava/.test(v.name)) || vs[0] || null;
  } catch { /* no speech */ }
}
try { pickVoice(); speechSynthesis.addEventListener('voiceschanged', pickVoice); } catch { /* no speech */ }
function say(text) {
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US'; if (voice) u.voice = voice; u.rate = 1.05;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch { /* no speech */ }
}
const hush = () => { try { speechSynthesis.cancel(); } catch { /* fine */ } };
const buzz = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch { /* fine */ } };

const reduced = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

export default function BeatRun({ run, onResult, settings }) {
  const KEY = `mt.beat.${run?.id || 'solo'}`;
  const plan = useMemo(() => buildPlan(settings || run?.tool_settings), [settings, run?.tool_settings]);
  const { blocks: BLOCKS, starts: STARTS, n: N, blockAt, beatsBetween } = plan;
  const [startAt, setStartAt] = useState(() => { try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); return s?.startAt && Date.now() - s.startAt < TOTAL * 1000 ? s.startAt : null; } catch { return null; } });
  const [soundOn, setSoundOn] = useState(() => { try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); return s ? s.soundOn !== false : true; } catch { return true; } });
  const [now, setNow] = useState(Date.now());
  const [needTap, setNeedTap] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [atTime, setAtTime] = useState('');
  const [msg, setMsg] = useState('');
  const [pulse, setPulse] = useState(false);
  const [done, setDone] = useState(false);

  const wake = useRef(null);
  const sched = useRef({ last: -1, timer: null, visual: [] });
  const spoken = useRef({ block: -2, warned: -1, finished: false, sec: null });
  const soundRef = useRef(soundOn); soundRef.current = soundOn;
  const startRef = useRef(startAt); startRef.current = startAt;

  const save = useCallback((s, on) => { try { localStorage.setItem(KEY, JSON.stringify({ startAt: s, soundOn: on })); } catch { /* fine */ } }, [KEY]);

  // ---- wake lock ----
  const requestWake = useCallback(() => {
    try { navigator.wakeLock?.request('screen').then((l) => { wake.current = l; }).catch(() => {}); } catch { /* unsupported */ }
  }, []);
  const releaseWake = () => { try { wake.current?.release(); } catch { /* fine */ } wake.current = null; };

  // ---- the beat scheduler ----
  useEffect(() => {
    if (startAt === null) return undefined;
    sched.current.last = (Date.now() - startAt) / 1000;   // never replay beats from before now (reload / late join)
    const run_ = () => {
      const a = ac;
      const t = (Date.now() - startAt) / 1000;
      const from = Math.max(sched.current.last, t - 0.05), to = t + AHEAD_S;
      if (to > from) {
        const beats = beatsBetween(from, to);
        sched.current.last = to;
        for (const b of beats) {
          const wallMs = startAt + b.at * 1000;
          if (soundRef.current && a && a.state === 'running') click(a.currentTime + (wallMs - Date.now()) / 1000, { accent: b.first });
          // the visual pulse rides the same beat time
          const delay = Math.max(0, wallMs - Date.now());
          sched.current.visual.push(setTimeout(() => { setPulse(true); setTimeout(() => setPulse(false), 90); }, delay));
        }
      }
      sched.current.timer = setTimeout(run_, LOOKAHEAD_MS);
    };
    run_();
    const s = sched.current;
    return () => { clearTimeout(s.timer); s.visual.forEach(clearTimeout); s.visual = []; };
  }, [startAt, beatsBetween]);

  // ---- the clock: cues, warnings, finish ----
  useEffect(() => {
    const id = setInterval(() => {
      setNow(Date.now());
      const s = startRef.current;
      setNeedTap(s !== null && soundRef.current && (!ac || ac.state !== 'running'));
      if (s === null) return;
      const t = (Date.now() - s) / 1000;
      const sp = spoken.current;
      if (t < 0) {
        const sec = Math.ceil(-t);
        if (sec !== sp.sec) { if (sp.sec !== null && sec <= 3 && soundRef.current) tone(880, 0.1, 0, 0.12); sp.sec = sec; }
        return;
      }
      const i = blockAt(t);
      if (i >= N) {
        if (!sp.finished) {
          sp.finished = true;
          if (soundRef.current) { tone(880, 0.18); tone(1100, 0.18, 0.22); tone(1320, 0.7, 0.44); setTimeout(() => say("That's 30 minutes. Nice work. Let's get stronger together."), 900); }
          buzz([200, 100, 200, 100, 500]); releaseWake(); setDone(true);
          onResult?.({ finished: true, total_sec: TOTAL, blocks: N, started_at: new Date(s).toISOString(), finished_at: new Date().toISOString() });
        }
        return;
      }
      const b = BLOCKS[i], rem = STARTS[i] + b.seconds - t;
      if (i !== sp.block) {
        const joining = sp.block === -2 && rem < b.seconds - 3;   // reload or late join: no speech for a block already under way
        sp.block = i; sp.sec = null;
        if (!joining) { buzz(b.band === 'high' ? 400 : [120, 60, 120]); if (soundRef.current) say(`${b.name}. ${b.spm}. ${b.cue}`); }
      }
      const sec = Math.ceil(rem);
      if (sec !== sp.sec) {
        if (sec === WARN_AT && sp.warned !== i) {
          sp.warned = i;
          const nb = BLOCKS[i + 1];
          if (soundRef.current) say(nb ? `Coming up, ${nb.name.toLowerCase()}, ${nb.spm}.` : 'Fifteen seconds to the finish.');
        }
        sp.sec = sec;
      }
    }, 100);
    return () => clearInterval(id);
  }, [onResult, blockAt, BLOCKS, STARTS, N]);

  // re-arm wake lock and audio when the page comes back
  useEffect(() => {
    const back = () => { if (!document.hidden && startRef.current !== null) { requestWake(); rearmAudio(); setTimeout(() => setNeedTap(soundRef.current && (!ac || ac.state !== 'running')), 250); } };
    document.addEventListener('visibilitychange', back);
    window.addEventListener('pageshow', back);
    window.addEventListener('focus', back);
    return () => { document.removeEventListener('visibilitychange', back); window.removeEventListener('pageshow', back); window.removeEventListener('focus', back); releaseWake(); hush(); };
  }, [requestWake]);

  // ---- actions ----
  const begin = (ms) => {
    audio(); requestWake();
    spoken.current = { block: -2, warned: -1, finished: false, sec: null };
    setDone(false); setMsg(''); setStartAt(ms); save(ms, soundOn); window.scrollTo(0, 0);
  };
  const startNow = () => begin(Date.now());
  const startAtTime = () => {
    if (!/^\d{2}:\d{2}$/.test(atTime)) { setMsg('Pick a time first.'); return; }
    const [h, m] = atTime.split(':').map(Number);
    const d = new Date(); d.setHours(h, m, 0, 0);
    if (d.getTime() - Date.now() < -60000) { setMsg('That time has passed. Pick a later one, or start now.'); return; }
    begin(d.getTime());
  };
  const reset = () => {
    const s = startAt;
    const elapsed = s ? Math.min(TOTAL, Math.max(0, (Date.now() - s) / 1000)) : 0;
    if (s && elapsed > 60 && !spoken.current.finished) onResult?.({ finished: false, elapsed_sec: Math.round(elapsed), blocks_done: Math.max(0, blockAt(elapsed)), started_at: new Date(s).toISOString() });
    setConfirm(false); setStartAt(null); setDone(false); save(null, soundOn); releaseWake(); hush();
    spoken.current = { block: -2, warned: -1, finished: false, sec: null };
  };
  const toggleSound = () => { const on = !soundOn; setSoundOn(on); save(startAt, on); if (!on) hush(); else audio(); };
  const hear = () => {
    const a = audio(); if (!a) return;
    const period = 60 / plan.min_spm;
    for (let k = 0; k < 8; k++) click(a.currentTime + 0.05 + k * period, { accent: k === 0 });
  };
  const unlock = () => { rearmAudio(); setTimeout(() => setNeedTap(!ac || ac.state !== 'running'), 120); };

  // ---- derived view state ----
  const t = startAt === null ? null : (now - startAt) / 1000;
  const idx = t === null ? -1 : blockAt(t);
  const waiting = t !== null && t < 0;
  const running = t !== null && idx >= 0 && idx < N;
  const finished = t !== null && idx >= N;
  const cur = running ? BLOCKS[idx] : null;
  const next = running ? BLOCKS[idx + 1] : finished ? null : BLOCKS[0];   // idle and waiting both point at block 1
  const rem = running ? STARTS[idx] + cur.seconds - t : 0;
  const band = running ? cur.band : 'none';
  const progress = t === null ? 0 : Math.min(1, Math.max(0, t / TOTAL));
  const still = useMemo(reduced, []);
  const mode = startAt === null ? 'idle' : waiting ? 'wait' : finished ? 'done' : 'run';

  return (
    <main className={`shell beat band-${band}${still ? ' still' : ''}`}>
      <header className="beat-bar">
        <Wordmark small />
        <span className="beat-tag">Beat run · {mins(TOTAL)}</span>
      </header>

      <section className={`beat-stage${mode !== 'run' ? ' idle' : ''}`} aria-label="Current block">
        <div className="beat-top">
          <span className="beat-pill">{mode === 'run' ? 'Now' : mode === 'wait' ? `Starts ${clockOf(startAt)}` : mode === 'done' ? 'Done' : 'Run to the Beat'}</span>
          <span>{mode === 'run' ? `Block ${idx + 1} of ${N}` : mode === 'wait' ? `Block 1 of ${N}` : mode === 'done' ? '' : `${N} blocks`}</span>
        </div>

        {mode === 'idle' && (
          <>
            <h1 className="beat-name">Run to the Beat</h1>
            <p className="beat-cue">Match your steps to the beep, one foot on every beat. When the tempo goes up, take shorter, quicker steps. Don't run faster. Keep it easy the whole way.</p>
            <div className="beat-digits small">{mins(TOTAL)}</div>
            <p className="beat-sub">{plan.min_spm} to {plan.max_spm} steps per minute</p>
            <button type="button" className="beat-hear" onClick={hear}>Hear the beat</button>
          </>
        )}
        {mode === 'wait' && (
          <>
            <h1 className="beat-name">{BLOCKS[0].name}</h1>
            <p className="beat-cue">{BLOCKS[0].cue}</p>
            <div className="beat-digits" role="timer" aria-live="off">{fmtLeft(-t)}</div>
            <p className="beat-sub">until the first beat</p>
          </>
        )}
        {mode === 'run' && (
          <>
            <h1 className="beat-name" aria-live="polite">{cur.name}</h1>
            <p className="beat-cue">{cur.cue}</p>
            <div className="beat-tempo">
              <span className={`beat-dot${pulse ? ' on' : ''}`} aria-hidden="true" />
              <div className="beat-digits">{cur.spm}</div>
              <p className="beat-sub">steps per minute</p>
            </div>
            <div className="beat-left" role="timer" aria-live="off">{fmtLeft(rem)}<small> left in this block</small></div>
          </>
        )}
        {mode === 'done' && (
          <>
            <h1 className="beat-name">Finished</h1>
            <p className="beat-cue">Walk it off and get some water.</p>
            <div className="beat-digits small">{mmss(TOTAL)}</div>
          </>
        )}

        <div className="beat-strip" aria-hidden="true">
          {BLOCKS.map((b, i) => <span key={i} className={`seg seg-${b.band}${i < idx ? ' past' : ''}`} style={{ flexGrow: b.seconds }} />)}
          <span className="head" style={{ left: `${progress * 100}%` }} />
        </div>
        <div className="beat-prog"><span>{fmtDown(t === null || t < 0 ? 0 : Math.min(t, TOTAL))}</span><span>{mmss(TOTAL)}</span></div>
      </section>

      <section className={`beat-next band-${next ? next.band : 'none'}`} aria-label="Next block">
        <span className="swatch" />
        <div>
          <p className="eyebrow">{mode === 'idle' ? 'First up' : mode === 'wait' ? 'Then' : 'Next'}</p>
          <p className="nn">{mode === 'done' ? 'That is the run' : next ? `${next.name} · ${next.spm} spm · ${mins(next.seconds)}` : `Finish · ${mmss(TOTAL)}`}</p>
          <p className="nc">{mode === 'done' ? 'See you at the next one.' : next ? next.cue : 'Last block. Bring it home.'}</p>
        </div>
      </section>

      {needTap && mode !== 'done' && <button type="button" className="btn beat-unlock" onClick={unlock}>Tap to turn on sound</button>}

      {startAt !== null && mode !== 'done' && (
        <section className="beat-card">
          <button type="button" className="beat-switch" role="switch" aria-checked={soundOn} onClick={toggleSound}>
            <span>Voice and beeps</span><span className="track"><span className="knob" /></span>
          </button>
          <p className="muted small">{'wakeLock' in navigator
            ? 'The screen stays awake while this page is open. Keep the phone unlocked. A locked phone goes silent.'
            : 'This phone will not keep the screen awake by itself. Set auto-lock to Never for the run. A locked phone goes silent.'}</p>
        </section>
      )}

      <section className="beat-card">
        <p className="eyebrow">The plan</p>
        <ol className="beat-plan">
          {BLOCKS.map((b, i) => (
            <li key={i} className={`band-${b.band}${i < idx ? ' past' : ''}${i === idx && running ? ' now' : ''}`} aria-current={i === idx && running ? 'step' : undefined}>
              <span className="t">{mmss(STARTS[i])}</span>
              <span className="bar" />
              <span className="n">{b.name}<small>{b.cue}</small></span>
              <span className="lvl">{b.spm} spm<small>{mins(b.seconds)}</small></span>
            </li>
          ))}
        </ol>
      </section>

      <div className="dock beat-dock">
        <div className="dock-inner">
          {mode === 'idle' && (
            <>
              <button type="button" className="btn" onClick={startNow}>Start now</button>
              <div className="beat-or">or start at a set time</div>
              <div className="beat-at">
                <input type="time" className="input" value={atTime} onChange={(e) => setAtTime(e.target.value)} aria-label="Start time" />
                <button type="button" className="btn ghost" onClick={startAtTime} disabled={!atTime}>Set</button>
              </div>
              <p className="hint center">Everyone enters the same time and the phones start and beep together.</p>
              {msg && <p className="error" role="alert">{msg}</p>}
            </>
          )}
          {mode === 'wait' && <button type="button" className="btn ghost" onClick={reset}>Cancel start</button>}
          {mode === 'run' && <button type="button" className="btn danger" onClick={() => setConfirm(true)}>Stop and reset</button>}
          {mode === 'done' && <button type="button" className="btn ghost" onClick={reset}>Reset</button>}
        </div>
      </div>

      {confirm && (
        <div className="beat-overlay" onClick={(e) => { if (e.target === e.currentTarget) setConfirm(false); }}>
          <div className="beat-dialog" role="alertdialog" aria-modal="true" aria-labelledby="bdt" aria-describedby="bdd">
            <h2 id="bdt">Stop this run?</h2>
            <p id="bdd">Your timer resets. To rejoin the group, enter the same start time again.</p>
            <button type="button" className="btn danger" onClick={reset}>Stop the run</button>
            <button type="button" className="btn ghost" onClick={() => setConfirm(false)} autoFocus>Keep going</button>
          </div>
        </div>
      )}
      {done && <p className="sr-only" role="status">Run finished</p>}
    </main>
  );
}

