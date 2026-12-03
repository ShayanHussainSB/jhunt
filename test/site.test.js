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
  assert.match(html.match(/<h1[\s>][\s\S]*?<\/h1>/)[0], /Jhunt/) // the name is in the one headline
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
  const of = (type) => blocks.find((b) => b['@type'] === type)
  assert.deepEqual(blocks.map((b) => b['@type']), ['SoftwareApplication', 'FAQPage', 'WebSite', 'SoftwareSourceCode', 'HowTo'])
  const asked = [...html.matchAll(/<summary>([^<]+)</g)].map((m) => m[1].trim())
  assert.deepEqual(of('FAQPage').mainEntity.map((q) => q.name), asked) // the same questions, in the same words and order
  assert.equal(of('SoftwareApplication').softwareVersion, require('../package.json').version)
  for (const shot of of('SoftwareApplication').screenshot) assert.ok(fs.existsSync(path.join(DOCS, shot.slice(SITE.length))), shot)
  for (const step of of('HowTo').step) assert.ok(html.includes('</span>' + step.text.match(/^Run: (.+?)\. /)[1] + '</span>'), step.text) // each step is a command the page shows
})

test('an AI assistant and a search engine each get a plain file to read', () => {
  const llms = fs.readFileSync(path.join(DOCS, 'llms.txt'), 'utf8')
  assert.match(llms, /^# Jhunt\n\n> /) // the llms.txt shape: a name, then one summary
  assert.ok(llms.includes(SITE) && llms.includes('https://github.com/ShayanHussainSB/jhunt'))
  for (const q of [...html.matchAll(/<summary>([^<]+)</g)].map((m) => m[1].trim())) assert.ok(llms.includes('### ' + q), q + ' is not in llms.txt')
  assert.ok(llms.includes('Version ' + require('../package.json').version))
  assert.ok(fs.readFileSync(path.join(DOCS, 'sitemap.xml'), 'utf8').includes('<loc>' + SITE + '</loc>'))
})

test('the 3D scene and its library are files in docs/, loaded only after the page is readable', () => {
  assert.match(html, /import\('\.\/scene\.js'\)/) // a lazy import, never a script tag in the head
  const scene = fs.readFileSync(path.join(DOCS, 'scene.js'), 'utf8')
  for (const f of [...scene.matchAll(/from '\.\/([^']+)'/g)].map((m) => m[1]).concat('vendor/three/three.core.min.js', 'vendor/three/LICENSE')) assert.ok(fs.existsSync(path.join(DOCS, f)), f + ' is missing from docs/')
  assert.doesNotMatch(scene, /https?:\/\//) // nothing fetched from elsewhere
})

test('the story counts the same thing from start to end, and the page prints its last numbers', async () => {
  const { tally, N, REASONS, KEPT, READS, CHANGED } = await import('../docs/story.js')
  assert.equal(REASONS.reduce((a, b) => a + b, 0) + KEPT, N)
  const said = [...html.matchAll(/<li><span>[^<]+<\/span><b>(\d+)<\/b><\/li>/g)].map((m) => Number(m[1])) // the reasons, as the page lists them
  assert.deepEqual(said, REASONS)
  assert.deepEqual(tally(0), { fetched: Math.round(N * .4), reasons: [0, 0, 0, 0, 0], setAside: 0, kept: N, read: 0, strong: 0, worth: 0, weak: 0, lines: 0, waiting: 0, sent: 0 })
  const end = tally(4.6)
  assert.deepEqual([end.fetched, end.setAside, end.kept, end.strong, end.worth, end.weak, end.lines, end.waiting, end.sent], [N, N - KEPT, KEPT, 6, 13, 19, CHANGED, 1, 1])
  assert.deepEqual(READS.map((r) => r[0]), [19, 12, 6]) // strong fits fall as the posting is read more closely
  let last = tally(0)
  for (let p = 0; p <= 4.7; p += .01) { const t = tally(p); assert.ok(t.setAside >= last.setAside && t.fetched >= last.fetched && t.lines >= last.lines && t.kept + t.setAside === N, 'at ' + p.toFixed(2)); last = t } // nothing runs backwards as you scroll on
  for (const n of [N - KEPT, KEPT, 6, 13, 19, CHANGED]) assert.match(html, new RegExp('<dd>' + n + '</dd>')) // what a reader with no script sees
})

test('the page loads nothing from another server', () => {
  const loaded = [...html.matchAll(/<(?:script|img|link)[^>]+(?:src|href)="(https?:[^"]+)"/g)].map((m) => m[1]).filter((u) => !/rel="canonical"/.test(u) && u !== SITE)
  assert.deepEqual(loaded, [])
})
