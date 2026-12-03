// The landing page (docs/index.html, served by GitHub Pages): what search engines read, and that nothing it points at is missing.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const DOCS = path.join(__dirname, '..', 'docs')
const html = fs.readFileSync(path.join(DOCS, 'index.html'), 'utf8')
const SITE = 'https://shayanhussainsb.github.io/jhunt/'

test('the page says what it is to a search engine', () => {
  const title = html.match(/<title>([^<]+)<\/title>/)[1], description = html.match(/<meta name="description" content="([^"]+)"/)[1]
  assert.ok(title.length <= 80 && /Jhunt/.test(title) && /job search/i.test(title))
  assert.ok(description.length >= 120 && description.length <= 220, `description is ${description.length} characters`)
  assert.equal(html.match(/<link rel="canonical" href="([^"]+)"/)[1], SITE)
  assert.equal((html.match(/<h1[\s>]/g) || []).length, 1)
  assert.match(html, /<html lang="en">/)
})

test('every file the page points at is in docs/, and the share image is one of them', () => {
  const local = [...html.matchAll(/(?:src|href)="([^"#]+)"/g)].map((m) => m[1]).filter((u) => !/^(https?:|mailto:)/.test(u))
  assert.ok(local.length >= 4)
  for (const f of local) assert.ok(fs.existsSync(path.join(DOCS, f)), `${f} is missing from docs/`)
  const og = html.match(/<meta property="og:image" content="([^"]+)"/)[1]
  assert.ok(og.startsWith(SITE) && fs.existsSync(path.join(DOCS, og.slice(SITE.length))))
  assert.ok(fs.existsSync(path.join(DOCS, '.nojekyll'))) // GitHub Pages serves the folder as it is
})

test('the structured data parses, and every question in it is asked on the page', () => {
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]))
  assert.deepEqual(blocks.map((b) => b['@type']), ['SoftwareApplication', 'FAQPage'])
  const asked = [...html.matchAll(/<summary>([^<]+)</g)].map((m) => m[1].trim())
  assert.equal(blocks[1].mainEntity.length, asked.length)
  assert.equal(blocks[0].softwareVersion, require('../package.json').version)
})

test('the page loads nothing from another server', () => {
  const loaded = [...html.matchAll(/<(?:script|img|link)[^>]+(?:src|href)="(https?:[^"]+)"/g)].map((m) => m[1]).filter((u) => !/rel="canonical"/.test(u) && u !== SITE)
  assert.deepEqual(loaded, [])
})
