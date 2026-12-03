// The only part of the extension that talks to Jhunt, and Jhunt is the only place it talks to: the server on your own
// computer. It sends the job you chose to save, asks whether a job is already in your list, and can start a tailored
// resume. Nothing goes anywhere else.
// ponytail: the address is fixed. If you start Jhunt on another PORT, change it here and in manifest.json's host_permissions.
const JHUNT = 'http://127.0.0.1:4747'

async function call(path, body) {
  try {
    const { token } = await chrome.storage.local.get('token') // the pass the dashboard gave this extension (see dash.js)
    const r = await fetch(JHUNT + path + (token ? `?ext=${encodeURIComponent(token)}` : ''), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const data = await r.json().catch(() => ({}))
    return r.ok ? { ok: true, ...data } : { ok: false, error: data.error || `Jhunt answered with an error (${r.status}).` }
  } catch { return { ok: false, down: true, error: 'Jhunt is not running. In the Jhunt folder, start it with: npm start' } }
}

const ASK = {
  save: (m) => call('/api/addjob', m.job),
  lookup: (m) => call('/api/lookup', { url: m.url }),
  insight: (m) => call('/api/insight', m.job),
  tailor: (m) => call('/api/run', { action: 'apply', arg: m.id }),
  pair: async (m) => { await chrome.storage.local.set({ token: String(m.token || '').slice(0, 200) }); return { ok: true } },
}
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (!ASK[m?.type]) return
  ASK[m.type](m).then(reply)
  return true // the answer comes later
})

// The toolbar button works on any page, also one the Jhunt button does not show on by itself.
chrome.action.onClicked.addListener(async (tab) => {
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['grab.js', 'content.js'] })
    await chrome.tabs.sendMessage(tab.id, { type: 'show' })
  } catch {} // a page the browser lets no extension into (its own settings pages, the web store)
})

// Just installed, or updated: a dashboard that is already open learns of it at once, without a reload.
chrome.runtime.onInstalled.addListener(async () => {
  try {
    for (const tab of await chrome.tabs.query({ url: [`${JHUNT}/*`, 'http://localhost:4747/*'] })) chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['dash.js'] }).catch(() => {})
  } catch {}
})
