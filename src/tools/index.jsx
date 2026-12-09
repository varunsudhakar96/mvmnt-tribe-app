// The tools an organiser can switch on for an event. Add a tool here and it appears in the admin dropdown,
// on the event page for signed-up members on the day, and in the results views.
import { lazy } from 'react';
import { buildPlan, cleanRange, DEFAULT_RANGE, SPM_LIMITS, mmss, mins } from './beatPlan.js';

export const TOOLS = {
  beat_run: {
    name: 'Run to the Beat',
    tag: 'Beat run · 30 min',
    blurb: 'A guided 30-minute run. The phone plays a metronome and you match your steps to it. The tempo changes block by block but always stays easy.',
    adminHint: 'Members open it on the day from the event page. Everyone can enter the same start time so the phones beep together. Saves whether each person finished and how far they got.',
    component: lazy(() => import('../BeatRun.jsx')),
    // organiser settings: the tempo range the 30-minute plan is generated from
    settings: [
      { key: 'min_spm', label: 'Slowest block (spm)', hint: 'The cool-down and the easiest blocks.', min: SPM_LIMITS.min, max: SPM_LIMITS.max - SPM_LIMITS.gap, default: DEFAULT_RANGE.min_spm },
      { key: 'max_spm', label: 'Quickest block (spm)', hint: 'One minute at this tempo, in the middle of the run.', min: SPM_LIMITS.min + SPM_LIMITS.gap, max: SPM_LIMITS.max, default: DEFAULT_RANGE.max_spm },
    ],
    clean: cleanRange,
    // what the settings produce, for the organiser to eyeball
    preview: (s) => buildPlan(s).blocks.map((b, i, all) => ({ at: mmss(all.slice(0, i).reduce((a, x) => a + x.seconds, 0)), name: b.name, spm: b.spm, len: mins(b.seconds), band: b.band })),
    // one line for a saved result, used on the profile and in admin
    summary: (r) => (!r ? '' : r.finished ? `Finished · 30 min` : `Stopped at ${Math.floor((r.elapsed_sec || 0) / 60)} min · ${r.blocks_done || 0} of 11 blocks`),
  },
};

export const tool = (key) => (key && key !== 'none' ? TOOLS[key] || null : null);
export const TOOL_OPTIONS = [['none', 'None'], ...Object.entries(TOOLS).map(([k, t]) => [k, t.name])];
