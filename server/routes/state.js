// The page itself, everything it shows (one big read), and the documents it links to.
const fs = require('node:fs')
const path = require('node:path')
const express = require('express')
const store = require('../../store')
const { sourceInfo } = require('../../tools/fetch_jobs.js')
const { ROOT, json, listDir, hasResume, remember } = require('../lib.js')
const { KINDS, cleanable, staleFolders, maxAge } = require('../services/cleanup.js')
const { TEMPLATE_INFO, templateOf, pdfOf } = require('../services/pdf.js')
const agents = require('../services/agents.js')
const apis = require('../services/apis.js')
const runner = require('../services/runner.js')
const linkedin = require('../services/linkedin.js')
const onboarding = require('../services/onboarding.js')
const update = require('../services/update.js')

const ARCHIVE = path.join(ROOT, 'archive') // resumes exported before this dashboard existed, when the folder is there
const STATUSES = store.jobs.STATUSES

// While setting up, the page also needs to know which account the GitHub CLI is signed in as (asked once, not on every poll).
let gh = null
const onboardingState = () => { const s = onboarding.status(); return s.done ? s : { ...s, gh: (gh ??= onboarding.ghLogin()) } }

function state() {
  const jobs = store.jobs.list().map((j) => ({ ...j, files: listDir(store.appDir(j.id) || '', /\.(pdf|md)$/) }))
  const on = agents.installed()
  const cleanIds = Object.fromEntries(KINDS.map((k) => [k, cleanable(k)])) // the page names the jobs and counts a job of two kinds once
  return {
    jobs, statuses: STATUSES, ...runner.state(),
    ai: { ...agents.conf(), text: apis.view(), versions: agents.versions(on), usage: store.usage.recent(500) },
    agents: on,
    sources: { info: sourceInfo(), off: store.settings.list('sourcesOff'), last: store.settings.get('sourceStats') },
    profile: store.profile.read(),
    docs: Object.fromEntries(['preferences', 'clarifications', 'original'].map((k) => [k, store.docs.get(k, '')])),
    history: store.history.recent(200),
    clean: { ...Object.fromEntries(Object.entries(cleanIds).map(([k, ids]) => [k, ids.length])), ids: cleanIds, undo: !!store.settings.get('cleanupUndo'), days: maxAge(), files: staleFolders().length },
    archive: listDir(ARCHIVE, /\.pdf$/),
    templates: TEMPLATE_INFO,
    master: { exists: hasResume('master'), template: templateOf('master'), pdf: pdfOf('master'), pending: fs.existsSync(path.join(store.masterDir(), 'resume.prev.md')) },
    github: store.snapshots.get('github'),
    linkedin: store.snapshots.get('linkedinKit'),
    linkedinNow: linkedin.now(),
    onboarding: onboardingState(),
    update: update.view(),
    extension: path.join(ROOT, 'extension'), // where the browser extension is, for the page to say where to load it from
    categories: store.settings.list('categories').filter((c) => c && typeof c === 'object'),
  }
}

// Sends one PDF or markdown file from inside base, and nothing from anywhere else.
function sendFile(req, res, base, prefix) {
  let rel = ''
  try { rel = decodeURIComponent(req.path.slice(prefix.length)) } catch {}
  const file = store.inside(base, rel)
  if (!file || !/\.(pdf|md)$/.test(file) || !fs.existsSync(file)) return res.status(404).json({ error: 'not found' })
  res.type(file.endsWith('.pdf') ? 'application/pdf' : 'text/plain; charset=utf-8').send(fs.readFileSync(file))
}

const router = express.Router()
router.get('/', (req, res) => res.type('html').send(fs.readFileSync(path.join(ROOT, 'dashboard/index.html'))))
router.get('/api/state', (req, res) => res.json(state()))
// The one font, kept with the extension (which carries it too) and served from here: nothing is fetched from the internet.
router.get('/fonts/InterVariable.woff2', (req, res) => res.set('Cache-Control', 'public, max-age=2592000').type('font/woff2').send(fs.readFileSync(path.join(ROOT, 'extension/fonts/InterVariable.woff2'))))
router.get(/^\/files\/master\//, (req, res) => sendFile(req, res, store.masterDir(), '/files/master/'))
router.get(/^\/files\//, (req, res) => sendFile(req, res, path.join(store.dataDir(), 'applications'), '/files/'))
router.get(/^\/archive\//, (req, res) => sendFile(req, res, ARCHIVE, '/archive/'))

// Updating Jhunt, only when you press Update on the page: first what it would do, then doing it. Neither may be
// asked for by the extension or another website (server/index.js turns those away). The database is copied first.
const busy = () => { const r = runner.state(); return r.run.running || r.queue.length ? 'A run is going or waiting. Update when it has finished.' : '' }
let updating = false
router.post('/api/update/plan', json, async (req, res) => res.json(busy() ? { ok: false, why: busy() } : await update.plan()))
router.post('/api/update/apply', json, async (req, res) => {
  if (updating) return res.status(409).json({ error: 'An update is already going.' })
  if (busy()) return res.status(409).json({ error: busy() })
  updating = true; runner.hold(true)
  let restart = false
  try {
    const p = await update.apply(String(req.body.target || ''), { backup: (to) => {
      const dir = path.join(store.dataDir(), 'backups'), file = path.join(dir, `before-update-${to}.db`)
      fs.mkdirSync(dir, { recursive: true }); fs.rmSync(file, { force: true })
      store.snapshot(file)
    } })
    remember(`Jhunt updated from ${p.from} to ${p.to}`)
    restart = p.restart
    res.json({ ok: true, from: p.from, to: p.to, restart })
    if (restart) setTimeout(() => process.exit(update.RESTART), 500) // the process that started this one starts the new version
  } catch (e) { res.status(500).json({ error: e.message }) } finally { if (!restart) { updating = false; runner.hold(false) } }
})

module.exports = { router, state }
