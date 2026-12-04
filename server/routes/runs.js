// Starting, stopping and reordering runs. Everything that reaches an agent's prompt is checked here first.
const express = require('express')
const store = require('../../store')
const agents = require('../services/agents.js')
const apis = require('../services/apis.js')
const runner = require('../services/runner.js')
const { json, hasResume } = require('../lib.js')
const { isExtension } = require('../services/extension.js')

const router = express.Router()
const IDS = (max) => new RegExp(`^[a-z0-9-]+( [a-z0-9-]+){0,${max - 1}}$`)

router.post('/api/run', json, (req, res) => {
  const b = req.body, arg = String(b.arg || '').slice(0, 2000), agent = b.agent || agents.conf().agent
  const bad = (error) => res.status(400).json({ error })
  // the browser extension may start one thing: a tailored resume for one job in your list
  if (isExtension(req) && !(b.action === 'apply' && IDS(1).test(arg) && store.jobs.get(arg))) return res.status(403).json({ error: 'forbidden' })
  // 'onboard' rebuilds the whole profile, so only the setup steps may start it
  if (b.action === 'onboard' || (!runner.SCRIPTS[b.action] && (!Object.hasOwn(runner.PROMPTS, b.action) || !Object.hasOwn(agents.AGENTS, agent)))) return bad('Unknown action or agent.')
  if (b.action === 'revise' && !(arg.includes(' :: ') && hasResume(arg.split(' :: ')[0]))) return bad('Write what you want changed first.')
  if (['apply', 'score', 'prep'].includes(b.action) && !arg) return bad('Pick a job or paste a link first.')
  // scoring and interview prep take plain job ids only, never free text for the agent's prompt
  if (['score', 'prep'].includes(b.action) && !IDS(10).test(arg)) return bad('Unknown job.')
  if (b.action === 'rules' && arg && !IDS(50).test(arg)) return bad('Unknown job.')
  res.json(runner.enqueue(b.action, arg, agent))
})

router.post('/api/stop', json, (req, res) => { runner.stop(); res.json({ ok: true }) })
router.post('/api/unqueue', json, (req, res) => { runner.unqueue(req.body.id); res.json({ ok: true }) })
router.post('/api/requeue', json, (req, res) => { // drag a waiting run to another place in line
  if (!runner.requeue(req.body.id, req.body.to)) return res.status(404).json({ error: 'That run is no longer waiting.' })
  res.json({ ok: true })
})

// Pick the agent, the model one agent uses, or the model it uses for some tasks only (tasks: ['score'], '' to undo).
router.post('/api/ai', json, (req, res) => {
  const b = req.body, c = agents.conf(), who = b.for || b.agent || c.agent
  if (b.text !== undefined) { // who answers text-only tasks: a provider with a saved API key, or '' for the agent
    if (!apis.use(String(b.text))) return res.status(400).json({ error: 'Save a key for it first.' })
    store.history.add(b.text ? `Text-only tasks now go to ${apis.APIS[b.text].name}` : 'Text-only tasks are back with the agent')
    return res.json({ ok: true })
  }
  if (!Object.hasOwn(agents.AGENTS, who)) return res.status(400).json({ error: 'Unknown agent.' })
  const tasks = b.tasks, name = agents.AGENTS[who].name
  if (tasks !== undefined && !(Array.isArray(tasks) && tasks.length && b.model !== undefined && tasks.every((t) => Object.hasOwn(agents.TASKS, t)))) return res.status(400).json({ error: 'Unknown task.' })
  if (b.agent !== undefined) c.agent = who
  let m = ''
  if (b.model !== undefined) {
    m = String(b.model).trim()
    if (!/^([A-Za-z0-9][A-Za-z0-9._:\[\]-]{0,79})?$/.test(m)) // never a leading dash: a CLI would read that as one of its own options
      return res.status(400).json({ error: 'A model name is letters, numbers, dots and dashes only.' })
    if (tasks) for (const t of tasks) { if (m) c.tasks[who][t] = m; else delete c.tasks[who][t] }
    else c.models[who] = m
  }
  agents.setConf(c)
  const what = tasks?.map((t) => agents.TASKS[t]).join(', ')
  store.history.add(tasks ? (m ? `${name} now uses ${m} for ${what}` : `${name} is back on its main model for ${what}`)
    : b.model !== undefined ? `AI model for ${name} set to ${c.models[who] || 'its default'}` : `AI agent set to ${name}`)
  res.json({ ok: true })
})

// Save, replace or remove an API key for text-only answers, or change its model. Whatever would be kept is tried once
// first. The key is never sent back to the page and never written to the history.
router.post('/api/ai-key', json, async (req, res) => {
  const b = req.body
  if (!Object.hasOwn(apis.APIS, b.provider) || (b.key !== undefined && typeof b.key !== 'string') || (b.model !== undefined && typeof b.model !== 'string')) return res.status(400).json({ error: 'Unknown provider.' })
  const r = await apis.save(b.provider, { key: b.key, model: b.model })
  if (r.ok) store.history.add(r.text)
  res.status(r.ok ? 200 : r.status).json(r)
})

// A one-word reply proves the sign-in works and shows which model answers.
router.post('/api/ai-test', json, async (req, res) => {
  const agent = req.body.agent || agents.conf().agent
  if (!Object.hasOwn(agents.AGENTS, agent)) return res.status(400).json({ error: 'Unknown agent.' })
  const r = await agents.test(agent)
  res.status(r.ok ? 200 : 502).json(r)
})

module.exports = { router }
