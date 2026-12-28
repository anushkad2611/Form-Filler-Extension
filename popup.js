const list = document.getElementById('list');
const msg = t => { const m = document.getElementById('msg'); m.textContent = t; setTimeout(() => m.textContent = '', 2500); };
let host = '';

function addRow(k = '', a = '') {
  const d = document.createElement('div'); d.className = 'row';
  d.innerHTML = '<input class="k" placeholder="keywords e.g. first name, given name"><input class="a" placeholder="answer"><button class="x">×</button>';
  d.querySelector('.k').value = k; d.querySelector('.a').value = a;
  d.querySelector('.x').onclick = () => d.remove();
  list.appendChild(d);
}

const DEFAULTS = [
  ['first name, given name, fname', ''],
  ['last name, surname, family name, lname', ''],
  ['full name, your name, candidate name, name', ''],
  ['email, e-mail, mail id', ''],
  ['phone, mobile, contact number, whatsapp', ''],
  ['linkedin', ''],
  ['github', ''],
  ['portfolio, website', ''],
  ['college, university, institute', ''],
  ['city, current location', ''],
];

(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try { host = new URL(tab.url).hostname; } catch { host = ''; }
  document.getElementById('host').textContent = host || 'this site';

  let { rules = [], autoSites = [] } = await chrome.storage.local.get(['rules', 'autoSites']);
  if (!rules.length) rules = DEFAULTS.map(([keys, answer]) => ({ keys, answer }));
  rules.forEach(r => addRow(r.keys, r.answer));
  document.getElementById('auto').checked = autoSites.includes(host);
})();

document.getElementById('add').onclick = () => addRow();

document.getElementById('save').onclick = () => {
  const rules = [...list.querySelectorAll('.row')]
    .map(r => ({ keys: r.querySelector('.k').value.trim(), answer: r.querySelector('.a').value.trim() }))
    .filter(r => r.keys && r.answer);
  chrome.storage.local.set({ rules }, () => msg('Saved ✔'));
};

document.getElementById('auto').onchange = async e => {
  if (!host) return;
  const { autoSites = [] } = await chrome.storage.local.get('autoSites');
  const set = new Set(autoSites);
  e.target.checked ? set.add(host) : set.delete(host);
  chrome.storage.local.set({ autoSites: [...set] }, () => msg(e.target.checked ? 'Auto-fill on for ' + host : 'Auto-fill off'));
};

// every frame reports its own count; sum them
let total = 0;
chrome.runtime.onMessage.addListener(m => { if (m.type === 'COUNT') total += m.count; });

document.getElementById('fill').onclick = async () => {
  total = 0;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  chrome.tabs.sendMessage(tab.id, { type: 'FILL' }).catch(() => {});
  setTimeout(() => msg('Filled ' + total + ' fields'), 1500);
};
