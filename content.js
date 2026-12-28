const norm = s => (s || '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
  .replace(/[_\-.:*\[\]()\/]/g, ' ').replace(/\s+/g, ' ').trim();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const isGForm = location.hostname === 'docs.google.com' && location.pathname.startsWith('/forms');
let rules = [], busy = false;
const filled = new WeakSet();

// whole-word keyword match, first rule wins
function findAnswer(text) {
  const t = ' ' + norm(text) + ' ';
  if (!t.trim()) return null;
  for (const r of rules) {
    const keys = r.keys.split(',').map(norm).filter(Boolean);
    if (keys.some(k => t.includes(' ' + k + ' '))) return r.answer;
  }
  return null;
}

function setVal(el, v) {
  const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype
    : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
  ['input', 'change', 'blur'].forEach(e => el.dispatchEvent(new Event(e, { bubbles: true })));
}

const mark = el => { el.style.outline = '2px solid #fbc02d'; el.style.outlineOffset = '2px'; };
const visible = el => !!(el.offsetParent || el.getClientRects().length);
const optMatch = (text, a) => { const t = norm(text), x = norm(a); return t === x || (x.length > 2 && t.includes(x)); };

// ---------- label detection (generic sites) ----------
function ownLabel(el) {
  const p = [];
  if (el.labels) [...el.labels].forEach(l => p.push(l.textContent));
  (el.getAttribute('aria-labelledby') || '').split(' ').forEach(i => p.push(document.getElementById(i)?.textContent));
  p.push(el.getAttribute('aria-label'), el.placeholder, el.title);
  return p.filter(Boolean).join(' ');
}
function attrs(el) { return [el.name, el.id, el.getAttribute('autocomplete')].filter(Boolean).join(' '); }
function nearby(el) {
  const box = el.closest('label,li,tr,td,p,div');
  return (box?.textContent || '').slice(0, 80);
}
function groupQ(el) {
  const g = el.closest('fieldset,[role="radiogroup"],[role="group"]');
  if (!g) return '';
  return g.querySelector('legend')?.textContent
    || (g.getAttribute('aria-labelledby') || '').split(' ').map(i => document.getElementById(i)?.textContent).join(' ')
    || g.getAttribute('aria-label') || '';
}
const answerFor = el => findAnswer(ownLabel(el)) ?? findAnswer(attrs(el)) ?? findAnswer(nearby(el));

// never touch sensitive fields
const SKIP_TYPES = ['password', 'hidden', 'file', 'submit', 'button', 'image', 'reset', 'search', 'range', 'color'];
const SENSITIVE = /(password|passcode|\botp\b|\bcvv\b|\bcvc\b|card number|cc number|\bssn\b|aadhaar|aadhar|\bpan\b|captcha)/i;

function fillGeneric() {
  let count = 0;
  const seenGroups = new Set();
  for (const el of document.querySelectorAll('input, textarea, select')) {
    if (filled.has(el) || el.disabled || el.readOnly || !visible(el)) continue;
    const type = (el.type || '').toLowerCase();
    if (SKIP_TYPES.includes(type)) continue;
    if (SENSITIVE.test(ownLabel(el) + ' ' + attrs(el)) || /^cc-/.test(el.getAttribute('autocomplete') || '')) continue;

    try {
      if (type === 'radio') {
        const key = (el.form ? 'f' : 'd') + el.name;
        if (!el.name || seenGroups.has(key)) continue;
        seenGroups.add(key);
        const group = [...document.querySelectorAll(`input[type="radio"][name="${CSS.escape(el.name)}"]`)];
        if (group.some(r => r.checked)) continue;
        const ans = findAnswer(groupQ(el)) ?? findAnswer(el.name);
        if (!ans) continue;
        const hit = group.find(r => optMatch(ownLabel(r) || r.value, ans) || optMatch(r.value, ans));
        if (hit) { hit.click(); mark(hit.parentElement || hit); filled.add(el); count++; }
      } else if (type === 'checkbox') {
        const group = el.name ? [...document.querySelectorAll(`input[type="checkbox"][name="${CSS.escape(el.name)}"]`)] : [el];
        if (group.length > 1) {
          const key = 'c' + el.name;
          if (seenGroups.has(key)) continue;
          seenGroups.add(key);
          const ans = findAnswer(groupQ(el)) ?? findAnswer(el.name);
          if (!ans) continue;
          let done = false;
          for (const a of ans.split(';').map(s => s.trim()).filter(Boolean)) {
            const hit = group.find(b => optMatch(ownLabel(b) || b.value, a));
            if (hit && !hit.checked) { hit.click(); mark(hit.parentElement || hit); done = true; }
          }
          if (done) count++;
        } else {
          const ans = answerFor(el);
          if (ans && /^(yes|true|y|1|check|checked)$/i.test(ans) && !el.checked) { el.click(); mark(el.parentElement || el); filled.add(el); count++; }
        }
      } else if (el.tagName === 'SELECT') {
        if (el.selectedIndex > 0 && el.value) continue;
        const ans = answerFor(el);
        if (!ans) continue;
        const hit = [...el.options].find(o => o.value && (optMatch(o.textContent, ans) || optMatch(o.value, ans)));
        if (hit) { setVal(el, hit.value); mark(el); filled.add(el); count++; }
      } else {
        if (el.value) continue;
        const ans = answerFor(el);
        if (ans) { setVal(el, ans); mark(el); filled.add(el); count++; }
      }
    } catch (e) {}
  }
  return count;
}

// ---------- Google Forms (original logic) ----------
const gOpt = o => norm(o.getAttribute('data-value') || o.getAttribute('aria-label') || o.textContent);
const gMatch = (o, a) => { const t = gOpt(o), x = norm(a); return t === x || (x.length > 2 && t.includes(x)); };

async function fillGItem(item) {
  const title = item.querySelector('[role="heading"]')?.textContent || '';
  const answer = findAnswer(title);
  if (!answer) return false;

  const text = item.querySelector('input[type="text"], input[type="email"], input[type="url"], input[type="number"], input[type="tel"], textarea');
  if (text && !text.value) { setVal(text, answer); mark(text); return true; }

  const date = item.querySelector('input[type="date"]');
  if (date && !date.value) { setVal(date, answer); mark(date); return true; }

  const radios = [...item.querySelectorAll('[role="radio"]')];
  if (radios.length) {
    if (radios.some(r => r.getAttribute('aria-checked') === 'true')) return false;
    const hit = radios.find(r => gMatch(r, answer));
    if (hit) { hit.click(); mark(hit); return true; }
    return false;
  }

  const boxes = [...item.querySelectorAll('[role="checkbox"]')];
  if (boxes.length) {
    let done = false;
    for (const a of answer.split(';').map(s => s.trim()).filter(Boolean)) {
      const hit = boxes.find(b => gMatch(b, a));
      if (hit && hit.getAttribute('aria-checked') !== 'true') { hit.click(); mark(hit); done = true; }
    }
    return done;
  }

  const dd = item.querySelector('[role="listbox"]');
  if (dd) {
    dd.click(); await sleep(350);
    const hit = [...item.querySelectorAll('[role="option"]')].find(o => gMatch(o, answer));
    if (hit) { hit.click(); await sleep(150); return true; }
    document.body.click();
  }
  return false;
}

async function fillGoogle() {
  let count = 0;
  for (const item of document.querySelectorAll('[role="listitem"]')) {
    try { if (await fillGItem(item)) count++; } catch (e) {}
  }
  return count;
}

// ---------- entry points ----------
async function fillForm() {
  if (busy) return 0;
  busy = true;
  let count = 0;
  try {
    ({ rules = [] } = await chrome.storage.local.get('rules'));
    count = isGForm ? await fillGoogle() : fillGeneric();
  } finally { busy = false; }
  return count;
}

chrome.runtime.onMessage.addListener(m => {
  if (m.type === 'FILL') fillForm().then(count => chrome.runtime.sendMessage({ type: 'COUNT', count }).catch(() => {}));
  return false;
});

// auto-fill only on sites you've switched on in the popup
(async () => {
  if (window !== window.top && !isGForm) return;
  const { autoSites = [] } = await chrome.storage.local.get('autoSites');
  if (!autoSites.includes(location.hostname)) return;
  await sleep(1000);
  fillForm();
  let t;
  new MutationObserver(() => { clearTimeout(t); t = setTimeout(fillForm, 800); })
    .observe(document.body, { childList: true, subtree: true });
})();
