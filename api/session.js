// Keeps members logged in across Safari's storage clean-ups by holding the Supabase refresh token
// in a first-party, HttpOnly cookie on mvmnttribe.com. The browser's own copy still does the day-to-day
// work; this is the fallback the app uses when it opens and finds no saved login.
//
//   POST   { refresh_token }  -> stores it in the cookie (called after login and every token refresh)
//   GET                       -> exchanges the cookie's token for a fresh session, rotates the cookie
//   DELETE                    -> clears the cookie (log out)

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://lligzqocyumszoecszyf.supabase.co';
const ANON_KEY = process.env.SUPABASE_ANON_KEY || 'sb_publishable_5hlYTUY5FiQEIcoOjaWfMA_BFTY9qho'; // the public key, same as the app
const COOKIE = 'mt_rt';
const MAX_AGE = 60 * 60 * 24 * 180; // 180 days

const cookieValue = (req) => {
  const raw = req.headers.cookie || '';
  const m = raw.split(/;\s*/).find((c) => c.startsWith(COOKIE + '='));
  return m ? decodeURIComponent(m.slice(COOKIE.length + 1)) : '';
};
const setCookie = (res, value, maxAge) =>
  res.setHeader('Set-Cookie', `${COOKIE}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`);
const okToken = (t) => typeof t === 'string' && t.length >= 8 && t.length <= 512 && /^[A-Za-z0-9._~+/=-]+$/.test(t);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  // Same-origin only: the page and this function share a host, so a request from elsewhere is refused.
  const origin = req.headers.origin || '';
  const host = req.headers['x-forwarded-host'] || req.headers.host || '';
  if (origin && new URL(origin).host !== host) return res.status(403).json({ ok: false, error: 'bad_origin' });

  if (req.method === 'POST') {
    let body = req.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
    const token = body?.refresh_token;
    if (!okToken(token)) return res.status(400).json({ ok: false, error: 'bad_request' });
    setCookie(res, token, MAX_AGE);
    return res.status(204).end();
  }

  if (req.method === 'DELETE') {
    setCookie(res, '', 0);
    return res.status(204).end();
  }

  if (req.method === 'GET') {
    const token = cookieValue(req);
    if (!okToken(token)) return res.status(204).end();
    const r = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: ANON_KEY },
      body: JSON.stringify({ refresh_token: token }),
    });
    if (!r.ok) {
      // used, revoked or expired: forget it so we don't keep trying
      setCookie(res, '', 0);
      return res.status(401).json({ ok: false, error: 'expired' });
    }
    const s = await r.json();
    if (s?.refresh_token) setCookie(res, s.refresh_token, MAX_AGE);
    return res.status(200).json({ ok: true, access_token: s.access_token, refresh_token: s.refresh_token, expires_in: s.expires_in });
  }

  res.setHeader('Allow', 'GET, POST, DELETE');
  return res.status(405).json({ ok: false, error: 'method_not_allowed' });
}
