// node --test test/store_rest.test.js   (profile, history, usage, queue and the data-folder paths)
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

process.env.JOBHUNT_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'jh-rest-'))
const store = require('../store')
test.after(() => { store.close(); fs.rmSync(process.env.JOBHUNT_DATA, { recursive: true, force: true }) })

test('an empty profile has every section', () => {
  assert.deepEqual(Object.keys(store.profile.read()), store.SECTIONS)
  assert.ok(Object.values(store.profile.read()).every((rows) => Array.isArray(rows) && !rows.length))
})

test('a profile round-trips, in order, and unknown sections are dropped', () => {
  store.profile.write({ fields: [{ label: 'Name', value: 'Ada Example' }, { label: 'City', value: 'Lagos' }], skills: [{ group: 'Clinical', items: ['Triage', 'triage', 'IV therapy'] }],
    hacked: [{ a: 1 }], summary: [{ text: '   ' }] })
  const p = store.profile.read()
  assert.deepEqual(p.fields, [{ label: 'Name', value: 'Ada Example' }, { label: 'City', value: 'Lagos' }])
  assert.deepEqual(p.skills, [{ group: 'Clinical', items: ['triage', 'IV therapy'] }]) // repeated list items collapse, the later spelling wins
  assert.deepEqual(p.summary, []) // a row with nothing in it is dropped
  assert.ok(!('hacked' in p))
})

test('saving part of a profile never erases the rest', () => {
  store.profile.write({ fields: [{ label: 'Name', value: 'Ada Example' }], skills: [{ group: 'Clinical', items: ['Triage'] }], experience: [{ company: 'St Mary Hospital' }] })
  store.profile.write({ skills: [{ group: 'Clinical', items: ['Triage', 'IV therapy'] }] }) // an agent that sends one section changes one section
  let p = store.profile.read()
  assert.deepEqual([p.fields.length, p.experience.length, p.skills[0].items], [1, 1, ['Triage', 'IV therapy']])
  store.profile.write({})
  store.profile.write({ experience: 'not a list', summary: null })
  p = store.profile.read()
  assert.deepEqual([p.fields.length, p.experience.length, p.skills.length], [1, 1, 1]) // nothing given, nothing changed
  store.profile.write({ experience: [] }) // an empty list is how a section is emptied on purpose
  assert.deepEqual(store.profile.read().experience, [])
  assert.equal(store.profile.read().fields.length, 1)
})

test('history is newest first and capped at 500', () => {
  for (let i = 1; i <= 505; i++) store.history.add(`event ${i}`, i === 505 ? 'job-1' : undefined)
  const recent = store.history.recent()
  assert.equal(recent.length, 200)
  assert.deepEqual([recent[0].text, recent[0].jobId], ['event 505', 'job-1'])
  assert.ok(!('jobId' in recent[1]) && /^\d{4}-/.test(recent[1].at))
  assert.equal(store.history.recent(1000).length, 500)
  assert.equal(store.history.findLast(/^event 50[0-3]$/).text, 'event 503')
  assert.equal(store.history.findLast(/nothing/), null)
  store.history.clear()
  assert.equal(store.history.recent().length, 0)
})

test('usage keeps its entries oldest first', () => {
  store.usage.add({ at: 1, action: 'score' }); store.usage.add({ at: 2, action: 'apply' })
  assert.deepEqual(store.usage.recent().map((e) => e.action), ['score', 'apply'])
})

test('the queue is replaced as a whole and keeps its order', () => {
  store.queue.replace([{ id: 'q1', action: 'fetch' }, { id: 'q2', action: 'score', arg: 'a b' }])
  assert.deepEqual(store.queue.all().map((r) => r.id), ['q1', 'q2'])
  store.queue.replace([])
  assert.deepEqual(store.queue.all(), [])
})

test('paths cannot leave the data folder', () => {
  for (const bad of ['../x', '/etc/passwd', 'a/../../b', '..%2Fx', '', 'A B', null, undefined]) assert.equal(store.appDir(bad), null, String(bad))
  assert.equal(store.appDir('acme-engineer'), path.join(process.env.JOBHUNT_DATA, 'applications', 'acme-engineer'))
  assert.equal(store.appDir('master'), store.masterDir())
  assert.ok(fs.existsSync(store.masterDir()) && fs.existsSync(store.uploadsDir()) && fs.existsSync(store.linkedinDir()))
  assert.equal(store.inside(store.uploadsDir(), '../jobhunt.db'), null)
  assert.equal(store.inside(store.uploadsDir(), '/etc/passwd'), null)
  assert.equal(store.inside(store.uploadsDir(), ''), null)
  assert.equal(store.inside(store.uploadsDir(), 'resume.pdf'), path.join(store.uploadsDir(), 'resume.pdf'))
})
