// Is a newer Jhunt out? Once a day the server reads one small public file, the package.json on the main branch on
// GitHub, and compares its version with this copy's. Nothing about you or your data is sent: it is a plain download
// of a public file. UPDATE_CHECK=0 turns it off. The page shows a bar when a newer version is there; nothing is
// ever downloaded or installed by itself: that happens only when you press Update (plan, then apply, below).
const fs = require('node:fs')
const os = require('node:os')
const net = require('node:net')
const path = require('node:path')
const { execFile, spawn } = require('node:child_process')
const { version, repository } = require('../../package.json')

const ROOT = path.resolve(__dirname, '../..')

const REPO = String(repository?.url || '').match(/github\.com[/:]([\w.-]+\/[\w-]+)/)?.[1] || ''
const parts = (v) => (/^\d+\.\d+\.\d+$/.test(String(v)) ? String(v).split('.').map(Number) : null)
// True when version a is later than version b. Anything that is not three plain numbers is never "newer".
function newer(a, b) {
  const x = parts(a), y = parts(b)
  if (!x || !y) return false
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]
  return false
}

let latest = ''
async function check(get = fetch) {
  if (!REPO) return
  try {
    const r = await get(`https://raw.githubusercontent.com/${REPO}/main/package.json`, { signal: AbortSignal.timeout(10000) })
    const v = r.ok ? (await r.json()).version : ''
    if (parts(v)) latest = v
  } catch {} // offline, or GitHub is slow: the next check is tomorrow
}
// What the page is told: this copy's version, the newer one if there is one, and where its changes are listed.
const view = () => ({ current: version, latest: newer(latest, version) ? latest : '', notes: REPO ? `https://github.com/${REPO}/blob/main/CHANGELOG.md` : '' })
function watch() {
  if (process.env.UPDATE_CHECK === '0') return
  check()
  setInterval(check, 24 * 36e5).unref()
}

// ---- Updating this copy, on your press. Git and npm run in the Jhunt folder with fixed arguments; nothing from the
// request reaches them except the commit you were shown, which must still be what GitHub has.
const quiet = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_SSH_COMMAND: process.env.GIT_SSH_COMMAND || 'ssh -o BatchMode=yes' } // never wait for a password
const sh = (dir, cmd, args, ms = 60000, shell = false) => new Promise((done, fail) => execFile(cmd, args, { cwd: dir, timeout: ms, maxBuffer: 16e6, env: quiet, shell }, (e, out, err) => {
  if (e) return fail(Object.assign(e, { said: String(err || out || e.message).trim(), slow: e.killed }))
  done(String(out).trim())
}))
const git = (dir, ...args) => sh(dir, 'git', args)
// What went wrong, in a few lines: from the first line that names an error, or else the last few lines.
function said(e) {
  if (e.slow) return 'it took too long.'
  const lines = String(e.said || e.message || e).replace(/\x1b\[[\d;]*m/g, '').split('\n').map((l) => l.trim()).filter(Boolean)
  const at = lines.findIndex((l) => /^(\w*Error\b|npm (ERR|error)|fatal:|error:)/.test(l))
  return (at < 0 ? lines.slice(-6) : lines.slice(at, at + 3)).join('\n')
}
// npm as `npm start` ran it, or the one on the PATH. Packages' own install scripts are not run, and nothing is saved
// to package-lock.json, so the folder stays as git has it.
function npm(dir) {
  const args = ['install', '--no-save', '--no-audit', '--no-fund', '--ignore-scripts'], cli = process.env.npm_execpath || ''
  if (/npm-cli\.js$/.test(cli)) return sh(dir, process.execPath, [cli, ...args], 300000)
  return process.platform === 'win32' ? sh(dir, 'npm.cmd', args, 300000, true) : sh(dir, 'npm', args, 300000)
}

// What pressing Update would do here, or why it cannot. It downloads what is new (git fetch) and changes no file.
async function plan(dir = ROOT) {
  const no = (why) => ({ ok: false, why })
  let from = ''
  try { from = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version } catch {}
  if (!(await git(dir, 'rev-parse', '--is-inside-work-tree').catch(() => ''))) return no('This Jhunt folder was not made with git clone, so it cannot update itself. Download the new version and move your data folder into it.')
  const branch = await git(dir, 'symbolic-ref', '--short', 'HEAD').catch(() => '')
  if (branch !== 'main') return no(`This Jhunt folder is ${branch ? `on the branch ${branch}` : 'not on a branch'}, not on main. Switch to main (git switch main), then update.`)
  const upstream = await git(dir, 'rev-parse', '--abbrev-ref', 'main@{u}').catch(() => '')
  if (!upstream) return no('Your main branch does not follow one on GitHub, so Jhunt does not know where to update from. Update by hand with git pull.')
  // package-lock.json is npm's to rewrite (another npm version, a plain npm install), not yours: it is put back as git has it.
  const changed = (await git(dir, 'diff', '--name-only', 'HEAD')).split('\n').filter((f) => f && f !== 'package-lock.json')
  if (changed.length) return no(`Files in the Jhunt folder have changes that are not committed: ${changed.slice(0, 4).join(', ')}${changed.length > 4 ? ' and more' : ''}. Commit or undo them, then update. Your data folder is never part of this.`)
  try { await git(dir, 'fetch', '--quiet') } catch (e) { return no(`Could not download the update: ${said(e)}`) }
  const [ahead, behind] = (await git(dir, 'rev-list', '--left-right', '--count', 'HEAD...@{u}')).split(/\s+/).map(Number)
  if (ahead) return no(`Your main has ${ahead} commit${ahead === 1 ? '' : 's'} that ${upstream} does not, so it cannot simply move forward. Update by hand with git pull.`)
  let to = ''
  try { to = JSON.parse(await git(dir, 'show', '@{u}:package.json')).version } catch {}
  if (!behind || !newer(to, from)) return no(`${upstream} has no newer Jhunt than ${from} yet.`)
  const target = await git(dir, 'rev-parse', '@{u}')
  const install = await git(dir, 'diff', '--quiet', 'HEAD', target, '--', 'package.json', 'package-lock.json').then(() => false, () => true)
  return { ok: true, from, to, upstream, commits: behind, target, install, restart: process.env.JHUNT_SUPERVISED === '1' }
}

const freePort = () => new Promise((done, fail) => { const s = net.createServer().once('error', fail).listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)) }) })
// The new code must start and answer before the running server makes way for it. It is tried on an empty data
// folder of its own, so your data is not touched by a version that may not work.
async function trial(dir) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jhunt-trial-')), port = await freePort()
  const child = spawn(process.execPath, [path.join(dir, 'server/index.js')], { cwd: dir, stdio: ['ignore', 'ignore', 'pipe'],
    env: { ...process.env, PORT: String(port), JOBHUNT_DATA: tmp, AUTO_FETCH: '0', UPDATE_CHECK: '0', JHUNT_SUPERVISED: '0', NO_COLOR: '1' } })
  let err = ''
  child.stderr.on('data', (d) => { err = (err + d).slice(-3000) })
  try {
    for (let i = 0; i < 60; i++) {
      if (child.exitCode !== null) throw Object.assign(new Error('it stopped'), { said: err || `it stopped (code ${child.exitCode})` })
      if ((await fetch(`http://127.0.0.1:${port}/api/state`).catch(() => null))?.ok) return
      await new Promise((r) => setTimeout(r, 500))
    }
    throw Object.assign(new Error('no answer'), { said: err || 'it did not answer within 30 seconds.' })
  } finally {
    if (child.exitCode === null) { child.kill(); await new Promise((r) => child.once('exit', r)) }
    fs.rmSync(tmp, { recursive: true, force: true })
  }
}

// Update to target, the commit plan() showed. backup(to) runs first and stops everything if it fails. If any step
// after it fails, the folder goes back to the commit it was on and the running server, which still has the old code
// in memory, carries on.
async function apply(target, { dir = ROOT, backup = () => {} } = {}) {
  const p = await plan(dir)
  if (!p.ok) throw new Error(p.why)
  if (target !== p.target) throw new Error('What is on GitHub changed since you were shown the steps. Close this and press Update again.')
  backup(p.to)
  const old = await git(dir, 'rev-parse', 'HEAD')
  const step = (name, fn) => fn().catch((e) => { throw new Error(`${name} failed: ${said(e)}`) })
  try {
    await step('Moving to the new version', () => git(dir, 'checkout', '--', 'package-lock.json').catch(() => {}).then(() => git(dir, 'merge', '--ff-only', '--quiet', p.target)))
    if (p.install) await step('Installing packages', () => npm(dir))
    await step('Checking that the new version starts', () => trial(dir))
  } catch (e) {
    // plan() found no uncommitted changes but npm's own, so a hard reset takes away only what this update brought.
    const back = await git(dir, 'reset', '--hard', '--quiet', old).then(() => true, () => false)
    if (back && p.install) await npm(dir).catch(() => {})
    e.message += back ? ` Nothing changed: Jhunt is still ${p.from} and keeps running.` : ` Jhunt could not go back by itself. In the Jhunt folder, run: git reset --hard ${old}`
    throw e
  }
  return p
}

const RESTART = 75 // the exit code that asks server/index.js to start the server again

module.exports = { newer, check, view, watch, plan, apply, RESTART }
