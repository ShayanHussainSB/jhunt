// node --test test/update.test.js
const test = require('node:test')
const assert = require('node:assert')
const update = require('../server/services/update.js')
const { version } = require('../package.json')

test('a version is newer only when its numbers are higher', () => {
  assert.ok(update.newer('1.0.1', '1.0.0') && update.newer('1.10.0', '1.9.9') && update.newer('2.0.0', '1.99.99'))
  assert.ok(!update.newer('1.0.0', '1.0.0') && !update.newer('1.0.0', '1.0.1'))
  assert.ok(!update.newer('latest', '1.0.0') && !update.newer('1.0', '0.9.0') && !update.newer(undefined, '1.0.0')) // not a version: never "newer"
})

test('the page is told about a newer version on GitHub, and about nothing else', async () => {
  const answer = (body, ok = true) => async (url) => { assert.match(url, /^https:\/\/raw\.githubusercontent\.com\/[\w.-]+\/[\w-]+\/main\/package\.json$/); return { ok, json: async () => body } }
  assert.deepEqual([update.view().current, update.view().latest], [version, '']) // nothing read yet
  await update.check(answer({ version }))
  assert.equal(update.view().latest, '') // the same version is not news
  await update.check(answer({ version: '<script>' }))
  await update.check(answer({ version: '999.0.0' }, false))
  await update.check(async () => { throw new Error('offline') })
  assert.equal(update.view().latest, '') // a strange answer, a failed one and no network all change nothing
  await update.check(answer({ version: '999.0.0' }))
  assert.equal(update.view().latest, '999.0.0')
  assert.match(update.view().notes, /^https:\/\/github\.com\/.+\/CHANGELOG\.md$/)
})

// ---- Updating a copy: a small stand-in for Jhunt in a temporary git repository, with its "GitHub" beside it.
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

test('Update refuses what it cannot do safely, and goes back when the new version does not start', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jh-update-')), hub = path.join(tmp, 'hub.git'), mine = path.join(tmp, 'mine'), theirs = path.join(tmp, 'theirs')
  const env = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' }
  const git = (dir, ...a) => execFileSync('git', a, { cwd: dir, env, encoding: 'utf8' }).trim()
  const server = (ok) => (ok ? "require('node:http').createServer((q, s) => s.end('{}')).listen(process.env.PORT, '127.0.0.1')" : "throw new Error('broken release')")
  const release = (v, ok = true) => {
    fs.writeFileSync(path.join(theirs, 'package.json'), JSON.stringify({ version: v }))
    fs.mkdirSync(path.join(theirs, 'server'), { recursive: true }); fs.writeFileSync(path.join(theirs, 'server/index.js'), server(ok))
    git(theirs, 'add', '-A'); git(theirs, 'commit', '-qm', v); git(theirs, 'push', '-q', 'origin', 'main')
  }
  try {
    assert.match((await update.plan(tmp)).why, /not made with git clone/)
    execFileSync('git', ['init', '-q', '--bare', '-b', 'main', hub]); execFileSync('git', ['init', '-q', '-b', 'main', theirs])
    git(theirs, 'remote', 'add', 'origin', hub)
    fs.writeFileSync(path.join(theirs, 'package-lock.json'), '{}')
    release('1.0.0')
    execFileSync('git', ['clone', '-q', hub, mine])
    assert.match((await update.plan(mine)).why, /no newer Jhunt than 1\.0\.0/)

    release('1.1.0')
    git(mine, 'switch', '-qc', 'mine')
    assert.match((await update.plan(mine)).why, /on the branch mine/)
    git(mine, 'switch', '-q', 'main')
    fs.writeFileSync(path.join(mine, 'package.json'), '{}')
    assert.match((await update.plan(mine)).why, /not committed: package\.json/)
    git(mine, 'checkout', '--', '.')
    fs.writeFileSync(path.join(mine, 'package-lock.json'), '{"npm": "rewrote it"}') // npm's own file: no reason to refuse

    const p = await update.plan(mine)
    assert.deepEqual([p.ok, p.from, p.to, p.commits, p.install], [true, '1.0.0', '1.1.0', 1, true])
    assert.equal(git(mine, 'log', '-1', '--format=%s'), '1.0.0') // looking changes no file
    await assert.rejects(update.apply('0'.repeat(40), { dir: mine }), /changed since you were shown/)

    release('1.2.0', false) // a version that does not start
    const bad = await update.plan(mine), backedUp = []
    await assert.rejects(update.apply(bad.target, { dir: mine, backup: (v) => backedUp.push(v) }), /starts failed: Error: broken release\n.*Nothing changed: Jhunt is still 1\.0\.0/s)
    assert.deepEqual(backedUp, ['1.2.0'])
    assert.equal(git(mine, 'log', '-1', '--format=%s'), '1.0.0')

    release('1.3.0')
    const good = await update.plan(mine)
    assert.equal(good.commits, 3)
    assert.equal((await update.apply(good.target, { dir: mine })).to, '1.3.0')
    assert.equal(git(mine, 'log', '-1', '--format=%s'), '1.3.0')
    assert.equal(git(mine, 'status', '--porcelain'), '') // npm saved nothing

    git(mine, 'commit', '-q', '--allow-empty', '-m', 'my own')
    release('1.4.0')
    assert.match((await update.plan(mine)).why, /1 commit that origin\/main does not/)
  } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
})
