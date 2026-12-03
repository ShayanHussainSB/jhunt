// The AI agents: command-line programs already installed and signed in on this computer. Nothing here holds an
// API key. To connect another agent, add its CLI to AGENTS:
//   runArgs(prompt, model)      a long run that may read, search and write (tailoring, scoring, searching)
//   oneShotArgs(prompt, model)  one answer with no tools (form answers, the LinkedIn kit, the sign-in test)
//   formatLine(line)            tidy one line of a run's output for the page (optional)
//   readStream(line, run)       pick the model and usage out of a run's output (optional)
//   readOneShot(stdout)         { text, model?, usage? } from a one-shot call's output
const fs = require('node:fs')
const path = require('node:path')
const { spawn, spawnSync } = require('node:child_process')
const store = require('../../store')
const apis = require('./apis.js')
const { ROOT } = require('../lib.js')

// The data folder's real path (links resolved), which is what a permission rule is matched against.
const dataPath = () => { fs.mkdirSync(store.dataDir(), { recursive: true }); return fs.realpathSync(store.dataDir()) }

// Totals from a Claude Code result message; modelUsage lists every model the run used.
function claudeUsage(m) {
  const mu = m.modelUsage || {}, models = Object.keys(mu)
  const sum = (k, k2) => models.length ? models.reduce((s, x) => s + (Number(mu[x][k]) || 0), 0) : Number(m.usage?.[k2]) || 0
  return { models, input: sum('inputTokens', 'input_tokens'), output: sum('outputTokens', 'output_tokens'), cacheRead: sum('cacheReadInputTokens', 'cache_read_input_tokens'),
    cacheWrite: sum('cacheCreationInputTokens', 'cache_creation_input_tokens'), cost: typeof m.total_cost_usd === 'number' ? m.total_cost_usd : null, turns: m.num_turns ?? null }
}
function claudeLine(line) {
  let m
  try { m = JSON.parse(line) } catch { return line }
  if (m.type === 'assistant') {
    return (m.message?.content || []).map((b) => {
      if (b.type === 'text') return b.text
      if (b.type !== 'tool_use') return ''
      const i = b.input || {}
      return `> ${b.name} ${i.query || i.url || i.file_path || i.command || ''}`
    }).filter(Boolean).join('\n')
  }
  if (m.type === 'result') return m.is_error ? `Failed: ${m.result}` : `Finished in ${Math.round(m.duration_ms / 1000)}s`
  return ''
}

// Gemini CLI and Antigravity both answer a one-shot with { response, error? }.
function readResponse(out) {
  let m = null
  try { m = JSON.parse(out.trim()) } catch {}
  return m && typeof m === 'object' ? { text: m.error ? '' : String(m.response || '') } : { text: out.trim() }
}

const AGENTS = {
  claude: {
    name: 'Claude Code', cmd: 'claude',
    // Only these tools are allowed: a run can read this folder and the data folder, search the web, write inside the data folder, and run the two project
    // tools. It cannot write anywhere else, so a run misled by a posting cannot rewrite the code it is allowed to run.
    runArgs(p, model) {
      // The data folder may be a link to somewhere else. The agent writes by the path it is given, and the rule is
      // matched against that path, so both it and the real path are allowed.
      const data = dataPath(), paths = [...new Set([store.dataDir(), data])], writes = paths.flatMap((d) => [`Write(/${d}/**)`, `Edit(/${d}/**)`]).join(',')
      return [...(model ? ['--model', model] : []), '-p', p, '--output-format', 'stream-json', '--verbose',
        ...(data.startsWith(ROOT + path.sep) ? [] : ['--add-dir', data]), // a data folder kept elsewhere must be named to be reachable
        // No bare Read, Glob or Grep: without them a run still reads inside this folder and the data folder, and nothing
        // else on the computer (tried with the real agent: a read outside was refused). The database is read through jh only,
        // so the file itself, where saved API keys sit, is refused by name.
        '--allowedTools', `${writes},WebSearch,WebFetch,Bash(node tools/jh.js:*),Bash(python3 tools/resume_pdf.py:*)`,
        '--disallowedTools', paths.map((d) => `Read(/${d}/jobhunt.db*)`).join(',')]
    },
    oneShotArgs: (p, model) => ['-p', p, '--output-format', 'json', '--tools', '', ...(model ? ['--model', model] : [])],
    formatLine: claudeLine,
    readStream(line, run) {
      if (!line.startsWith('{')) return
      try { const m = JSON.parse(line); if (m.type === 'system' && m.subtype === 'init') run.model = m.model; if (m.type === 'result') run.usage = claudeUsage(m) } catch {}
    },
    readOneShot(out) {
      let m = null
      try { m = JSON.parse(out.trim()) } catch {}
      return m ? { text: m.is_error ? '' : String(m.result || ''), model: Object.keys(m.modelUsage || {})[0] || '', usage: claudeUsage(m) } : { text: out.trim() }
    },
  },
  codex: {
    name: 'Codex', cmd: 'codex',
    // Codex takes no list of allowed tools: a run is held by its own sandbox, which lets it write inside this folder only.
    // --skip-git-repo-check lets it run in a copy of this folder that is not a git checkout (a downloaded ZIP).
    runArgs: (p, model) => ['exec', ...(model ? ['-m', model] : []), '--sandbox', 'workspace-write', '--skip-git-repo-check', '-c', 'web_search="live"', p],
    oneShotArgs: (p, model) => ['exec', ...(model ? ['-m', model] : []), '--sandbox', 'read-only', '--skip-git-repo-check', p],
    readOneShot: (out) => ({ text: out.trim() }), // codex exec prints only its last message on stdout; progress goes to stderr
  },
  gemini: {
    name: 'Gemini CLI', cmd: 'gemini',
    // Gemini takes no list of allowed tools on the command line either. A run approves its own actions (yolo), so it is
    // always started inside Gemini's sandbox. A one-shot gets no approval mode: without one it cannot write or run anything.
    runArgs(p, model) {
      const data = dataPath()
      return [...(model ? ['-m', model] : []), '--approval-mode', 'yolo', '--sandbox',
        ...(data.startsWith(ROOT + path.sep) ? [] : ['--include-directories', data]), '-p', p]
    },
    oneShotArgs: (p, model) => [...(model ? ['-m', model] : []), '--output-format', 'json', '-p', p],
    readOneShot: readResponse,
  },
  antigravity: {
    name: 'Antigravity', cmd: 'agy',
    // Antigravity takes no list of allowed tools on the command line either. Auto mode lets a run edit files inside this
    // folder and runs its commands in Antigravity's sandbox; where there is no sandbox Antigravity refuses auto mode, so a
    // run stops instead of running unfenced. --dangerously-skip-permissions is never used. A one-shot gets default mode,
    // where every edit and command needs an approval nobody is there to give.
    runArgs(p, model) {
      const data = dataPath()
      return ['-p', p, ...(model ? ['--model', model] : []), '--mode=auto', ...(data.startsWith(ROOT + path.sep) ? [] : ['--add-dir', data])]
    },
    oneShotArgs: (p, model) => ['-p', p, ...(model ? ['--model', model] : []), '--mode=default', '--output-format', 'json'],
    readOneShot: readResponse,
  },
}

// The tasks that can be given a model of their own on the AI page, with the name the history shows. Setup's profile
// build and the connection test always use the agent's main model.
const TASKS = { score: 'AI scoring', apply: 'Resume tailoring', revise: 'Resume change', prep: 'Interview prep', find: 'AI search', answer: 'Form answers', cover: 'Cover letter', linkedin: 'LinkedIn kit', assist: 'Quick edits' }

// Which agent and model the dashboard uses, set on the AI page. An empty model means the agent's own default.
// tasks holds, per agent, the tasks that have a model of their own: { claude: { score: 'haiku' } }.
function conf() {
  const c = store.settings.get('ai') || {}, keys = Object.keys(AGENTS)
  const own = (k) => Object.entries(c.tasks?.[k] || {}).filter(([t, m]) => Object.hasOwn(TASKS, t) && m && typeof m === 'string')
  return { agent: AGENTS[c.agent] ? c.agent : 'claude', models: Object.fromEntries(keys.map((k) => [k, String(c.models?.[k] || '')])), tasks: Object.fromEntries(keys.map((k) => [k, Object.fromEntries(own(k))])) }
}
const setConf = (c) => store.settings.set('ai', c)
// The model one task runs on: its own if it has one, else the agent's main model, else '' (the agent's own default).
const modelFor = (agent, action) => { const c = conf(); return c.tasks[agent]?.[action] || c.models[agent] || '' }

const installed = () => Object.fromEntries(Object.entries(AGENTS).map(([k, a]) => [k, spawnSync('which', [a.cmd]).status === 0]))
const seen = {} // each agent CLI's version, read once it is installed (so one installed during setup shows up without a restart)
function versions(on = installed()) {
  for (const [k, a] of Object.entries(AGENTS)) {
    if (seen[k] || !on[k]) continue
    const r = spawnSync(a.cmd, ['--version'], { timeout: 8000, encoding: 'utf8' })
    seen[k] = r.status === 0 ? (r.stdout || '').trim().split('\n')[0].slice(0, 80) : 'unknown'
  }
  return Object.fromEntries(Object.entries(seen).filter(([k]) => on[k]))
}

const SIGNIN = /failed to authenticate|authentication required|oauth|not logged in|please run \/login|log ?in again/i
const childEnv = () => ({ ...process.env, JOBHUNT_DATA: store.dataDir() }) // an agent's jh calls must reach this same database

// One answer with every tool turned off, so the agent can only write text. Resolves to [status, body]; never rejects.
// When an API key is chosen for text-only tasks on the AI page, the answer comes from that provider instead; a call
// that names its agent (the connection test) always goes to that agent.
function oneShot(prompt, { ms = 120e3, action = 'answer', agent } = {}) {
  const via = agent ? '' : apis.via()
  if (via) return apis.ask(via, prompt, { ms, action })
  agent ||= conf().agent
  const a = AGENTS[agent], picked = modelFor(agent, action), t0 = Date.now()
  return new Promise((resolve) => {
    let out = '', err = '', done = false
    const end = (code, body, r = {}) => {
      if (done) return
      done = true; clearTimeout(timer)
      store.usage.add({ at: Date.now(), action, job: '', agent, picked, model: r.model || '', ms: Date.now() - t0, ok: code === 200, signin: code !== 200 && SIGNIN.test(out + err), ...r.usage })
      resolve([code, body])
    }
    const p = spawn(a.cmd, a.oneShotArgs(prompt, picked), { cwd: ROOT, env: childEnv(), stdio: ['ignore', 'pipe', 'pipe'] })
    const timer = setTimeout(() => p.kill(), ms)
    p.stdout.on('data', (d) => { out += d })
    p.stderr.on('data', (d) => { err += d })
    p.on('error', () => end(500, { error: `${a.name} is not installed, so there is no AI to write with.` }))
    p.on('close', (code) => {
      const r = a.readOneShot(out)
      if (code || !r.text.trim()) return end(502, { error: /authenticat|log ?in|oauth|expired/i.test(out + err) ? `Your ${a.name} sign-in has expired. Run ${a.cmd} in Terminal, sign in, then try again.` : 'The AI did not answer. Try again.' }, r)
      end(200, { text: r.text.trim() }, r)
    })
  })
}

// A one-word reply proves the agent is installed and signed in, and shows which model answers.
async function test(agent = conf().agent) {
  if (!AGENTS[agent]) return { ok: false, error: 'Unknown agent.' }
  const [code, body] = await oneShot('Reply with the single word OK.', { ms: 90e3, action: 'test', agent })
  if (code !== 200) return { ok: false, error: body.error }
  const e = store.usage.recent(1)[0] || {}
  return { ok: true, ms: e.ms, ...((e.model || e.picked) && { model: e.model || e.picked }) }
}

module.exports = { AGENTS, TASKS, SIGNIN, conf, setConf, modelFor, installed, versions, oneShot, test, childEnv }
