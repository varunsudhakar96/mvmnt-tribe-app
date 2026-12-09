// Run to the Beat: the 30-minute plan and the maths behind it. Pure functions, no DOM, so the beat
// schedule can be tested on its own.
//
// The shape of the run (which blocks are easy, lifted or quick, and how long each is) is fixed. The tempos
// are generated from a range the organiser sets: the slowest block gets min_spm, the quickest gets max_spm,
// everything else sits proportionally between. Every block is a whole number of minutes, so any whole-number
// spm starts each block exactly on a beat: two phones with the same start time stay in step the whole way.

// [band, name, cue, shape (0 = slowest … 1 = quickest), seconds]
export const SHAPE = [
  ['low',  'Settle in',   'Easy and relaxed. Find the beat.',           0.24, 300],
  ['mid',  'Lift',        'A little quicker on your feet.',             0.48, 180],
  ['high', 'Quick feet',  'Short, light steps. Same easy effort.',      0.81, 120],
  ['low',  'Ease back',   'Let the steps lengthen. Breathe.',           0.33, 180],
  ['mid',  'Lift',        'Pick up the rhythm again.',                  0.62, 180],
  ['high', 'Quickest',    'Fastest feet of the day. Stay relaxed.',     1.00,  60],
  ['low',  'Ease back',   'Settle down. Keep the beat.',                0.43, 180],
  ['mid',  'Steady',      'Hold this rhythm.',                          0.71, 180],
  ['high', 'Quick feet',  'Light and quick. Not faster, just quicker.', 0.90, 120],
  ['low',  'Wind down',   'Bring it home easy.',                        0.24, 180],
  ['low',  'Cool down',   'Slow it right down.',                        0.00, 120],
];

export const DEFAULT_RANGE = { min_spm: 150, max_spm: 168 };
export const SPM_LIMITS = { min: 120, max: 200, gap: 6 };

// Keep a range sane: whole numbers, inside the limits, at least `gap` apart.
export function cleanRange(s) {
  let min = Math.round(Number(s?.min_spm)), max = Math.round(Number(s?.max_spm));
  if (!Number.isFinite(min)) min = DEFAULT_RANGE.min_spm;
  if (!Number.isFinite(max)) max = DEFAULT_RANGE.max_spm;
  min = Math.min(Math.max(min, SPM_LIMITS.min), SPM_LIMITS.max - SPM_LIMITS.gap);
  max = Math.min(Math.max(max, min + SPM_LIMITS.gap), SPM_LIMITS.max);
  return { min_spm: min, max_spm: max };
}

export function buildPlan(settings) {
  const { min_spm, max_spm } = cleanRange(settings);
  const blocks = SHAPE.map(([band, name, cue, shape, seconds]) => ({ band, name, cue, seconds, spm: Math.round(min_spm + shape * (max_spm - min_spm)) }));
  const n = blocks.length;
  const starts = blocks.reduce((acc, b, i) => { acc.push(i === 0 ? 0 : acc[i - 1] + blocks[i - 1].seconds); return acc; }, []);
  const total = starts[n - 1] + blocks[n - 1].seconds;   // 1800

  // Which block is running at t seconds after the start. -1 before the start, n after the finish.
  const blockAt = (t) => {
    if (t < 0) return -1;
    let i = 0;
    while (i < n && t >= starts[i] + blocks[i].seconds) i++;
    return i;
  };
  // Beat k of block i happens at starts[i] + k × 60 / spm. Returns every beat in (from, to] seconds, across block
  // boundaries, each as { at, blockIndex, first } where first marks the opening beat of a block.
  const beatsBetween = (from, to) => {
    const out = [];
    if (to <= from || to <= 0 || from >= total) return out;
    for (let i = 0; i < n; i++) {
      const b = blocks[i], start = starts[i], end = start + b.seconds;
      if (end <= from || start > to) continue;
      const period = 60 / b.spm;
      let k = Math.max(0, Math.floor((from - start) / period));
      for (;;) {
        const at = start + k * period;
        if (at >= end - 1e-9 || at > to) break;
        if (at > from) out.push({ at, blockIndex: i, first: k === 0 });
        k++;
      }
    }
    return out;
  };
  const beatPhase = (t) => {
    const i = blockAt(t);
    if (i < 0 || i >= n) return 0;
    const period = 60 / blocks[i].spm;
    return ((t - starts[i]) % period) / period;
  };
  return { blocks, starts, total, n, min_spm, max_spm, blockAt, beatsBetween, beatPhase };
}

// Defaults, for anything that just wants "the plan"
const D = buildPlan(DEFAULT_RANGE);
export const BLOCKS = D.blocks, STARTS = D.starts, TOTAL = D.total, N = D.n;
export const blockAt = D.blockAt, beatsBetween = D.beatsBetween, beatPhase = D.beatPhase;
export const PLAN = SHAPE;

export const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const mins = (s) => `${s % 60 === 0 ? s / 60 : (s / 60).toFixed(1)} min`;
