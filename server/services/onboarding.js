// Setting up: the steps a new person goes through before the dashboard opens. Each step's result is kept in the
// settings, so setup can be left and picked up again.
//   ai > resume > github (optional) > linkedin (optional) > build > check > confirm > welcome
const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const store = require('../../store')
const agents = require('./agents.js')
const runner = require('./runner.js')
const { ROOT, remember } = require('../lib.js')

class Refused extends Error { constructor(message, code = 400) { super(message); this.code = code } } // a step that cannot go ahead, with words for the person

const get = () => store.settings.get('onboarding') || {}
const set = (patch) => { const o = { ...get(), ...patch }; store.settings.set('onboarding', o); return o }
const UNREADABLE = 'We could not read text from that file. If it is a scan, paste your resume as text instead.'

function status() {
  const o = get()
  if (o.done) return { done: true, step: null }
  const step = !o.ai ? 'ai' : !o.resume ? 'resume' : !o.github ? 'github' : !o.linkedin ? 'linkedin' : !o.built ? 'build' : !o.checked ? 'check' : !o.confirmed ? 'confirm' : 'welcome'
  return { done: false, step, ai: !!o.ai, resume: !!o.resume, github: o.github || null, linkedin: o.linkedin || null, built: !!o.built, buildFailed: !!o.buildFailed, checked: !!o.checked, confirmed: !!o.confirmed }
}

// Until the profile exists, the dashboard's own actions are closed: there is nothing for them to work on.
const OPEN = ['/api/ai', '/api/ai-test', '/api/stop', '/api/profile']
function closed(method, urlPath) {
  const o = get()
  return method === 'POST' && urlPath.startsWith('/api/') && !o.done && !o.built && !urlPath.startsWith('/api/onboarding/') && !OPEN.includes(urlPath)
}

// Step 1: the agent must really answer. That proves it is installed and signed in.
async function connectAi(agent) {
  if (!Object.hasOwn(agents.AGENTS, agent)) return { ok: false, error: 'Unknown agent.' }
  const r = await agents.test(agent)
  if (!r.ok) return r
  agents.setConf({ ...agents.conf(), agent })
  set({ ai: true })
  return r
}

// Turns an uploaded file into text. PDFs go through tools/pdf_text.py; markdown and text files are read as they are.
function textOf(name, buf, kinds) {
  const safe = path.basename(String(name || '')).replace(/[^\w. -]/g, '_'), ext = path.extname(safe).toLowerCase()
  if (!kinds.includes(ext)) return null
  const file = store.inside(store.uploadsDir(), safe)
  if (!file) return null
  fs.writeFileSync(file, buf)
  if (ext !== '.pdf') return buf.toString('utf8')
  const r = spawnSync('python3', [path.join(ROOT, 'tools/pdf_text.py'), file], { encoding: 'utf8', timeout: 60e3 })
  if (r.status !== 0 && /pypdf/.test(r.stderr || '')) throw new Refused('Reading a PDF needs python3 with pypdf (pip install -r requirements.txt). Or paste your resume as text.')
  return r.status === 0 ? r.stdout : ''
}

// Step 2: a prior resume, as a PDF, a markdown or text file, or pasted text.
function saveResume({ name, buf, text }) {
  if (name !== undefined) {
    text = textOf(name, buf, ['.pdf', '.md', '.txt'])
    if (text === null) throw new Refused('Give a PDF, a markdown or text file, or paste the text.')
  }
  text = String(text || '').trim()
  // a scan has no text in it, and a real resume is never this short
  if (text.length < 200) throw new Refused(name !== undefined ? UNREADABLE : 'That is too short to be a resume. Paste the whole text.')
  store.docs.set('original', text.slice(0, 200000))
  set({ resume: true })
  remember('Resume added')
}

// The account the GitHub CLI is signed in as, or '' (not installed, not signed in).
const ghLogin = () => { const r = spawnSync('gh', ['api', 'user', '--jq', '.login'], { encoding: 'utf8', timeout: 15e3 }); return r.status === 0 ? r.stdout.trim() : '' }

// Step 3 (optional): the GitHub account to read repos, languages and commit counts from.
function github({ useGh, login, skip }, { enqueue = runner.enqueue, gh = ghLogin } = {}) {
  if (skip) return set({ github: 'skipped' })
  if (useGh) { login = gh(); if (!login) throw new Refused('The GitHub CLI is not signed in. Run gh auth login in Terminal, or type your username.') }
  login = String(login || '').trim().replace(/^@/, '').replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '').replace(/\/$/, '')
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(login)) throw new Refused('That does not look like a GitHub username.')
  const p = store.profile.read()
  p.fields = [...p.fields.filter((f) => !/github/i.test(f.label || '')), { label: 'GitHub', value: `github.com/${login}` }]
  store.profile.write(p)
  set({ github: 'connected' })
  enqueue('github', '', 'script')
}

// Step 4 (optional): the LinkedIn profile saved as a PDF (on your profile: Resources > Save to PDF).
function linkedin({ name, buf, skip }) {
  if (skip) return set({ linkedin: 'skipped' })
  const text = /\.pdf$/i.test(String(name || '')) ? textOf(name, buf, ['.pdf']) : null
  if (text === null) throw new Refused('Give the PDF from your LinkedIn profile: Resources, then Save to PDF.')
  if (text.trim().length < 100) throw new Refused('We could not read text from that PDF. Skip this step, or try saving it from LinkedIn again.')
  store.docs.set('linkedin', text.trim().slice(0, 100000))
  set({ linkedin: 'added' })
  remember('LinkedIn profile added')
}

// Step 5: one agent run reads the resume, LinkedIn text and GitHub snapshot and writes the profile and master resume.
function build({ enqueue = runner.enqueue } = {}) {
  const o = get()
  if (!o.ai || !o.resume) throw new Refused('Connect an AI agent and add your resume first.', 409)
  set({ buildFailed: false })
  return enqueue('onboard', '', agents.conf().agent)
}
// The build counts only when the run ended well and a profile is really there.
runner.onFinish(({ action, code }) => {
  if (action !== 'onboard') return
  const p = store.profile.read(), ok = !code && (p.experience.length > 0 || p.summary.length > 0)
  set(ok ? { built: true, buildFailed: false } : { buildFailed: true })
})

// Step 6: the person has read the profile and master resume the AI built.
const check = () => { if (!get().built) throw new Refused('Build your profile first.', 409); return set({ checked: true }) }

// Step 7: what they are looking for, as they corrected it. Saved as search rules (for the fetch) and as preferences (for the AI search).
function confirm({ titles, location, places, work, employment, utcOffset }) {
  if (!get().built) throw new Refused('Build your profile first.', 409)
  const list = (v) => [...new Map((Array.isArray(v) ? v : []).map((x) => String(x).trim().slice(0, 80)).filter(Boolean).map((x) => [x.toLowerCase(), x]).reverse()).values()].reverse().slice(0, 40) // first spelling wins
  const t = list(titles), ok = list(places), jobs = list(employment)
  if (!t.length) throw new Refused('Add at least one job title to look for.')
  const tz = String(utcOffset ?? '').trim(), where = String(location || '').trim().slice(0, 120)
  const p = store.profile.read()
  p.search[0] = { ...p.search[0], titleInclude: t, locationsOk: ok, workType: ['remote', 'onsite', 'either'].includes(work) ? work : 'remote', utcOffset: /^[+-]?\d{1,2}(\.\d+)?$/.test(tz) ? tz.replace(/^\+/, '') : '' }
  store.profile.write(p)
  const kind = { remote: 'Remote only', onsite: 'On-site or hybrid', either: 'Remote, hybrid or on-site' }[work] || 'Remote only'
  store.docs.set('preferences', `# Job search preferences

Edit this any time on Profile > Documents. The AI search reads it on every run.

- Target titles: ${t.join(', ')}
- Work type: ${kind}
- Location: ${where || 'not stated'}. Can work from: ${ok.join(', ') || 'not stated'}
- Employment type: ${jobs.join(', ') || 'full-time'}
- Minimum salary: not set
- Never show: unpaid roles, agencies that hide the client
- Minimum fit to recommend: 6/10
`)
  return set({ confirmed: true })
}

// Step 8: done. The first fetch starts straight away.
function finish({ enqueue = runner.enqueue } = {}) {
  if (!get().confirmed) throw new Refused('Confirm what you are looking for first.', 409)
  set({ done: true })
  remember('Setup finished')
  enqueue('fetch', '', 'script')
}

module.exports = { Refused, status, closed, connectAi, saveResume, github, ghLogin, linkedin, build, check, confirm, finish }
