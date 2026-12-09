import { useEffect, useState } from 'react';
import { supabase, restoreLogin } from './api.js';
import { useRoute } from './router.js';
import Login from './Login.jsx';
import Home from './Home.jsx';
import Wordmark from './Wordmark.jsx';
import ToolPage from './ToolPage.jsx';
import { RunPage } from './Runs.jsx';
import Landing from './Landing.jsx';
import Leaderboard from './Leaderboard.jsx';
import Events from './Events.jsx';
import { TicketLanding } from './Ticket.jsx';

export default function App() {
  // undefined = still checking for a saved login
  const [session, setSession] = useState(undefined);
  const { parts, query } = useRoute();

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session) { setSession(data.session); return; }
      setSession((await restoreLogin()) ?? null); // nothing saved locally: try the cookie on our domain
    });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  if (session === undefined) {
    return (
      <main className="shell center" aria-busy="true">
        <Wordmark />
      </main>
    );
  }
  if (session) return <Home key={session.user.id} />;

  // Logged out: a run page can be viewed by anyone with the link.
  const [a, b, c] = parts;
  if (!a) return <Landing profile={null} />;
  if (a === 'run' && b && !c) return <RunPage id={b} profile={null} />;
  if (a === 'e' && b && !c) return <RunPage slug={b} profile={null} />;
  if (a === 'run' && b && c === 'tool') return <ToolPage id={b} profile={null} />;
  if (a === 'leaderboard') return <Leaderboard profile={null} />;
  if (a === 'events') return <Events profile={null} />;
  if (a === 'ticket' && b) return <TicketLanding code={b} profile={null} />;

  // Everything else needs a login. After logging in, Home picks up where they were going.
  const next = a === 'login' ? query.get('next') || '' : parts.join('/');
  const runId = next.match(/^run\/([0-9a-f-]{36})/)?.[1];
  return <Login backHref={runId ? `#/run/${runId}` : '#/'}
                note={/\/signup$/.test(next) ? 'Log in to sign up for this run.' : /\/(scan|checkin)/.test(next) ? 'Log in to check in.' : null} />;
}
