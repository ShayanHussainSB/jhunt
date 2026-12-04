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
  answer: (m) => call('/api/answer', { id: m.id, question: m.question }),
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

// Just installed, or updated: a dashboard that is already open learns of it at once, without a reload.
chrome.runtime.onInstalled.addListener(async () => {
  try {
    for (const tab of await chrome.tabs.query({ url: [`${JHUNT}/*`, 'http://localhost:4747/*'] })) chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['dash.js'] }).catch(() => {})
  } catch {}
})

// A link that opens in a new tab takes the job with it: the new tab is about the job its opener was about.
chrome.tabs.onCreated.addListener(async (tab) => {
  if (tab.openerTabId == null) return
  const from = `tab:${tab.openerTabId}`, rec = (await chrome.storage.session.get(from))[from]
  if (rec) chrome.storage.session.set({ [`tab:${tab.id}`]: rec })
})
chrome.tabs.onRemoved.addListener((id) => chrome.storage.session.remove(`tab:${id}`))
