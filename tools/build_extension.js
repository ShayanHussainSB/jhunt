#!/usr/bin/env node
// Builds the browser extension for each browser from the one source in extension/.
//   node tools/build_extension.js            writes dist/chrome and dist/firefox, and a zip of each named with the
//                                            version (dist/jhunt-chrome-1.1.0.zip): the files a GitHub release carries
// Chrome, Edge, Brave and Arc load extension/ as it is; dist/chrome is the same thing, for the Chrome Web Store.
// Firefox needs four changes to the manifest, made here: its own kind of background page, an id, no Chrome key, and
// the statement Mozilla asks every new add-on for of what data it collects (none: it talks only to Jhunt on your
// own computer).
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { spawnSync } = require('node:child_process')

const ROOT = path.resolve(__dirname, '..'), SRC = path.join(ROOT, 'extension')
const BROWSERS = ['chrome', 'firefox']

function manifestFor(browser, m = JSON.parse(fs.readFileSync(path.join(SRC, 'manifest.json'), 'utf8'))) {
  if (browser !== 'firefox') return m
  const { key, web_accessible_resources, ...rest } = m // the key fixes a Chrome address; Firefox makes its own
  const fonts = web_accessible_resources.filter((w) => w.resources.some((r) => r.startsWith('fonts/'))).map(({ use_dynamic_url, ...w }) => w) // the page may load the panel's font, nothing else
  return { ...rest, web_accessible_resources: fonts, background: { scripts: [m.background.service_worker] }, browser_specific_settings: { gecko: { id: 'jhunt@jhunt.local', strict_min_version: '128.0', data_collection_permissions: { required: ['none'] } } } }
}
const skip = (f) => /\.DS_Store$|mark\.svg$/.test(f)
// What the source is now: every file a build copies, by name and bytes.
const sourceKey = (browser) => { const h = crypto.createHash('sha256').update(browser)
  for (const f of fs.readdirSync(SRC, { recursive: true }).map(String).filter((f) => !skip(f) && fs.statSync(path.join(SRC, f)).isFile()).sort()) h.update(f).update('\0').update(fs.readFileSync(path.join(SRC, f))).update('\0')
  return h.digest('hex') }
// One browser's extension as a folder, ready to load. Returns the folder. A folder already built from the same source
// is left as it is: the server asks for Firefox's copy every few seconds, and a browser may have it loaded.
function build(browser, out = path.join(ROOT, 'dist', browser)) {
  if (!BROWSERS.includes(browser)) throw new Error(`Unknown browser: ${browser}`)
  const key = sourceKey(browser), stamp = path.join(path.dirname(out), `.${path.basename(out)}.built`)
  try { if (fs.readFileSync(stamp, 'utf8') === key && fs.existsSync(path.join(out, 'manifest.json'))) return out } catch {}
  fs.rmSync(out, { recursive: true, force: true })
  fs.cpSync(SRC, out, { recursive: true, filter: (f) => !skip(f) })
  if (browser === 'firefox') fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifestFor(browser), null, 2) + '\n') // Chrome's copy is the source's own file, byte for byte
  fs.writeFileSync(stamp, key)
  return out
}

if (require.main === module) {
  const { version } = require(path.join(ROOT, 'package.json')), own = JSON.parse(fs.readFileSync(path.join(SRC, 'manifest.json'), 'utf8')).version
  if (own !== version) { console.error(`extension/manifest.json says ${own} and package.json says ${version}: make them the same first.`); process.exit(1) }
  fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true })
  for (const f of fs.readdirSync(path.join(ROOT, 'dist'), { withFileTypes: true }).filter((f) => /^jhunt-.*\.zip$/.test(f.name))) fs.rmSync(path.join(ROOT, 'dist', f.name)) // an older version's zips
  for (const b of BROWSERS) {
    const dir = build(b), zip = path.join(ROOT, 'dist', `jhunt-${b}-${version}.zip`)
    const z = spawnSync('zip', ['-r', '-q', zip, '.'], { cwd: dir })
    console.log(`${b}: ${path.relative(ROOT, dir)}${z.status === 0 ? `, ${path.relative(ROOT, zip)}` : ' (no zip: this computer has no zip program)'}`)
  }
}
module.exports = { build, manifestFor, BROWSERS }
