// node --test test/store.test.js   (the database, its migrations and the key-value tables, on a throwaway folder)
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawn } = require('node:child_process')

process.env.JOBHUNT_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'jh-store-'))
const { open, close, tx, dataDir } = require('../store/db.js')
const { settings, docs, snapshots } = require('../store/kv.js')
test.after(() => { close(); fs.rmSync(process.env.JOBHUNT_DATA, { recursive: true, force: true }) })

test('an empty folder gets a database with every table', () => {
  const names = open().prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((r) => r.name)
  for (const t of ['jobs', 'seen', 'history', 'profile_rows', 'docs', 'settings', 'queue', 'ai_usage', 'snapshots']) assert.ok(names.includes(t), t)
  assert.equal(open().prepare('PRAGMA user_version').get().user_version, 1)
  assert.equal(dataDir(), process.env.JOBHUNT_DATA)
})

test('opening twice does not re-run migrations', () => {
  close()
  open()
  assert.equal(open().prepare('PRAGMA user_version').get().user_version, 1)
})

test('settings round-trip JSON and fall back', () => {
  settings.set('ai', { agent: 'codex' })
  assert.deepEqual(settings.get('ai'), { agent: 'codex' })
  assert.equal(settings.get('none', 7), 7)
  docs.set('preferences', 'Remote only')
  assert.equal(docs.get('preferences'), 'Remote only')
  snapshots.set('github', { repos: [] })
  assert.deepEqual(snapshots.get('github'), { repos: [] })
  assert.match(snapshots.at('github'), /^\d{4}-\d{2}-\d{2}T/)
  assert.equal(snapshots.at('none'), null)
})

test('a failed transaction leaves nothing behind', () => {
  assert.throws(() => tx(() => { docs.set('a', 'x'); throw new Error('stop') }), /stop/)
  assert.equal(docs.get('a'), null)
})

test('two processes can write at once', async () => {
  const code = "const { settings } = require('./store/kv.js'); for (let i = 0; i < 200; i++) settings.set('k' + process.argv[1] + '-' + i, i)"
  const exits = await Promise.all([1, 2, 3, 4].map((n) => new Promise((done) => {
    const p = spawn('node', ['-e', code, String(n)], { cwd: path.join(__dirname, '..'), env: process.env })
    let err = ''
    p.stderr.on('data', (d) => { err += d })
    p.on('close', (c) => done([c, err]))
  })))
  for (const [c, err] of exits) assert.equal(c, 0, err)
  assert.equal(settings.get('k4-199'), 199)
})
