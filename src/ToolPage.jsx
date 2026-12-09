// The gate in front of an event's tool: loads the event, checks the person may use the tool right now,
// then renders it. Results the tool reports are saved against this person and event.
import { Suspense, useCallback, useEffect, useState } from 'react';
import { runDetail, saveToolResult, messageFor, runDate } from './api.js';
import { href } from './router.js';
import { tool as toolFor } from './tools/index.jsx';

export default function ToolPage({ id, profile }) {
  const [run, setRun] = useState(undefined);
  const [error, setError] = useState('');
  useEffect(() => { runDetail(id).then(setRun).catch((e) => setError(messageFor(e.code))); }, [id]);
  const onResult = useCallback((result) => { saveToolResult(id, run?.tool, result).then(setRun).catch(() => { /* keep going; the run matters more than the save */ }); }, [id, run?.tool]);

  if (error) return <main className="shell"><p className="error" role="alert">{error}</p></main>;
  if (run === undefined) return <main className="shell"><p className="muted">Loading…</p></main>;
  const t = toolFor(run?.tool);
  if (!run || !t) return <Gate run={run} title="No tool on this event" body="There is nothing to open here." />;
  if (!profile) return <Gate run={run} title={t.name} body="Log in with your number to open this." cta={{ href: `login?next=run/${id}/tool`, label: 'Log in' }} />;
  if (!run.tool_open) {
    const why = run.ended ? 'This event has ended.'
      : !run.signed_up ? 'This opens for people who have signed up for the event.'
      : `This opens on the morning of the run, ${runDate(run.date, { weekday: 'long', day: 'numeric', month: 'long' })}.`;
    return <Gate run={run} title={t.name} body={why} />;
  }
  const C = t.component;
  return (
    <Suspense fallback={<main className="shell"><p className="muted">Loading…</p></main>}>
      <C run={run} onResult={onResult} />
    </Suspense>
  );
}

function Gate({ run, title, body, cta }) {
  return (
    <main className="shell">
      <header className="topbar"><a className="link back" href={href(run ? `run/${run.id}` : '')}>‹ {run ? 'Event' : 'Home'}</a></header>
      <section className="tools-gate">
        <p className="eyebrow">{run?.name}</p>
        <h1 className="display">{title}</h1>
        <p className="lede">{body}</p>
        {cta && <a className="btn" href={href(cta.href)}>{cta.label}</a>}
      </section>
    </main>
  );
}
