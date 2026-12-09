// Run to the Beat: the 30-minute plan and the maths behind it. Pure functions, no DOM, so the beat
// schedule can be tested on its own. Every block's spm × minutes is a whole number, so each block
// starts exactly on a beat and two phones with the same start time stay in step the whole way.

// [band, name, cue, spm, seconds]
export const PLAN = [
  ['low',  'Settle in',   'Easy and relaxed. Find the beat.',           160, 300],
  ['mid',  'Lift',        'A little quicker on your feet.',             165, 180],
  ['high', 'Quick feet',  'Short, light steps. Same easy effort.',      172, 120],
  ['low',  'Ease back',   'Let the steps lengthen. Breathe.',           162, 180],
  ['mid',  'Lift',        'Pick up the rhythm again.',                  168, 180],
  ['high', 'Quickest',    'Fastest feet of the day. Stay relaxed.',     176,  60],
  ['low',  'Ease back',   'Settle down. Keep the beat.',                164, 180],
  ['mid',  'Steady',      'Hold this rhythm.',                          170, 180],
  ['high', 'Quick feet',  'Light and quick. Not faster, just quicker.', 174, 120],
  ['low',  'Wind down',   'Bring it home easy.',                        160, 180],
  ['low',  'Cool down',   'Slow it right down.',                        155, 120],
];

export const block = (b) => ({ band: b[0], name: b[1], cue: b[2], spm: b[3], seconds: b[4] });
export const BLOCKS = PLAN.map(block);
export const N = BLOCKS.length;
export const STARTS = BLOCKS.reduce((acc, b, i) => { acc.push(i === 0 ? 0 : acc[i - 1] + BLOCKS[i - 1].seconds); return acc; }, []);
export const TOTAL = STARTS[N - 1] + BLOCKS[N - 1].seconds;   // 1800

// Band by tempo, as a check on the plan: low up to 164, mid 165 to 169, high 170 and above.
export const bandFor = (spm) => (spm >= 170 ? 'high' : spm >= 165 ? 'mid' : 'low');

export const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const mins = (s) => `${s % 60 === 0 ? s / 60 : (s / 60).toFixed(1)} min`;

// Which block is running at t seconds after the start. -1 before the start, N after the finish.
export function blockAt(t) {
  if (t < 0) return -1;
  let i = 0;
  while (i < N && t >= STARTS[i] + BLOCKS[i].seconds) i++;
  return i;
}

// Beat k of block i happens at STARTS[i] + k × 60 / spm. Returns every beat in (from, to] seconds,
// across block boundaries, each as { at, blockIndex, first } where first marks the opening beat of a block.
export function beatsBetween(from, to) {
  const out = [];
  if (to <= from || to <= 0 || from >= TOTAL) return out;
  for (let i = 0; i < N; i++) {
    const b = BLOCKS[i];
    const start = STARTS[i], end = start + b.seconds;
    if (end <= from || start > to) continue;
    const period = 60 / b.spm;
    let k = Math.max(0, Math.floor((from - start) / period) );
    for (;;) {
      const at = start + k * period;
      if (at >= end - 1e-9 || at > to) break;
      if (at > from) out.push({ at, blockIndex: i, first: k === 0 });
      k++;
    }
  }
  return out;
}

// 0..1 position inside the current beat at time t, for the on-screen pulse.
export function beatPhase(t) {
  const i = blockAt(t);
  if (i < 0 || i >= N) return 0;
  const period = 60 / BLOCKS[i].spm;
  const since = (t - STARTS[i]) % period;
  return since / period;
}
