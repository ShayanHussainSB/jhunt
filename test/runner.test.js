// node --test test/runner.test.js   (the run queue and the agent calls, with made-up agents so no real AI runs)
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

process.env.JOBHUNT_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'jh-runner-'))
const store = require('../store')
const agents = require('../server/services/agents.js')
const runner = require('../server/services/runner.js')
test.after(() => { store.close(); fs.rmSync(process.env.JOBHUNT_DATA, { recursive: true, force: true }) })

const node = (code) => ['-e', code]
Object.assign(agents.AGENTS, {
  fake: { name: 'Fake', cmd: 'node', runArgs: () => node("setTimeout(() => console.log('working'), 120)"), oneShotArgs: () => node("console.log('OK')"), readOneShot: (out) => ({ text: out.trim() }) },
  broken: { name: 'Broken', cmd: 'node', runArgs: () => node("console.error('boom'); process.exit(3)"), oneShotArgs: () => node("console.log('Please run /login'); process.exit(1)"), readOneShot: (out) => ({ text: out.trim() }) },
  missing: { name: 'Missing', cmd: 'no-such-agent-cli', runArgs: () => [], oneShotArgs: () => [], readOneShot: (out) => ({ text: out.trim() }) },
})
const idle = async () => { for (let i = 0; i < 200; i++) { const s = runner.state(); if (!s.run.running && !s.queue.length) return; await new Promise((r) => setTimeout(r, 25)) } throw new Error('the runs did not finish') }

test('Claude Code is allowed to write inside the data folder only, and to run only the two project tools', () => {
  const args = agents.AGENTS.claude.runArgs('do the thing', ''), tools = args[args.indexOf('--allowedTools') + 1].split(',')
  const data = fs.realpathSync(store.dataDir())
  assert.ok(tools.includes(`Write(/${data}/**)`) && tools.includes(`Edit(/${data}/**)`), tools.join(' '))
  // The folder may be reached through a link (data -> somewhere else): the agent writes by the path it was given, so
  // both that path and the real one are allowed. Tried with the real agent: with only the real path, every write was refused.
  const given = store.dataDir() // on a Mac the temp folder is itself behind a link, so this differs from the real path here
  assert.ok(tools.includes(`Write(/${given}/**)`) && tools.includes(`Edit(/${given}/**)`), tools.join(' '))
  assert.ok(!tools.includes('Write') && !tools.includes('Edit')) // never the unrestricted form: it could rewrite the tools it is allowed to run
  // nor an unrestricted read: with it a misled run could read any file on the computer and send it away with a web request
  assert.ok(!tools.some((x) => ['Read', 'Glob', 'Grep'].includes(x)), tools.join(' '))
  assert.ok(args[args.indexOf('--disallowedTools') + 1].split(',').includes(`Read(/${data}/jobhunt.db*)`)) // saved API keys are in that file
  assert.deepEqual(tools.filter((t) => t.startsWith('Bash')), ['Bash(node tools/jh.js:*)', 'Bash(python3 tools/resume_pdf.py:*)'])
  assert.equal(args[args.indexOf('--add-dir') + 1], data) // this test's data folder is outside the project, so it is named as a place the agent may work in
})

test('Gemini CLI is started in its sandbox for runs, read-only for one-shots, and its answer is read from the response field', () => {
  const g = agents.AGENTS.gemini, data = fs.realpathSync(store.dataDir())
  const run = g.runArgs('do the thing', 'flash')
  assert.deepEqual([run.slice(0, 2), run.slice(-2)], [['-m', 'flash'], ['-p', 'do the thing']])
  assert.ok(run.includes('--sandbox') && run[run.indexOf('--approval-mode') + 1] === 'yolo') // it approves its own actions, so it must be held by the sandbox
  assert.equal(run[run.indexOf('--include-directories') + 1], data) // this test's data folder is outside the project
  const one = g.oneShotArgs('Reply with the single word OK.', '')
  assert.ok(!one.includes('-m') && !one.includes('yolo') && one[one.indexOf('--output-format') + 1] === 'json')
  assert.deepEqual(g.readOneShot('{"response":"OK","stats":{"models":{}}}'), { text: 'OK' })
  assert.deepEqual(g.readOneShot('{"error":{"message":"Please sign in"}}'), { text: '' })
  assert.deepEqual(g.readOneShot('A plain answer'), { text: 'A plain answer' })
  assert.deepEqual(Object.keys(agents.conf().models).filter((k) => ['claude', 'codex', 'gemini'].includes(k)), ['claude', 'codex', 'gemini'])
  assert.equal(g.name, 'Gemini CLI')
})

test('Antigravity runs in auto mode (edits stay in the workspace, commands in its sandbox) and never skips permissions', () => {
  const a = agents.AGENTS.antigravity, data = fs.realpathSync(store.dataDir())
  assert.deepEqual([a.name, a.cmd], ['Antigravity', 'agy'])
  const run = a.runArgs('do the thing', 'gemini-4-neon-xhigh')
  assert.deepEqual(run.slice(0, 2), ['-p', 'do the thing'])
  assert.ok(run.includes('--mode=auto') && run[run.indexOf('--model') + 1] === 'gemini-4-neon-xhigh')
  assert.ok(!run.includes('--dangerously-skip-permissions')) // auto mode is refused when there is no sandbox; this flag would run unfenced
  assert.equal(run[run.indexOf('--add-dir') + 1], data) // this test's data folder is outside the project
  const one = a.oneShotArgs('Reply with the single word OK.', '')
  assert.ok(one.includes('--mode=default') && !one.includes('--model') && one[one.indexOf('--output-format') + 1] === 'json')
  assert.deepEqual(a.readOneShot('{"response":"OK","status":"success","usage":{}}'), { text: 'OK' })
  assert.deepEqual(a.readOneShot('{"status":"error","error":"authentication required"}'), { text: '' })
  assert.ok(agents.SIGNIN.test('Error: authentication required'))
})

test('a second run waits in the queue, is saved, and starts when the first ends', async () => {
  assert.deepEqual(runner.enqueue('find', 'nursing', 'fake'), { ok: true })
  assert.deepEqual(runner.enqueue('prep', 'some-job', 'fake'), { queued: true, position: 1 })
  const s = runner.state()
  assert.deepEqual([s.run.running, s.run.action, s.queue.map((r) => r.action)], [true, 'find', ['prep']])
  assert.equal(store.queue.all().length, 1) // in the database, so a restart does not lose it
  await idle()
  assert.deepEqual(runner.state().finished.map((f) => [f.action, f.code]), [['prep', 0], ['find', 0]])
  assert.equal(store.queue.all().length, 0)
  const texts = store.history.recent().map((h) => h.text)
  assert.ok(texts.includes('AI search started with Fake, focus: nursing') && texts.includes('AI search finished: 0 new jobs') && texts.includes('Interview prep finished'), texts.join(' | '))
  const [first] = store.usage.recent()
  assert.deepEqual([first.action, first.agent, first.ok], ['find', 'fake', true])
  assert.ok(runner.state().run.log.includes('working'))
})

test('the same run asked twice is queued once', async () => {
  runner.enqueue('find', '', 'fake')
  assert.deepEqual(runner.enqueue('find', '', 'fake'), { queued: true, position: 0, duplicate: true })
  runner.enqueue('prep', 'a-job', 'fake')
  assert.deepEqual(runner.enqueue('prep', 'a-job', 'fake'), { queued: true, position: 1, duplicate: true })
  await idle()
})

test('waiting runs can be reordered and removed', async () => {
  runner.enqueue('find', '', 'fake')
  runner.enqueue('prep', 'job-a', 'fake'); runner.enqueue('prep', 'job-b', 'fake')
  const [a, b] = runner.state().queue
  assert.equal(runner.requeue(b.id, 0), true)
  assert.deepEqual(runner.state().queue.map((r) => r.arg), ['job-b', 'job-a'])
  assert.equal(runner.requeue('nope', 0), false)
  runner.unqueue(a.id)
  assert.deepEqual(runner.state().queue.map((r) => r.arg), ['job-b'])
  runner.unqueue('all')
  assert.deepEqual(runner.state().queue, [])
  await idle()
})

test('a run that fails is logged as stopped early, and the next one still starts', async () => {
  runner.enqueue('find', '', 'broken')
  runner.enqueue('prep', 'job-c', 'fake')
  await idle()
  assert.deepEqual(runner.state().finished.slice(0, 2).map((f) => [f.action, f.code]), [['prep', 0], ['find', 3]])
  assert.ok(store.history.recent().some((h) => h.text === 'AI search stopped early'))
  assert.equal(store.usage.recent().findLast((e) => e.agent === 'broken').ok, false)
})

test('an agent that is not installed fails the run with a plain message', async () => {
  runner.enqueue('find', '', 'missing')
  await idle()
  assert.equal(runner.state().finished[0].code, 1)
  assert.ok(runner.state().run.log.some((l) => /Could not start no-such-agent-cli/.test(l)))
})

test('a stopped run ends', async () => {
  agents.AGENTS.slow = { name: 'Slow', cmd: 'node', runArgs: () => node('setTimeout(() => {}, 20000)') }
  runner.enqueue('find', '', 'slow')
  runner.stop()
  await idle()
  assert.notEqual(runner.state().finished[0].code, 0)
})

test('a one-shot call uses the picked agent and reports sign-in and install problems', async () => {
  agents.setConf({ agent: 'fake', models: {} })
  assert.deepEqual(await agents.oneShot('Say OK'), [200, { text: 'OK' }])
  assert.deepEqual(await agents.test('fake').then((r) => [r.ok, typeof r.ms]), [true, 'number'])
  const [code, body] = await agents.oneShot('Say OK', { agent: 'broken' })
  assert.equal(code, 502)
  assert.match(body.error, /sign-in has expired/)
  assert.deepEqual(await agents.oneShot('Say OK', { agent: 'missing' }), [500, { error: 'Missing is not installed, so there is no AI to write with.' }])
  assert.deepEqual(await agents.test('missing'), { ok: false, error: 'Missing is not installed, so there is no AI to write with.' })
  assert.equal(store.usage.recent().findLast((e) => e.agent === 'broken' && e.action === 'answer').signin, true)
})

test('a task can have its own model; every other task uses the main one', async () => {
  agents.setConf({ agent: 'fake', models: { fake: 'main' }, tasks: { fake: { prep: 'strong', cover: 'quick', find: '', bogus: 'x' } } })
  assert.deepEqual(agents.conf().tasks.fake, { prep: 'strong', cover: 'quick' }) // empty and unknown tasks are dropped
  assert.deepEqual(['prep', 'cover', 'find', 'test'].map((t) => agents.modelFor('fake', t)), ['strong', 'quick', 'main', 'main'])
  runner.enqueue('prep', 'job-z', 'fake'); runner.enqueue('find', '', 'fake')
  await idle()
  await agents.oneShot('Say OK', { action: 'cover' })
  const used = (action) => store.usage.recent().findLast((e) => e.action === action).picked
  assert.deepEqual([used('prep'), used('find'), used('cover')], ['strong', 'main', 'quick'])
  assert.ok(store.history.recent().some((h) => h.text === 'Interview prep started with Fake (strong)'))
})

test('a waiting run that can no longer start is noted, and the next one still starts', async () => {
  runner.enqueue('find', 'first', 'fake')
  runner.enqueue('revise', 'gone-job :: make it shorter', 'fake') // its resume was deleted while it waited
  runner.enqueue('find', 'third', 'fake')
  await idle()
  const texts = store.history.recent().map((h) => h.text)
  assert.ok(texts.includes('Resume change could not start: its resume is no longer there'), texts.join(' | '))
  assert.ok(texts.some((x) => /^AI search started with Fake.*focus: third$/.test(x)), texts.join(' | '))
})

test('the last fetch is remembered apart from the history, so clearing the history does not start another', async () => {
  store.settings.set('lastFetch', { at: new Date().toISOString(), failed: false })
  store.history.clear()
  const { autoFetch } = runner.state()
  assert.ok(autoFetch.last && (autoFetch.next === null || autoFetch.next > Date.now()))
})

test('a tailoring run that stops on a job leaves no untouched copy of the master resume behind', async () => {
  fs.mkdirSync(store.masterDir(), { recursive: true })
  fs.writeFileSync(path.join(store.masterDir(), 'resume.md'), '# Ada\n## Summary\nEngineer.\n')
  const { id } = store.jobs.add({ title: 'Engineer', company: 'Farco', url: 'https://farco.example/jobs/a/1' })
  store.jobs.update(id, { fit: 1, scoredBy: 'ai', verdict: 'Hiring in UTC-5 to UTC-2 only.' })
  const dir = store.appDir(id)
  fs.mkdirSync(dir, { recursive: true }); fs.copyFileSync(path.join(store.masterDir(), 'resume.md'), path.join(dir, 'resume.md')) // what app-dir leaves
  runner.enqueue('apply', id, 'fake')
  await idle()
  assert.ok(!fs.existsSync(dir))
  assert.ok(store.history.recent().some((h) => h.text === 'No resume made for Farco, Engineer: Hiring in UTC-5 to UTC-2 only.'), store.history.recent(3).map((h) => h.text).join(' | '))
  // a copy that was worked on, or has its PDF beside it, is a resume and stays
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'resume.md'), '# Ada\n## Summary\nEngineer for Farco.\n')
  runner.enqueue('apply', id, 'fake')
  await idle()
  assert.ok(fs.existsSync(path.join(dir, 'resume.md')))
})
