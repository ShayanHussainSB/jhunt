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
