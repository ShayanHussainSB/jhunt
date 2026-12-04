// Runs: one agent or script at a time. The rest wait in a queue kept in the database, so a restart does not lose them.
const fs = require('node:fs')
const path = require('node:path')
const { spawn } = require('node:child_process')
const store = require('../../store')
const agents = require('./agents.js')
const { ROOT, jobName, remember, hasResume } = require('../lib.js')

// What an agent is asked to do. The steps themselves live in the command files it is told to read.
const PROMPTS = {
  find: (arg) => `Read agent/commands/find-jobs.md and follow it exactly. Focus for this run: ${arg || 'none'}`,
  apply: (arg) => `Read agent/commands/apply.md and follow it exactly. The job: ${arg}`,
  score: (arg) => `Read agent/commands/score-job.md and follow it exactly for each of these job ids, one after another: ${arg}`,
  prep: (arg) => `Read agent/commands/interview-prep.md and follow it exactly. The job id: ${arg}`,
  onboard: () => 'Read agent/commands/onboard.md and follow it exactly.',
  revise: (arg) => { const [id, ...ask] = arg.split(' :: '); return `Read agent/commands/revise-resume.md and follow it exactly. Folder: ${path.relative(ROOT, store.appDir(id))}. Job id: ${id === 'master' ? 'none (this is the master resume)' : id}. Requested change: ${ask.join(' :: ')}` },
}
// Runs that need no agent: plain scripts in tools/.
const SCRIPTS = { fetch: 'tools/fetch_jobs.js', github: 'tools/github_sync.js', rules: 'tools/score_jobs.js' }
const NAMES = { find: 'AI search', fetch: 'Fetch', apply: 'Resume tailoring', score: 'AI scoring', revise: 'Resume change', prep: 'Interview prep', github: 'GitHub refresh', rules: 'Script check', onboard: 'Profile build' }

const MAX_RUN_MS = 60 * 60e3 // a run still going after an hour is hung, and would hold up everything waiting behind it
let run = { running: false, log: [] }
let child = null
let queue = store.queue.all()
let finished = [] // recently finished runs, newest first, so the page can say what just completed
const listeners = [] // told when a run ends: { action, arg, code }
const onFinish = (fn) => listeners.push(fn)
const saveQueue = () => store.queue.replace(queue)
const newId = () => `q${Date.now()}${Math.random().toString(36).slice(2, 6)}`

function log(text) {
  if (!text) return
  run.log.push(...String(text).split('\n'))
  if (run.log.length > 500) run.log.splice(0, run.log.length - 500)
}
// A waiting run that can no longer start (its resume was deleted, its agent is gone) is noted and passed over:
// it must never take the server down with it.
// While Jhunt updates itself, nothing new starts: what is asked for waits in the queue, which outlives the restart.
let held = false
const hold = (on) => { held = on; if (!on) nextRun() }
function nextRun() {
  if (held || run.running || !queue.length) return
  const r = queue.shift()
  saveQueue()
  try { start(r.action, r.arg, r.agent) } catch (e) {
    run = { running: false, log: [] }
    remember(`${NAMES[r.action] || 'A run'} could not start: ${e.message}`)
    setImmediate(nextRun)
  }
}

function start(action, arg, agentName) {
  const script = SCRIPTS[action]
  if (script) agentName = 'script'
  const agent = script ? null : agents.AGENTS[agentName]
  const before = new Set(store.jobs.list().map((j) => j.id))
  const jobId = action === 'revise' ? arg.split(' :: ')[0] : arg
  if (!script && !agent) throw new Error('its AI agent is not one this dashboard knows')
  if (action === 'revise' && !hasResume(jobId)) throw new Error('its resume is no longer there')
  if (action === 'revise') fs.copyFileSync(path.join(store.appDir(jobId), 'resume.md'), path.join(store.appDir(jobId), 'resume.prev.md')) // so the change can be shown and undone
  const picked = script ? '' : agents.modelFor(agentName, action)
  run = { running: true, action, arg: jobId, rawArg: arg, agent: agentName, picked, startedAt: Date.now(), log: [] }
  if (!script) remember(`${NAMES[action]} started with ${agent.name}${picked ? ` (${picked})` : ''}${action === 'find' && arg ? `, focus: ${arg}` : ''}`)
  const cmd = script ? 'node' : agent.cmd
  const args = script ? [script, ...(action === 'rules' && arg ? arg.split(' ') : [])] : agent.runArgs(PROMPTS[action](arg), picked)
  const me = child = spawn(cmd, args, { cwd: ROOT, env: agents.childEnv(), stdio: ['ignore', 'pipe', 'pipe'] })
  const format = (l) => (agent?.formatLine ? agent.formatLine(l) : l)
  let buf = ''
  // ponytail: one fixed limit for every kind of run; make it a setting if a real run ever needs longer
  const cap = setTimeout(() => { log('Stopped: this run went on for over an hour.'); stop() }, MAX_RUN_MS)
  const finish = (code) => {
    if (!run.running || child !== me) return
    clearTimeout(cap)
    run.running = false
    run.ms = Date.now() - run.startedAt
    if (!script) store.usage.add({ at: Date.now(), action, job: /^[a-z0-9-]+$/.test(jobId) ? jobId : '', agent: agentName, picked, model: run.model || '', ms: run.ms, ok: !code, signin: !!code && run.log.some((l) => agents.SIGNIN.test(l)), ...run.usage })
    finished = [{ action, arg: jobId, code, at: Date.now(), ms: run.ms }, ...finished].slice(0, 20) // ms feeds the queue's time estimates
    setImmediate(nextRun) // after this run's bookkeeping, start the next one in the queue
    run.code = code
    for (const fn of listeners) fn({ action, arg: jobId, code })
    if (action === 'fetch') store.settings.set('lastFetch', { at: new Date().toISOString(), failed: !!code })
    if (code) return remember(`${NAMES[action]} stopped early`)
    const jobs = store.jobs.list()
    if (action === 'find' || action === 'fetch') {
      const added = jobs.filter((j) => !before.has(j.id))
      remember(`${NAMES[action]} finished: ${added.length} new job${added.length === 1 ? '' : 's'}`)
      // New keyword guesses get the free script check straight away: it reads each posting and replaces the guess.
      const guesses = added.filter((j) => j.scoredBy === 'keywords').map((j) => j.id)
      if (action === 'fetch' && guesses.length) { queue.unshift({ id: newId(), action: 'rules', arg: guesses.join(' '), agent: 'script' }); saveQueue() }
      return
    }
    if (action === 'rules') return remember(run.log.findLast((l) => /^Scored \d+|^Would score/.test(l)) || 'Script check finished')
    if (action === 'score' && arg.includes(' ')) return remember(`AI scored ${arg.split(' ').length} jobs`)
    if (action === 'github') return remember('GitHub and npm numbers refreshed')
    const job = jobs.find((j) => j.id === jobId || j.url === arg)
    if (action === 'apply' && job) dropUntouchedCopy(job.id)
    const verb = { score: 'AI scored', revise: 'Resume changed for', prep: 'Interview prep written for' }[action] || (hasResume(job?.id) ? 'Resume tailored for' : 'No resume made for')
    const why = action === 'apply' && job && !hasResume(job.id) ? String(job.notFit || job.verdict || '').slice(0, 160) : '' // the reason, where the run gave one
    remember(job ? `${verb} ${jobName(job)}${why ? `: ${why}` : ''}` : `${NAMES[action]} finished`, job?.id)
  }
  child.stdout.on('data', (d) => {
    const lines = (buf + d).split('\n')
    buf = lines.pop()
    for (const l of lines) { agent?.readStream?.(l, run); log(format(l)) }
  })
  child.stderr.on('data', (d) => log(String(d).trimEnd()))
  child.on('error', (e) => { log(`Could not start ${cmd}: ${e.message}`); finish(1) })
  child.on('close', (code) => {
    agent?.readStream?.(buf, run)
    log(format(buf))
    if (code) log(`${cmd} stopped with exit code ${code}`)
    finish(code ?? 1)
  })
}

// A tailoring run that decides the job is not for you stops before it writes anything. If it had already taken its
// copy of the master resume, that untouched copy must not stay: the dashboard would show it as a tailored resume,
// with no PDF and no cover letter. Only an exact copy with nothing else beside it is removed.
function dropUntouchedCopy(id) {
  const dir = store.appDir(id), read = (f) => { try { return fs.readFileSync(f, 'utf8') } catch { return null } }
  let files = []
  try { files = fs.readdirSync(dir).filter((f) => !f.startsWith('.')) } catch { return }
  if (files.some((f) => !['resume.md', 'template.txt'].includes(f)) || !files.includes('resume.md')) return
  const mine = read(path.join(dir, 'resume.md')), master = read(path.join(store.masterDir(), 'resume.md'))
  if (mine !== null && mine === master) fs.rmSync(dir, { recursive: true, force: true })
}

// Starts the run now, or puts it in line once when something is already running or waiting.
function enqueue(action, arg, agent) {
  if (run.running || queue.length) {
    const same = (r) => r.action === action && (r.rawArg ?? r.arg) === arg
    if (run.running && same(run)) return { queued: true, position: 0, duplicate: true }
    const at = queue.findIndex(same)
    if (at >= 0) return { queued: true, position: at + 1, duplicate: true }
    queue.push({ id: newId(), action, arg, agent })
    saveQueue()
    if (!run.running) nextRun()
    return { queued: true, position: queue.length }
  }
  start(action, arg, agent)
  return { ok: true }
}
// Asks the run to stop, and ends it for certain a few seconds later if it has not listened.
function stop() {
  if (!child || !run.running) return
  const me = child
  me.kill()
  setTimeout(() => { if (child === me && run.running) me.kill('SIGKILL') }, 5000).unref()
}
function unqueue(id) { queue = id === 'all' ? [] : queue.filter((r) => r.id !== id); saveQueue() }
function requeue(id, to) { // move a waiting run to another place in line
  const i = queue.findIndex((r) => r.id === id)
  if (i < 0) return false
  queue.splice(Math.max(0, Math.min(queue.length - 1, Math.trunc(Number(to)) || 0)), 0, ...queue.splice(i, 1))
  saveQueue()
  return true
}

// Automatic fetch: while the server runs, fetch new jobs once the last one is older than the profile's
// autoFetchHours (0 turns it off). A failed attempt is retried after an hour, not every check.
const autoHours = () => Number(store.profile.read().search[0]?.autoFetchHours ?? 24)
// Kept in the settings, so clearing the history does not make the next check fetch again. The history is read only
// for a data folder from before the setting existed.
const lastFetch = () => {
  const s = store.settings.get('lastFetch')
  if (s?.at) return s
  const e = store.history.findLast(/^Fetch (finished|stopped early)/)
  return e ? { at: e.at, failed: e.text.includes('stopped early') } : null
}
function nextFetchAt() {
  const hours = autoHours(), last = lastFetch()
  if (!(hours > 0)) return null
  return last ? new Date(last.at).getTime() + (last.failed ? 1 : hours) * 36e5 : Date.now()
}
function autoFetch() {
  const next = nextFetchAt()
  if (next === null || held || run.running || queue.length || Date.now() < next) return
  if (!store.settings.get('onboarding')?.done) return // nothing to match jobs against until the profile exists
  remember('Automatic daily fetch started')
  start('fetch', '', 'script')
  run.auto = true
}
// Called once when the server starts: pick up where the last one left off, then keep the automatic fetch going.
function resume({ auto = true } = {}) {
  // A run must not outlive the server: stopping the server (Ctrl+C) stops the agent or script it started.
  process.on('exit', stop)
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(0))
  queue = store.queue.all()
  setTimeout(nextRun, 1000)
  if (!auto) return
  setTimeout(autoFetch, 5000)
  setInterval(autoFetch, 15 * 60e3).unref()
}

function state() {
  return {
    run, finished,
    queue: queue.map((r) => ({ id: r.id, action: r.action, arg: r.action === 'revise' ? r.arg.split(' :: ')[0] : r.arg })),
    autoFetch: { hours: autoHours(), last: lastFetch()?.at || null, next: nextFetchAt() },
  }
}

module.exports = { PROMPTS, SCRIPTS, NAMES, onFinish, enqueue, stop, unqueue, requeue, resume, state, hold }
