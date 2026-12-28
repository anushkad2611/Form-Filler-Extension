// Mail Ticks backend (Cloudflare Worker + KV). Stores only: subject, recipients, open timestamps.
const GIF = Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'), c => c.charCodeAt(0));
const ID = /^[a-f0-9-]{36}$/;
const TTL = 60 * 60 * 24 * 90; // records auto-delete after 90 days
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, x-token',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, 'content-type': 'application/json' } });

const ABOUT = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mail Ticks – what's tracked?</title>
<body style="font:16px/1.5 system-ui,sans-serif;max-width:560px;margin:40px auto;padding:0 16px;color:#222">
<h2>✓✓ Mail Ticks</h2>
<p>The sender of the email you received uses <b>Mail Ticks</b>, a small tool that shows them ✓ when an email is sent and ✓✓ when it is opened.</p>
<h3>What is recorded</h3>
<ul><li>The time(s) the email was opened.</li></ul>
<h3>What is NOT recorded</h3>
<ul><li>Your IP address, location, device, or anything in your inbox. Links in the email are not tracked.</li></ul>
<h3>Don't want to be tracked?</h3>
<p>Turn off "load remote images" (or "ask before displaying external images") in your email app. Records are deleted automatically after 90 days.</p>`;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });

    // tracking pixel (public)
    const p = url.pathname.match(/^\/p\/([a-f0-9-]{36})\.gif$/);
    if (p) {
      const raw = await env.KV.get('m:' + p[1]);
      if (raw) {
        const rec = JSON.parse(raw), now = Date.now();
        // ignore hits in the first 10s (sender's own compose preview)
        if (now - rec.sentAt > 10000 && rec.opens.length < 50) {
          rec.opens.push(now);
          await env.KV.put('m:' + p[1], JSON.stringify(rec), { expirationTtl: TTL });
        }
      }
      return new Response(GIF, { headers: { 'content-type': 'image/gif', 'cache-control': 'no-store, no-cache, must-revalidate, max-age=0', pragma: 'no-cache' } });
    }

    if (url.pathname === '/about') return new Response(ABOUT, { headers: { 'content-type': 'text/html; charset=utf-8' } });

    // the extension identifies itself with a private random token (created on install)
    const token = req.headers.get('x-token') || '';
    if (token.length < 32) return json({ error: 'unauthorized' }, 401);

    if (url.pathname === '/register' && req.method === 'POST') {
      const b = await req.json().catch(() => null);
      if (!b || !ID.test(b.id || '')) return json({ error: 'bad id' }, 400);
      if (await env.KV.get('m:' + b.id)) return json({ error: 'exists' }, 409);
      await env.KV.put('m:' + b.id, JSON.stringify({
        token, sentAt: Date.now(), subject: String(b.subject || '').slice(0, 200), to: String(b.to || '').slice(0, 300), opens: [],
      }), { expirationTtl: TTL });
      return json({ ok: true });
    }

    if (url.pathname === '/status') {
      const ids = (url.searchParams.get('ids') || '').split(',').filter(i => ID.test(i)).slice(0, 100);
      const out = {};
      await Promise.all(ids.map(async id => {
        const raw = await env.KV.get('m:' + id);
        if (!raw) return;
        const rec = JSON.parse(raw);
        if (rec.token === token) out[id] = rec.opens; // only the owner can read
      }));
      return json(out);
    }

    return json({ error: 'not found' }, 404);
  },
};
