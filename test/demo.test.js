// The demo: a made-up person and made-up jobs in a folder of their own.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

process.env.JHUNT_DEMO_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'jh-demo-'))
const { seed } = require('../tools/demo.js')
const store = require('../store')
test.after(() => { store.close(); fs.rmSync(process.env.JHUNT_DEMO_DATA, { recursive: true, force: true }) })

test('the demo fills its own folder once, with a ready profile and jobs in every stage', () => {
  assert.equal(seed(), true)
  assert.equal(store.dataDir(), process.env.JHUNT_DEMO_DATA)
  const jobs = store.jobs.list()
  assert.equal(jobs.length, 10)
  assert.deepEqual([...new Set(jobs.map((j) => j.status))].sort(), ['applied', 'interview', 'ready', 'recommended', 'rejected', 'skipped'])
  assert.ok(jobs.find((j) => j.status === 'skipped').notFit) // set aside, with the reason
  assert.ok(jobs.every((j) => j.url.startsWith('https://example.com/'))) // no real company's posting
  assert.equal(store.settings.get('onboarding').done, true)
  assert.match(fs.readFileSync(path.join(store.masterDir(), 'resume.md'), 'utf8'), /^# Ada Example/)
  assert.equal(seed(), false) // a second start keeps what is there
  assert.equal(store.jobs.list().length, 10)
})
