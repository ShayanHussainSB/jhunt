// node --test test/page.test.js   (cheap checks on the one-file page: its script parses, and no style name is used for two things)
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')

const html = fs.readFileSync(path.join(__dirname, '../dashboard/index.html'), 'utf8')

test('the page script parses', () => {
  const script = html.match(/<script>([\s\S]*)<\/script>/)[1]
  assert.doesNotThrow(() => new Function(script))
})

// Everything is in one stylesheet, so a new block that reuses an old class name silently restyles the old thing.
// That has happened twice (a setup list reused the job cards' "facts", a setup fieldset reused Top picks' "pick").
// Both times each rule gave the class its own layout. Adding to a class in a second rule is fine; laying it out twice is not.
test('no style name is laid out by two separate rules', () => {
  const css = html.split('<style>')[1].split('</style>')[0].replace(/\/\*[\s\S]*?\*\//g, '')
  const rules = []
  let depth = 0, selector = '', text = ''
  for (const ch of css) {
    if (ch === '{') { if (depth === 0) { selector = text.trim(); text = '' } else text += ch; depth++ }
    else if (ch === '}') { depth--; if (depth === 0) { rules.push([selector, text]); text = '' } else text += ch }
    else text += ch
  }
  const layouts = {}
  for (const [sel, body] of rules) {
    if (sel.startsWith('@') || !/(^|;)\s*display\s*:/.test(body)) continue // rules inside @media adapt a layout; they do not define a second one
    for (const s of sel.split(',').map((x) => x.trim())) if (/^\.[a-zA-Z][\w-]*$/.test(s)) (layouts[s] ??= []).push(body.trim().slice(0, 60))
  }
  const twice = Object.entries(layouts).filter(([, bodies]) => bodies.length > 1).map(([name, bodies]) => `${name}: ${bodies.join('  ||  ')}`)
  assert.deepEqual(twice, [], 'each of these class names is given a layout in two places; rename the newer one')
})

// The Fetch dialog offers the same filters as a ready search on LinkedIn and Indeed. The function is lifted out of the page to try it.
test('the LinkedIn and Indeed searches carry the filters, and only search words', () => {
  const boardLinks = new Function(html.match(/function boardLinks\([\s\S]*?\n}\n/)[0] + '; return boardLinks')()
  const q = (u) => Object.fromEntries(new URL(u).searchParams), at = (u) => new URL(u).origin + new URL(u).pathname
  const remote = boardLinks({ titleInclude: ['backend', 'full stack', 'a', 'b', 'c', 'sixth'], workType: 'remote', maxAgeDays: 30 }, 'Canada')
  assert.deepEqual([at(remote.linkedin), q(remote.linkedin)], ['https://www.linkedin.com/jobs/search/', { keywords: 'backend OR "full stack" OR a OR b OR c', location: 'Worldwide', f_WT: '2', f_TPR: 'r2592000', sortBy: 'DD' }]) // remote: anywhere, not your own country
  assert.deepEqual([at(remote.indeed), q(remote.indeed)], ['https://www.indeed.com/jobs', { q: '(backend OR "full stack" OR a OR b OR c)', l: 'Remote', fromage: '14', sort: 'date' }])
  const office = boardLinks({ titleInclude: ['nurse'], workType: 'onsite', maxAgeDays: 7 }, 'Kenya')
  assert.deepEqual(q(office.linkedin), { keywords: 'nurse', location: 'Kenya', f_WT: '1,3', f_TPR: 'r604800', sortBy: 'DD' })
  assert.deepEqual(q(office.indeed), { q: 'nurse', l: 'Kenya', fromage: '7', sort: 'date' })
  const local = boardLinks({ titleInclude: ['nurse'], workType: 'onsite', maxAgeDays: 7 }, 'Canada').indeed // Indeed has a site per country
  assert.deepEqual([at(local), q(local)], ['https://ca.indeed.com/jobs', { q: 'nurse', l: '', fromage: '7', sort: 'date' }])
  const either = q(boardLinks({ titleInclude: ['nurse'], workType: 'either', maxAgeDays: 14 }, '').linkedin)
  assert.ok(!('f_WT' in either) && either.location === 'Worldwide')
})

// The page lists the same levels the fetch filters by. They are written in both places, so this keeps them the same.
test('the page and the fetch agree on what each level is', () => {
  const page = new Function(html.match(/const LEVELS = [\s\S]*?\]\]\n/)[0] + '; return LEVELS')()
  const { LEVELS } = require('../tools/fetch_jobs.js')
  assert.deepEqual(page.map(([k, label, re]) => [k, label, re.source]), LEVELS.map(([k, label, re]) => [k, label, re.source]))
})

test('the level and job type reach the LinkedIn and Indeed searches', () => {
  const boardLinks = new Function(html.match(/function boardLinks\([\s\S]*?\n}\n/)[0] + '; return boardLinks')()
  const q = (u) => Object.fromEntries(new URL(u).searchParams)
  const senior = boardLinks({ titleInclude: ['nurse'], workType: 'remote', maxAgeDays: 7, levels: ['senior', 'staff'], jobTypes: ['fulltime', 'contract'] }, '')
  assert.deepEqual([q(senior.linkedin).f_E, q(senior.linkedin).f_JT, q(senior.indeed).explvl], ['4', 'F,C', 'senior_level'])
  const entry = boardLinks({ titleInclude: ['nurse'], workType: 'remote', maxAgeDays: 7, levels: ['intern', 'junior'], jobTypes: ['internship'] }, '')
  assert.deepEqual([q(entry.linkedin).f_E, q(entry.linkedin).f_JT, q(entry.indeed).explvl], ['1,2,3', 'I', 'entry_level'])
  const any = boardLinks({ titleInclude: ['nurse'], workType: 'remote', maxAgeDays: 7, levels: ['junior', 'senior'], jobTypes: [] }, '')
  assert.deepEqual(['f_JT' in q(any.linkedin), 'explvl' in q(any.indeed), q(any.linkedin).f_E], [false, false, '2,3,4']) // Indeed takes one level only, so a mix sends none
})

// Pay is read by the page (to show and filter it) and by the fetch (to drop what pays too little): the two must read it alike.
test('the page and the fetch read pay the same way', () => {
  const page = new Function(html.match(/function payOf\([\s\S]*?\n}\n/)[0] + '; return payOf')()
  const { payOf } = require('../tools/fetch_jobs.js')
  for (const s of ['\$120k - \$160k', 'USD 90,000 to 110,000 per year', '\$50/hour', '\$8,000 per month', 'EUR 60,000', '', '\$95,000', '6-month contract, \$70k']) assert.deepEqual(payOf(s), page(s), s)
})

// The Save to Jhunt bookmark (in the page) and the browser extension read a job page with the same code.
test('the bookmark and the browser extension read a job page the same way', () => {
  const ext = fs.readFileSync(path.join(__dirname, '../extension/grab.js'), 'utf8')
  const inPage = html.slice(html.indexOf('function grabJob(D) {\n') + 22, html.indexOf("  window.open(D + '/#save='"))
  const inExt = ext.slice(ext.indexOf('function jhuntGrab() {\n') + 23, ext.indexOf('  return job\n}'))
  assert.ok(inPage.length > 500)
  assert.equal(inExt, inPage)
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../extension/manifest.json'), 'utf8'))
  for (const f of [manifest.background.service_worker, ...manifest.content_scripts[0].js, ...Object.values(manifest.icons)]) assert.ok(fs.existsSync(path.join(__dirname, '../extension', f)), f)
  // the server lets in the extension this manifest's key makes, and no other
  const id = [...require('node:crypto').createHash('sha256').update(Buffer.from(manifest.key, 'base64')).digest('hex').slice(0, 32)].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('')
  assert.ok(fs.readFileSync(path.join(__dirname, '../server/services/extension.js'), 'utf8').includes(`'chrome-extension://${id}'`))
  // the extension and the server fingerprint the same files, in the same order, to tell when the extension is behind
  const listed = (src) => JSON.parse(src.match(/const FILES = (\[[^\]]+\])/)[1].replace(/'/g, '"'))
  assert.deepEqual(listed(fs.readFileSync(path.join(__dirname, '../extension/background.js'), 'utf8')), require('../server/routes/extension.js').FILES)
  // Firefox is built from the same source: its own background page and id, and none of the Chrome-only parts
  const ff = require('../tools/build_extension.js').manifestFor('firefox')
  assert.deepEqual([ff.background, ff.key, ff.web_accessible_resources.map((w) => w.resources.join()), ff.browser_specific_settings.gecko.id, ff.browser_specific_settings.gecko.data_collection_permissions], [{ scripts: ['background.js'] }, undefined, ['fonts/InterVariable.woff2'], 'jhunt@jhunt.local', { required: ['none'] }])
  assert.equal(manifest.version, require('../package.json').version) // the extension is released with Jhunt, under the same number
  assert.deepEqual(ff.content_scripts, manifest.content_scripts)
  // a build from the same source is left as it is (a browser may have it loaded), and one from changed source is redone
  const { build } = require('../tools/build_extension.js'), out = path.join(fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'jhunt-ext-')), 'firefox')
  build('firefox', out); fs.writeFileSync(path.join(out, 'marker'), 'x'); build('firefox', out)
  assert.ok(fs.existsSync(path.join(out, 'marker')))
  fs.writeFileSync(path.join(path.dirname(out), '.firefox.built'), 'older source'); build('firefox', out)
  assert.ok(!fs.existsSync(path.join(out, 'marker')) && fs.existsSync(path.join(out, 'manifest.json')))
})

// A tailoring run can end well with no resume: the agent stops when you cannot apply or the fit is 3 or less, and the
// job is set aside. The page must say that, and where the job went, not "finished".
test('a tailoring run that stopped on a poor fit says why and where the job is', () => {
  const hasResume = (j) => (j.files || []).includes('resume.md')
  const tailored = new Function('hasResume', html.match(/function tailored\([\s\S]*?\n}\n/)[0] + '; return tailored')(hasResume)
  const made = tailored({ company: 'Acme', files: ['resume.md'] })
  assert.ok(made.made && /Ready to apply/.test(made.say) && made.title === 'finished')
  const no = tailored({ company: 'Acme', files: [], notFit: 'On-site in Cologne, with no visa sponsorship.' })
  assert.ok(!no.made && no.title !== 'finished' && no.say.includes('On-site in Cologne') && /Not a fit/.test(no.say))
  assert.ok(!tailored({ company: 'Acme', files: [] }).made && /Details/.test(tailored(undefined).say))
})

test('no list is called Ready to send any more', () => assert.doesNotMatch(html, /Ready to send/))
