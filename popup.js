const $ = id => document.getElementById(id);
chrome.storage.local.get({ enabled: true, sent: {} }, s => {
  $('enabled').checked = s.enabled;
  $('count').textContent = Object.keys(s.sent).length + ' emails tracked so far';
});
$('enabled').onchange = e => chrome.storage.local.set({ enabled: e.target.checked });
if (SERVER.includes('YOUR-WORKER')) $('warn').textContent = 'Backend not set up yet: put your worker URL in config.js.';
