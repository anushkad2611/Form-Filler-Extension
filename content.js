const store = chrome.storage.local;
const BODY = 'div[role="textbox"][g_editable="true"], div[aria-label="Message Body"]';
const PIX = /\/p\/([a-f0-9-]{36})\.gif/;
const NS = 'http://www.w3.org/2000/svg';
let enabled = true, sent = {}, status = {}, selfViews = {};
const configured = () => SERVER && !SERVER.includes('YOUR-WORKER');

async function load() {
  const s = await store.get({ enabled: true, sent: {}, status: {}, selfViews: {} });
  enabled = s.enabled; sent = s.sent; status = s.status; selfViews = s.selfViews;
}
chrome.storage.onChanged.addListener(c => { if (c.enabled) enabled = c.enabled.newValue; });

// ---------- tick icon (two overlapping checks) ----------
function tickSVG(seen) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', '20'); svg.setAttribute('height', '12'); svg.setAttribute('viewBox', '0 0 20 12');
  [['M1.5 6.5 L4.8 9.8 L11 2.2', '#4cc27a'], ['M7 6.5 L10.3 9.8 L16.5 2.2', seen ? '#4cc27a' : '#c4c4c4']].forEach(([d, c]) => {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d); p.setAttribute('fill', 'none'); p.setAttribute('stroke', c);
    p.setAttribute('stroke-width', '2'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(p);
  });
  return svg;
}
function setTick(el, seen) {
  if (el.dataset.seen === String(seen)) return;
  el.dataset.seen = String(seen);
  el.replaceChildren(tickSVG(seen));
}

// ---------- compose: add notice + pixel right before sending ----------
function composeRoot(from) {
  for (let n = from; n && n !== document.body; n = n.parentElement)
    if (n.querySelector && n.querySelector(BODY)) return n;
  return null;
}

function inject(root) {
  if (!enabled || !configured()) return;
  const body = root.querySelector(BODY);
  if (!body || body.querySelector('.mt-note')) return;

  const id = crypto.randomUUID();
  body.insertAdjacentHTML('beforeend',
    `<div class="mt-note" style="margin-top:16px;color:#888;font:11px Arial,sans-serif">` +
    `✓✓ Sent with <b>Mail Ticks</b> · email tracking is on · ` +
    `<a href="${SERVER}/about" style="color:#888">What's tracked?</a>` +
    `<img src="${SERVER}/p/${id}.gif" width="1" height="1" alt="" style="border:0"></div>`);

  const subject = (root.querySelector('input[name="subjectbox"]')?.value || document.querySelector('h2.hP')?.textContent || '').trim() || '(no subject)';
  const to = [...new Set([...root.querySelectorAll('[email]')].map(x => x.getAttribute('email')))].filter(Boolean).slice(0, 5).join(', ');

  sent[id] = { subject, to, ts: Date.now() };
  const keep = Object.keys(sent).sort((a, b) => sent[b].ts - sent[a].ts).slice(0, 300);
  Object.keys(sent).forEach(k => { if (!keep.includes(k)) delete sent[k]; });
  store.set({ sent });
  chrome.runtime.sendMessage({ type: 'REGISTER', data: { id, subject, to } }).catch(() => {});
}

document.addEventListener('mousedown', e => {
  const btn = e.target.closest?.('div[role="button"][data-tooltip^="Send"], div[role="button"][aria-label^="Send"]');
  if (btn) { const r = composeRoot(btn); if (r) inject(r); }
}, true);
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { const r = composeRoot(e.target); if (r) inject(r); }
}, true);

// ---------- status helpers ----------
const normSubj = s => (s || '').toLowerCase().replace(/^(\s*(re|fwd?)\s*:\s*)+/i, '').replace(/\s+/g, ' ').trim();
const fmt = t => new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
// ignore opens right after YOU viewed the sent mail yourself
const opens = id => (status[id] || []).filter(o => !(selfViews[id] || []).some(t => o >= t - 5000 && o <= t + 30000));
function look(id) {
  const o = opens(id);
  return o.length
    ? { seen: true, text: `Seen ${o.length}× · first ${fmt(o[0])}` }
    : { seen: false, text: 'Sent · not opened yet' };
}

// ---------- thread view: strip my own pixel, show badge ----------
function scanThread() {
  if (!configured()) return;
  const host = new URL(SERVER).host;
  document.querySelectorAll('img[src*="/p/"]').forEach(img => {
    const m = PIX.exec(img.src);
    if (!m || !img.src.includes(host)) return;
    const id = m[1];
    if (!sent[id]) return; // someone else's email: leave it alone
    const arr = selfViews[id] || (selfViews[id] = []);
    const now = Date.now();
    if (!arr.length || now - arr[arr.length - 1] > 30000) { arr.push(now); selfViews[id] = arr.slice(-20); store.set({ selfViews }); }
    const anchor = img.parentElement;
    img.remove();
    if (anchor && !anchor.parentElement?.querySelector(`.mt-badge[data-id="${id}"]`)) {
      const b = document.createElement('div');
      b.className = 'mt-badge'; b.dataset.id = id;
      b.style.cssText = 'display:flex;align-items:center;gap:6px;font:12px Arial,sans-serif;margin:6px 0;color:#5f6368';
      b.append(document.createElement('span'), document.createElement('span'));
      anchor.insertAdjacentElement('afterend', b);
    }
  });
  document.querySelectorAll('.mt-badge').forEach(b => {
    const l = look(b.dataset.id);
    setTick(b.children[0], l.seen);
    if (b.children[1].textContent !== l.text) b.children[1].textContent = l.text;
  });
}

// ---------- Sent list: ticks next to subject ----------
function decorateList() {
  if (!/^#sent/.test(location.hash)) return;
  const bySubj = {};
  Object.keys(sent).forEach(id => {
    const k = normSubj(sent[id].subject);
    if (!bySubj[k] || sent[id].ts > sent[bySubj[k]].ts) bySubj[k] = id;
  });
  document.querySelectorAll('tr.zA').forEach(row => {
    const bog = row.querySelector('.bog');
    const id = bog && bySubj[normSubj(bog.textContent)];
    if (!id) return;
    let t = row.querySelector('.mt-tick');
    if (!t) {
      t = document.createElement('span');
      t.className = 'mt-tick';
      t.style.cssText = 'display:inline-flex;vertical-align:middle;margin-right:8px';
      bog.before(t);
    }
    const l = look(id);
    setTick(t, l.seen);
    t.title = l.text;
  });
}

function refresh() { try { scanThread(); decorateList(); } catch (e) {} }

async function poll() {
  try {
    const ids = Object.keys(sent).sort((a, b) => sent[b].ts - sent[a].ts).slice(0, 100);
    if (!ids.length || !configured() || document.hidden) return;
    const r = await chrome.runtime.sendMessage({ type: 'STATUS', ids });
    if (r?.ok) { status = { ...status, ...r.data }; store.set({ status }); refresh(); }
  } catch (e) {}
}

load().then(() => {
  let tm;
  new MutationObserver(() => { clearTimeout(tm); tm = setTimeout(refresh, 300); })
    .observe(document.body, { childList: true, subtree: true });
  window.addEventListener('hashchange', refresh);
  setInterval(poll, 30000);
  poll(); refresh();
});
