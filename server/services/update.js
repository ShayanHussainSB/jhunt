// Is a newer Jhunt out? Once a day the server reads one small public file, the package.json on the main branch on
// GitHub, and compares its version with this copy's. Nothing about you or your data is sent: it is a plain download
// of a public file. UPDATE_CHECK=0 turns it off. The page shows a bar when a newer version is there; nothing is
// ever downloaded or installed by itself.
const { version, repository } = require('../../package.json')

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

module.exports = { newer, check, view, watch }
