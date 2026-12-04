// node --test test/link.test.js
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

process.env.JOBHUNT_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'jh-link-'))
const store = require('../store')
const { fromHtml, readLink } = require('../server/services/link.js')
test.after(() => { store.close(); fs.rmSync(process.env.JOBHUNT_DATA, { recursive: true, force: true }) })

const page = (data) => `<html><head><script type="application/ld+json">${JSON.stringify(data)}</script></head><body>Sign in to see more</body></html>`
const POSTING = { '@type': 'JobPosting', title: ' Senior  Backend Engineer ', hiringOrganization: { '@type': 'Organization', name: 'Fabrikam' }, datePosted: '2026-11-30T09:00:00Z',
  jobLocation: { address: { addressLocality: 'Lisbon', addressCountry: 'PT' } }, description: '<p>Build payment services.</p><ul><li>TypeScript</li><li>PostgreSQL</li></ul>' }

test('a job page that carries its posting as structured data is read without guessing', () => {
  assert.deepEqual(fromHtml(page(POSTING)), { title: 'Senior Backend Engineer', company: 'Fabrikam', location: 'Lisbon, PT', posted: '2026-11-30', description: 'Build payment services.\n- TypeScript\n- PostgreSQL' })
  const remote = fromHtml(page({ '@graph': [{ '@type': 'WebPage' }, { ...POSTING, jobLocationType: 'TELECOMMUTE', applicantLocationRequirements: [{ name: 'Portugal' }, { name: 'Spain' }] }] }))
  assert.equal(remote.location, 'Remote, Portugal, Spain')
})

test('a page with no posting in it, a refusal and no network all read as nothing', async () => {
  assert.deepEqual(fromHtml('<html><title>Sign in</title></html>'), {})
  assert.deepEqual(fromHtml('<script type="application/ld+json">{ not json</script>'), {})
  assert.deepEqual(await readLink('https://jobs.example/1', async () => ({ ok: false, status: 999 })), {})
  assert.deepEqual(await readLink('https://jobs.example/1', async () => { throw new Error('offline') }), {})
  assert.equal((await readLink('https://jobs.example/1', async () => ({ ok: true, text: async () => page(POSTING) }))).company, 'Fabrikam')
})
