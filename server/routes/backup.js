// Backup and export: your data in the formats other tools read. Every one is a download and changes nothing.
//   jobs.csv       one row per job, for a spreadsheet
//   data.json      everything in the database, as plain JSON
//   jhunt.db       the SQLite database itself, as one consistent file
//   backup.tar.gz  the whole data folder (database, resumes, cover letters, PDFs): what tools/restore.js puts back
// Saved API keys are never in any of them.
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawn } = require('node:child_process')
const express = require('express')
const store = require('../../store')
const { version } = require('../../package.json')
const { ROOT, json, today, remember } = require('../lib.js')

const COLUMNS = ['company', 'title', 'status', 'fit', 'scoredBy', 'location', 'workType', 'salary', 'source', 'posted', 'found', 'appliedAt', 'interviewAt', 'followedUpAt', 'url', 'notes', 'contacts', 'verdict']
// One CSV cell. A cell that a spreadsheet would run as a formula (=, +, -, @ first) is made plain text.
const cell = (v) => { const s = String(v ?? '').replace(/^([=+\-@\t\r])/, "'$1"); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
const contactsText = (list) => (Array.isArray(list) ? list : []).map((c) => [c.name, c.role, c.email, c.link].filter(Boolean).join(', ')).join('; ')
const csv = (jobs) => [COLUMNS.join(','), ...jobs.map((j) => COLUMNS.map((k) => cell(k === 'contacts' ? contactsText(j.contacts) : j[k])).join(','))].join('\r\n') + '\r\n'

const everything = () => ({
  app: 'jhunt', version, exportedAt: new Date().toISOString(),
  jobs: store.jobs.list().map((j) => store.jobs.get(j.id, { full: true })),
  profile: store.profile.read(),
  docs: Object.fromEntries(['preferences', 'clarifications', 'original', 'linkedin'].map((k) => [k, store.docs.get(k, '')])),
  settings: Object.fromEntries(['sourcesOff', 'categories', 'vocabulary', 'customSources'].map((k) => [k, store.settings.get(k)])),
  github: store.snapshots.get('github'), linkedinKit: store.snapshots.get('linkedinKit'),
  history: store.history.recent(500),
})

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'jhunt-export-'))
const name = (ext) => `jhunt-${today()}.${ext}`
const router = express.Router()

router.get('/api/export/:kind', (req, res, next) => {
  const send = (file, type, body) => { res.set('Content-Disposition', `attachment; filename="${file}"`).type(type); if (body !== undefined) res.send(body) }
  const { kind } = req.params
  if (kind === 'jobs.csv') return send(name('csv'), 'text/csv; charset=utf-8', '\ufeff' + csv(store.jobs.list())) // the mark at the start makes Excel read accents right
  if (kind === 'data.json') return send(name('json'), 'application/json', JSON.stringify(everything(), null, 2))
  if (!['jhunt.db', 'backup.tar.gz'].includes(kind)) return next()
  const dir = tmp(), db = store.snapshot(path.join(dir, 'jobhunt.db')), done = () => fs.rmSync(dir, { recursive: true, force: true })
  if (kind === 'jhunt.db') { send(name('db'), 'application/vnd.sqlite3'); return fs.createReadStream(db).on('close', done).pipe(res) }
  // Everything in the data folder by name, with the copy of the database in place of the live one. The Trash, scratch
  // files and the demo's data stay behind.
  const keep = fs.readdirSync(store.dataDir()).filter((f) => !/^jobhunt\.db/.test(f) && !['trash', 'tmp', 'demo'].includes(f) && !f.startsWith('.'))
  const tar = spawn('tar', ['-czf', '-', '-C', store.dataDir(), ...keep, '-C', dir, 'jobhunt.db'], { stdio: ['ignore', 'pipe', 'ignore'] })
  tar.on('error', () => { done(); if (!res.headersSent) res.status(500).json({ error: 'A full backup needs the tar program, which this computer does not seem to have. The other formats work without it.' }) })
  tar.stdout.once('data', () => { send(name('tar.gz'), 'application/gzip'); remember('Full backup downloaded') })
  tar.stdout.pipe(res)
  tar.on('close', done)
})

// The browser extension as one file to download: the extension folder of this copy, zipped as it is.
router.get('/extension.zip', (req, res) => {
  const zip = spawn('zip', ['-r', '-q', '-', '.', '-x', '*.DS_Store'], { cwd: path.join(ROOT, 'extension'), stdio: ['ignore', 'pipe', 'ignore'] })
  zip.on('error', () => { if (!res.headersSent) res.status(500).json({ error: 'This computer has no zip program. Use the extension folder inside the Jhunt folder instead: it is the same thing.' }) })
  zip.stdout.once('data', () => res.set('Content-Disposition', 'attachment; filename="jhunt-extension.zip"').type('application/zip'))
  zip.stdout.pipe(res)
})

// One press from the dashboard: open the browser's extensions page and show the extension folder beside it, so all
// that is left is to switch on Developer mode and drag the folder in. A web page may not open that address itself;
// this server, running on the same computer, may. The browser is picked from a fixed list, never from the request's text.
const BROWSERS = { chrome: ['Google Chrome', 'google-chrome'], edge: ['Microsoft Edge', 'microsoft-edge'], brave: ['Brave Browser', 'brave-browser'], arc: ['Arc', ''] }
router.post('/api/extension/setup', json, (req, res) => {
  const [app, bin] = BROWSERS[req.body.browser] || BROWSERS.chrome, dir = path.join(ROOT, 'extension'), mac = process.platform === 'darwin'
  if (!mac && (process.platform !== 'linux' || !bin)) return res.status(400).json({ error: 'Jhunt can only do this by itself on macOS and Linux. Follow the steps below instead.' })
  const start = (cmd, args) => new Promise((done) => { const p = spawn(cmd, args, { stdio: 'ignore', detached: !mac }); p.on('error', () => done(false)); mac ? p.on('close', (code) => done(code === 0)) : (p.unref(), setTimeout(() => done(true), 300)) })
  Promise.all([start(mac ? 'open' : bin, mac ? ['-a', app, 'chrome://extensions'] : ['chrome://extensions']), start(mac ? 'open' : 'xdg-open', mac ? ['-R', dir] : [path.dirname(dir)])]).then(([page, folder]) => {
    if (!page) return res.status(502).json({ error: `Jhunt could not open ${app}. Follow the steps below instead.` })
    res.json({ ok: true, browser: app, folder })
  })
})

module.exports = { router, csv, everything }
