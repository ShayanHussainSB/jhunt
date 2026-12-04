// The page itself, everything it shows (one big read), and the documents it links to.
const fs = require('node:fs')
const path = require('node:path')
const express = require('express')
const store = require('../../store')
const { sourceInfo } = require('../../tools/fetch_jobs.js')
const { ROOT, listDir, hasResume } = require('../lib.js')
const { KINDS, cleanable, staleFolders, maxAge } = require('../services/cleanup.js')
const { TEMPLATE_INFO, templateOf, pdfOf } = require('../services/pdf.js')
const agents = require('../services/agents.js')
const apis = require('../services/apis.js')
const runner = require('../services/runner.js')
const linkedin = require('../services/linkedin.js')
const onboarding = require('../services/onboarding.js')
const update = require('../services/update.js')
const extension = require('../services/extension.js')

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
    extension: path.join(ROOT, 'extension'), extensionId: extension.ORIGIN.split('//')[1], // where the browser extension is, for the page to say where to load it from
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

module.exports = { router, state }
