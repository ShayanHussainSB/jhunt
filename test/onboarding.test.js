// node --test test/onboarding.test.js   (the setup steps a new person goes through, with made-up agents)
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

process.env.JOBHUNT_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'jh-onboard-'))
const store = require('../store')
const agents = require('../server/services/agents.js')
const runner = require('../server/services/runner.js')
const onboarding = require('../server/services/onboarding.js')
test.after(() => { store.close(); fs.rmSync(process.env.JOBHUNT_DATA, { recursive: true, force: true }) })

const STORE = JSON.stringify(path.join(__dirname, '../store'))
const node = (code) => ['-e', code]
Object.assign(agents.AGENTS, {
  // "builds" a profile the way the real agent does: through the store, from its own process
  fake: { name: 'Fake', cmd: 'node', oneShotArgs: () => node("console.log('OK')"), readOneShot: (out) => ({ text: out.trim() }),
    runArgs: () => node(`require(${STORE}).profile.write({ summary: [{ text: 'Triage nurse' }], experience: [{ company: 'St Mary Hospital' }], search: [{ titleInclude: ['nurse'] }] })`) },
  broken: { name: 'Broken', cmd: 'node', oneShotArgs: () => node("console.log('Please run /login'); process.exit(1)"), readOneShot: (out) => ({ text: out.trim() }), runArgs: () => node('process.exit(1)') },
  lazy: { name: 'Lazy', cmd: 'node', oneShotArgs: () => node("console.log('OK')"), readOneShot: (out) => ({ text: out.trim() }), runArgs: () => node('process.exit(0)') }, // finishes fine but writes nothing
})
const idle = async () => { for (let i = 0; i < 200; i++) { const s = runner.state(); if (!s.run.running && !s.queue.length) return; await new Promise((r) => setTimeout(r, 25)) } throw new Error('the run did not finish') }
const RESUME = 'Ada Example. Triage nurse with four years on the night shift at St Mary Hospital. '.repeat(4)
const refused = (fn, re) => assert.throws(fn, (e) => e instanceof onboarding.Refused && re.test(e.message))
const queued = []
const deps = { enqueue: (...a) => { queued.push(a); return { ok: true } }, gh: () => '' }

test('a new data folder starts at the first step, and building is refused until the AI and the resume are in', () => {
  assert.deepEqual([onboarding.status().done, onboarding.status().step], [false, 'ai'])
  refused(() => onboarding.build(), /Connect an AI agent and add your resume first/)
})

test('the AI step passes only when the agent really answers', async () => {
  const bad = await onboarding.connectAi('broken')
  assert.equal(bad.ok, false)
  assert.match(bad.error, /sign-in has expired/)
  assert.equal(onboarding.status().step, 'ai')
  assert.equal((await onboarding.connectAi('nobody')).ok, false)
  assert.equal((await onboarding.connectAi('fake')).ok, true)
  assert.deepEqual([onboarding.status().step, agents.conf().agent], ['resume', 'fake'])
})

test('the resume can be pasted or given as a text file, and something too short is refused', () => {
  refused(() => onboarding.saveResume({ text: 'Nurse.' }), /too short to be a resume/)
  refused(() => onboarding.saveResume({ name: 'short.txt', buf: Buffer.from('Nurse.') }), /paste your resume as text/)
  refused(() => onboarding.saveResume({ name: 'resume.docx', buf: Buffer.from(RESUME) }), /PDF, a markdown or text file/)
  assert.equal(onboarding.status().step, 'resume')
  onboarding.saveResume({ name: '../../resume.md', buf: Buffer.from(RESUME) })
  assert.equal(store.docs.get('original'), RESUME.trim())
  assert.deepEqual(fs.readdirSync(store.uploadsDir()).sort(), ['resume.md', 'short.txt']) // the name cannot carry it out of the folder
  onboarding.saveResume({ text: RESUME + ' Pasted.' })
  assert.match(store.docs.get('original'), /Pasted\.$/)
  assert.equal(onboarding.status().step, 'github')
})

const py = (code) => spawnSync('python3', ['-c', code]).status === 0
test('a PDF resume is read as text, and a scan with no text is refused with the paste hint', { skip: !py('import pypdf, reportlab') && 'python3 with pypdf and reportlab is not installed' }, () => {
  const scan = path.join(process.env.JOBHUNT_DATA, 'scan.pdf'), real = path.join(process.env.JOBHUNT_DATA, 'real.pdf')
  assert.ok(py(`from reportlab.pdfgen import canvas\nc = canvas.Canvas(${JSON.stringify(scan)}); c.showPage(); c.save()\nc = canvas.Canvas(${JSON.stringify(real)})\nfor i in range(8): c.drawString(40, 800 - i * 16, "Ada Example, triage nurse at St Mary Hospital, night shift lead.")\nc.showPage(); c.save()`))
  refused(() => onboarding.saveResume({ name: 'scan.pdf', buf: fs.readFileSync(scan) }), /We could not read text from that file\. If it is a scan, paste your resume as text instead\./)
  assert.doesNotMatch(store.docs.get('original'), /night shift lead/) // the earlier resume is untouched by the refused one
  onboarding.saveResume({ name: 'real.pdf', buf: fs.readFileSync(real) })
  assert.match(store.docs.get('original'), /triage nurse at St Mary Hospital, night shift lead/)
})

test('GitHub and LinkedIn can each be connected or skipped', () => {
  refused(() => onboarding.github({ login: 'not a login!' }, deps), /GitHub username/)
  refused(() => onboarding.github({ useGh: true }, deps), /GitHub CLI is not signed in/)
  onboarding.github({ useGh: true }, { ...deps, gh: () => 'ada-example' })
  assert.deepEqual(store.profile.read().fields, [{ label: 'GitHub', value: 'github.com/ada-example' }])
  assert.deepEqual([onboarding.status().github, queued.pop()], ['connected', ['github', '', 'script']])
  onboarding.github({ login: 'ada-two' }, deps)
  assert.deepEqual(store.profile.read().fields, [{ label: 'GitHub', value: 'github.com/ada-two' }]) // replaced, not added twice
  onboarding.github({ skip: true }, deps)
  assert.deepEqual([onboarding.status().github, onboarding.status().step], ['skipped', 'linkedin'])

  refused(() => onboarding.linkedin({ name: 'profile.txt', buf: Buffer.from('x') }), /Save to PDF/)
  onboarding.linkedin({ skip: true })
  assert.deepEqual([onboarding.status().linkedin, onboarding.status().step], ['skipped', 'build'])
})

test('a profile build that fails or writes nothing leaves you at the build step, and a retry works', async () => {
  agents.setConf({ agent: 'broken', models: {} })
  assert.deepEqual(onboarding.build(), { ok: true })
  await idle()
  assert.deepEqual([onboarding.status().step, onboarding.status().built, onboarding.status().buildFailed], ['build', false, true])
  assert.deepEqual(store.profile.read().experience, []) // nothing half-saved
  agents.setConf({ agent: 'lazy', models: {} })
  onboarding.build()
  await idle()
  assert.deepEqual([onboarding.status().step, onboarding.status().buildFailed], ['build', true]) // it "finished" but there is no profile
  agents.setConf({ agent: 'fake', models: {} })
  onboarding.build()
  assert.equal(onboarding.status().buildFailed, false) // a new attempt clears the old failure
  await idle()
  assert.deepEqual([onboarding.status().step, onboarding.status().built], ['check', true])
  assert.equal(store.profile.read().experience[0].company, 'St Mary Hospital')
  assert.ok(store.history.recent().some((h) => h.text === 'Profile build finished'))
})

test('checking the profile and confirming the search finish the setup and start the first fetch', () => {
  refused(() => onboarding.finish(deps), /Confirm what you are looking for first/)
  onboarding.check()
  assert.equal(onboarding.status().step, 'confirm')
  refused(() => onboarding.confirm({ titles: [] }), /at least one job title/)
  onboarding.confirm({ titles: ['Triage Nurse', ' triage nurse ', 'Charge Nurse'], location: 'Lagos, Nigeria', places: ['Nigeria', 'worldwide'], work: 'remote', employment: ['full-time', 'contract'], utcOffset: '1' })
  const s = store.profile.read().search[0]
  assert.deepEqual([s.titleInclude, s.locationsOk, s.utcOffset, s.workType], [['Triage Nurse', 'Charge Nurse'], ['Nigeria', 'worldwide'], '1', 'remote']) // workType is what the scorer reads
  assert.match(store.docs.get('preferences'), /- Target titles: Triage Nurse, Charge Nurse\n- Work type: Remote only\n- Location: Lagos, Nigeria\. Can work from: Nigeria, worldwide\n- Employment type: full-time, contract/)
  assert.equal(onboarding.status().step, 'welcome')
  onboarding.finish(deps)
  assert.deepEqual([onboarding.status().done, onboarding.status().step, queued.pop()], [true, null, ['fetch', '', 'script']])
})

test('until the profile is built, only the setup itself may change anything', () => {
  store.settings.set('onboarding', { ai: true, resume: true })
  for (const p of ['/api/run', '/api/job', '/api/cleanup', '/api/addjob', '/api/appfile', '/api/answer']) assert.equal(onboarding.closed('POST', p), true, p)
  for (const p of ['/api/onboarding/build', '/api/ai', '/api/ai-test', '/api/stop', '/api/profile']) assert.equal(onboarding.closed('POST', p), false, p)
  assert.equal(onboarding.closed('GET', '/api/state'), false)
  store.settings.set('onboarding', { ai: true, resume: true, built: true })
  assert.equal(onboarding.closed('POST', '/api/run'), false)
  store.settings.set('onboarding', { done: true })
  assert.deepEqual([onboarding.closed('POST', '/api/run'), onboarding.status().step], [false, null])
})
