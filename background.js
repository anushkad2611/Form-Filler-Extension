importScripts('config.js');

// private random token per install, created automatically
async function getToken() {
  let { token } = await chrome.storage.local.get('token');
  if (!token) { token = crypto.randomUUID() + crypto.randomUUID(); await chrome.storage.local.set({ token }); }
  return token;
}
chrome.runtime.onInstalled.addListener(getToken);

chrome.runtime.onMessage.addListener((m, _s, send) => {
  (async () => {
    const token = await getToken();
    try {
      if (m.type === 'REGISTER') {
        const r = await fetch(SERVER + '/register', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-token': token },
          body: JSON.stringify(m.data),
        });
        send({ ok: r.ok });
      } else if (m.type === 'STATUS') {
        const r = await fetch(SERVER + '/status?ids=' + m.ids.join(','), { headers: { 'x-token': token } });
        send({ ok: r.ok, data: r.ok ? await r.json() : {} });
      }
    } catch (e) { send({ ok: false }); }
  })();
  return true;
});
