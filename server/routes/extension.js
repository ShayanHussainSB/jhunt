// Setting the browser extension up from the dashboard: its pass, its download, and opening the browser's own
// extensions page for you.
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { spawn } = require('node:child_process')
const express = require('express')
const extension = require('../services/extension.js')
const { build } = require('../../tools/build_extension.js')
const { ROOT, json, jobName, today, remember } = require('../lib.js')
const store = require('../../store')
const { application, brief } = require('./applications.js')

const router = express.Router()
const kind = (b) => (b === 'firefox' ? 'firefox' : 'chrome')

// The pass, for the extension's own script on this page. A browser says where a request comes from: only one made
// from this page itself gets it.
router.get('/api/extension/pair', (req, res) => {
  if (!req.headers.origin && !['same-origin', undefined].includes(req.headers['sec-fetch-site'])) return res.status(403).json({ error: 'forbidden' })
  res.set('Cache-Control', 'no-store').json({ token: extension.token() })
})

// The extension for one browser as one file to download. Firefox loads the zip as it is.
router.get('/extension.zip', (req, res) => {
  const b = kind(req.query.browser), zip = spawn('zip', ['-r', '-q', '-', '.', '-x', '*.DS_Store'], { cwd: build(b), stdio: ['ignore', 'pipe', 'ignore'] })
  zip.on('error', () => { if (!res.headersSent) res.status(500).json({ error: 'This computer has no zip program. Use the extension folder inside the Jhunt folder instead: it is the same thing.' }) })
  zip.stdout.once('data', () => res.set('Content-Disposition', `attachment; filename="jhunt-extension-${b}.zip"`).type('application/zip'))
  zip.stdout.pipe(res)
})

// One press from the dashboard: open the browser's extensions page and show the extension folder beside it (or, with
// pageOnly, just the page: for reloading or removing an extension already added). A web
// page may not open that address itself; this server, running on the same computer, may. The browser is picked from
// a fixed list, never from the request's text.
//   [the app's name on a Mac, its command on Linux, the page to open, what to show in the folder window]
const chromeFamily = (app, bin) => [app, bin, 'chrome://extensions', () => path.join(ROOT, 'extension')]
const BROWSERS = { chrome: chromeFamily('Google Chrome', 'google-chrome'), edge: chromeFamily('Microsoft Edge', 'microsoft-edge'), brave: chromeFamily('Brave Browser', 'brave-browser'), arc: chromeFamily('Arc', ''),
  firefox: ['Firefox', 'firefox', 'about:debugging#/runtime/this-firefox', () => path.join(build('firefox'), 'manifest.json')] }
router.post('/api/extension/setup', json, (req, res) => {
  const [app, bin, page, show] = BROWSERS[req.body.browser] || BROWSERS.chrome, mac = process.platform === 'darwin'
  if (!mac && (process.platform !== 'linux' || !bin)) return res.status(400).json({ error: 'Jhunt can only do this by itself on macOS and Linux. Follow the steps below instead.' })
  const pageOnly = req.body.pageOnly === true, target = pageOnly ? '' : show()
  const start = (cmd, args) => new Promise((done) => { const p = spawn(cmd, args, { stdio: 'ignore', detached: !mac }); p.on('error', () => done(false)); mac ? p.on('close', (code) => done(code === 0)) : (p.unref(), setTimeout(() => done(true), 300)) })
  Promise.all([start(mac ? 'open' : bin, mac ? ['-a', app, page] : [page]), pageOnly ? false : start(mac ? 'open' : 'xdg-open', mac ? ['-R', target] : [path.dirname(target)])]).then(([opened, folder]) => {
    if (!opened) return res.status(502).json({ error: `Jhunt could not open ${app}. Follow the steps below instead.` })
    res.json({ ok: true, browser: app, folder, path: target })
  })
})

// ---- On an application form: what you send for one job, in one answer. The resume itself is fetched as a file.
const linkish = (v) => /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(v) && !/^\d/.test(v)
router.post('/api/ext/kit', json, (req, res) => {
  const a = typeof req.body.id === 'string' ? application(req.body.id) : null, j = a && store.jobs.get(req.body.id)
  if (!j) return res.status(404).json({ error: 'That job is not in your list.' })
  const p = store.profile.read()
  res.json({ job: brief(j), cover: a.cover, pdf: a.resume && a.pdf ? `/files/${j.id}/${encodeURIComponent(a.pdf)}` : '', pdfName: a.pdf || '',
    details: p.fields.filter((f) => (f.value || '').trim()).map((f) => { const v = f.value.trim(); return { label: f.label, value: v, full: linkish(v) ? `https://${v}` : v } }),
    answers: p.answers.filter((x) => (x.question || '').trim() && (x.answer || '').trim()).map((x) => ({ question: x.question, answer: x.answer })) })
})
// Your jobs to pick the one a form belongs to, the ones with a resume ready first. Every job is there, so the one you
// are applying to can always be found by typing its name; jobs you set aside come last.
router.post('/api/ext/jobs', json, (req, res) => {
  const rank = { ready: 0, recommended: 1, interview: 2, applied: 3, offer: 4 }, r = (j) => rank[j.status] ?? 9
  res.json({ jobs: store.jobs.list().sort((x, y) => r(x) - r(y) || (y.fit ?? 0) - (x.fit ?? 0)).slice(0, 500).map(brief) })
})
// "This address is that job's": remembered, so the form is recognised the next time without asking.
router.post('/api/ext/link', json, (req, res) => {
  const j = typeof req.body.id === 'string' ? store.jobs.get(req.body.id) : null, url = String(req.body.url || '').slice(0, 1000)
  if (!j) return res.status(404).json({ error: 'That job is not in your list.' })
  if (!/^https?:\/\//.test(url) || !URL.canParse(url)) return res.status(400).json({ error: 'Not a web address.' })
  const links = [...new Set([...(Array.isArray(j.links) ? j.links : []), url])].filter((u) => u !== j.url).slice(-10)
  store.jobs.update(j.id, { links })
  // a form is one job's: an address once remembered for another job (a wrong guess you have now corrected) is let go
  const here = extension.parts(url)
  for (const o of store.jobs.list()) {
    if (o.id === j.id || !Array.isArray(o.links)) continue
    const keep = o.links.filter((l) => !extension.sameForm(extension.parts(l), here) && !extension.sameForm(here, extension.parts(l)))
    if (keep.length !== o.links.length) store.jobs.update(o.id, { links: keep })
  }
  res.json({ ok: true })
})
router.post('/api/ext/applied', json, (req, res) => {
  const j = typeof req.body.id === 'string' ? store.jobs.get(req.body.id) : null
  if (!j) return res.status(404).json({ error: 'That job is not in your list.' })
  if (j.status !== 'applied') { store.jobs.update(j.id, { status: 'applied', appliedAt: today() }); remember(`${jobName(j)} marked applied`, j.id) }
  res.json({ ok: true })
})

// What the extension's files are on this computer now, as one fingerprint. The extension compares it with the files
// it was loaded from: when they differ, a newer extension is on disk and it can reload itself to use it. It is told
// nothing but the fingerprint, and it takes its code from the folder it was added from, never from here.
// For Firefox the built copy is refreshed first, since that is the folder Firefox loaded.
const FILES = ['manifest.json', 'background.js', 'content.js', 'dash.js', 'grab.js']
const fingerprint = (dir) => { const h = crypto.createHash('sha256'); for (const f of FILES) h.update(fs.readFileSync(path.join(dir, f))).update('\0'); return h.digest('hex') }
router.post('/api/ext/version', json, (req, res) => {
  const b = kind(req.body.browser)
  res.json({ hash: fingerprint(b === 'firefox' ? build('firefox') : path.join(ROOT, 'extension')) })
})

module.exports = { router, fingerprint, FILES }
