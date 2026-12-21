// The only part of the extension that talks to Jhunt, and Jhunt is the only place it talks to: the server on your own
// computer. It sends the job you chose to save, asks whether a job is already in your list, and can start a tailored
// resume. Nothing goes anywhere else.
// ponytail: the address is fixed. If you start Jhunt on another PORT, change it here and in manifest.json (host_permissions, and the second content script's matches).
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
  lookup: (m) => call('/api/lookup', { url: m.url, title: m.title, company: m.company }),
  insight: (m) => call('/api/insight', m.job),
  tailor: (m) => call('/api/run', { action: 'apply', arg: m.id }),
  // ---- on an application form
  kit: (m) => call('/api/ext/kit', { id: m.id }),
  jobs: () => call('/api/ext/jobs', {}),
  link: (m) => call('/api/ext/link', { id: m.id, url: m.url }),
  applied: (m) => call('/api/ext/applied', { id: m.id }),
  answer: (m) => call('/api/answer', { id: m.id, question: m.question, previous: m.previous }), // with previous: write a different answer
  formAnswers: (m) => call('/api/answer', { mode: 'form', id: m.id, questions: m.questions }), // every question on the form, in one AI call
  // The tailored resume itself, as text a page script can turn back into a file (a message cannot carry a file).
  file: async (m) => {
    if (!/^\/files\/[a-z0-9-]+\/[^/]+\.pdf$/i.test(m.path || '')) return { ok: false, error: 'Not a resume file.' }
    try {
      const { token } = await chrome.storage.local.get('token')
      const r = await fetch(JHUNT + m.path + (token ? `?ext=${encodeURIComponent(token)}` : ''))
      if (!r.ok) return { ok: false, error: 'The resume PDF is not there. Save the resume in Jhunt to build it.' }
      const bytes = new Uint8Array(await r.arrayBuffer())
      let bin = ''
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
      return { ok: true, b64: btoa(bin) }
    } catch { return { ok: false, error: 'Jhunt is not running. In the Jhunt folder, start it with: npm start' } }
  },
  // The job a tab is about, remembered so the page it sends you to (the company's own form, often in a new tab) knows
  // which job you are applying to. Kept only while the browser is open, and forgotten after 45 minutes.
  seen: async (m, sender) => {
    if (!sender.tab) return { ok: true }
    const k = `tab:${sender.tab.id}`
    await (m.job ? chrome.storage.session.set({ [k]: { job: m.job, at: Date.now() } }) : chrome.storage.session.remove(k)) // a job that is not in your list: the tab is no longer about the last one
    return { ok: true }
  },
  carried: async (m, sender) => {
    const k = `tab:${sender.tab?.id}`, rec = (await chrome.storage.session.get(k))[k]
    return { ok: true, job: rec && Date.now() - rec.at < 45 * 60e3 ? rec.job : null }
  },
  // ---- keeping itself up to date
  fresh: () => freshness(),
  // Reload from the folder this extension was added from. The page that asked reloads itself too.
  reload: async () => { const s = await freshness(true); await chrome.storage.local.set({ triedHash: s.theirs || '' }); setTimeout(() => chrome.runtime.reload(), 200); return { ok: true } },
  pair: async (m) => { await chrome.storage.local.set({ token: String(m.token || '').slice(0, 200) }); return { ok: true } },
}
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (!ASK[m?.type]) return
  ASK[m.type](m, sender).then(reply, () => reply({ ok: false, error: 'The Jhunt extension hit a problem. Reload this page.' }))
  return true // the answer comes later
})

// The toolbar button works on any page, also one the Jhunt button does not show on by itself.
chrome.action.onClicked.addListener(async (tab) => {
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['grab.js', 'content.js'] })
    await chrome.tabs.sendMessage(tab.id, { type: 'show' })
  } catch {} // a page the browser lets no extension into (its own settings pages, the web store)
})

// Just installed, or updated: a dashboard that is already open learns of it at once, and job pages and forms that are
// already open get the panel back, without a reload (the old panel on them was cut off by the update).
chrome.runtime.onInstalled.addListener(async () => {
  try {
    for (const tab of await chrome.tabs.query({ url: [`${JHUNT}/*`, 'http://localhost:4747/*'] })) chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['dash.js'] }).catch(() => {})
    for (const tab of await chrome.tabs.query({ url: chrome.runtime.getManifest().content_scripts[0].matches })) chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['grab.js', 'content.js'] }).catch(() => {})
  } catch {}
})

// A link that opens in a new tab takes the job with it: the new tab is about the job its opener was about.
chrome.tabs.onCreated.addListener(async (tab) => {
  if (tab.openerTabId == null) return
  const from = `tab:${tab.openerTabId}`, rec = (await chrome.storage.session.get(from))[from]
  if (rec) chrome.storage.session.set({ [`tab:${tab.id}`]: rec })
})
chrome.tabs.onRemoved.addListener((id) => chrome.storage.session.remove(`tab:${id}`))

// ---- Is a newer extension on this computer than the one running? After Jhunt is updated (git pull), the files in
// the folder this extension was added from are newer than the ones the browser loaded. The fingerprint of the files
// as loaded is taken once, when the extension starts; Jhunt says what the files are now. When they differ, the panel
// and the dashboard offer one press that reloads the extension from that same folder. No code comes from Jhunt.
const FILES = ['manifest.json', 'background.js', 'content.js', 'dash.js', 'grab.js'] // the same list, in the same order, as server/routes/extension.js
const FIREFOX = chrome.runtime.getURL('').startsWith('moz-extension:')
async function ownHash() {
  const enc = new TextEncoder(), parts = []
  for (const f of FILES) { parts.push(new Uint8Array(await (await fetch(chrome.runtime.getURL(f))).arrayBuffer()), enc.encode('\0')) }
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0
  for (const p of parts) { all.set(p, at); at += p.length }
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', all))].map((x) => x.toString(16).padStart(2, '0')).join('')
}
// Taken once for each time the browser loads the extension, and kept while the browser stays open. The browser wakes
// this script as it starts (onStartup), so the files are read before an update can change them on disk.
chrome.runtime.onStartup.addListener(() => {})
const loadedHash = (async () => { const { extHash } = await chrome.storage.session.get('extHash'); if (extHash) return extHash; const h = await ownHash(); await chrome.storage.session.set({ extHash: h }); return h })()
let lastLook = { at: 0, state: { ok: true, stale: false, manual: false } }
async function freshness(now) {
  if (!now && Date.now() - lastLook.at < 15000) return lastLook.state
  const mine = await loadedHash.catch(() => ''), r = await call('/api/ext/version', { browser: FIREFOX ? 'firefox' : 'chrome' })
  if (!r.ok || !r.hash || !mine) return { ok: true, stale: false, manual: false }
  const { triedHash } = await chrome.storage.local.get('triedHash')
  // Reloading was tried for these very files and nothing changed: this copy was added from another folder (another
  // Jhunt folder, dist/, or a download), not from the extension folder of the Jhunt that is running, so it has to be
  // added again from that folder.
  const state = { ok: true, stale: r.hash !== mine, manual: r.hash !== mine && triedHash === r.hash, theirs: r.hash }
  lastLook = { at: Date.now(), state }
  return state
}
