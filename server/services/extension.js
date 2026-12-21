// The browser extension, as the server sees it: who it is, what it may ask for, and how it is set up.
const crypto = require('node:crypto')
const store = require('../../store')

// The extension loaded from extension/ in Chrome, Edge, Brave or Arc: the key in its manifest fixes this address.
const ORIGIN = 'chrome-extension://bopnnpefddchhnhcghjngbnomcjidide'
// What an extension may ask for, and no more. On a job's page: save the job you are reading, ask whether a job is
// listed, have a posting read (nothing is stored), and start a tailored resume. On an application form: get what you
// send for one job (its resume, cover letter and your details), list your open jobs to pick from, remember that this
// address belongs to a job, have a form question answered, and mark the job applied. It cannot read or change your
// profile, your other jobs, or anything else.
const MAY = ['/api/addjob', '/api/lookup', '/api/insight', '/api/run', '/api/answer', '/api/ext/kit', '/api/ext/jobs', '/api/ext/link', '/api/ext/applied', '/api/ext/version']

// The pass. Firefox gives an extension a new address on every computer, so its address cannot be known ahead. The
// dashboard page hands the pass to the extension in the same browser (extension/dash.js), and a request that carries
// it is let in. It is made once and kept in the settings.
function token() {
  let t = store.settings.get('extensionToken')
  if (typeof t !== 'string' || t.length < 32) { t = crypto.randomBytes(24).toString('hex'); store.settings.set('extensionToken', t) }
  return t
}
const same = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y) }
// May this request, which does not come from the dashboard page, go ahead? It may when it comes from the Jhunt
// extension and asks for something on the list, or for the one file an extension may read: a job's resume PDF.
// The pass itself is handed over on the dashboard page; Firefox sends that request in the extension's name.
const known = (req) => { const origin = String(req.headers.origin || ''); return origin === ORIGIN || (/^(moz|chrome)-extension:\/\/[\w-]+$/.test(origin) && typeof req.query.ext === 'string' && same(req.query.ext, token())) }
function allowed(req) {
  if (req.method === 'GET') return (req.path === '/api/extension/pair' && /^moz-extension:\/\/[\w-]+$/.test(String(req.headers.origin || ''))) || (/^\/files\/[a-z0-9-]+\/[^/]+\.pdf$/i.test(req.path) && known(req))
  return MAY.includes(req.path) && known(req)
}
const isExtension = (req) => /^(moz|chrome)-extension:/.test(String(req.headers.origin || ''))

// Which of your jobs is this page about? A job is known by its own address, by any other address you confirmed for
// it (a posting on LinkedIn sends you to the company's own site to apply), or by its title and company.
// Returns [job, how] where how is 'address', 'title' or ''.
function findJob({ url, title, company } = {}) {
  const jobs = store.jobs.list(), urlKeys = (u) => store.keysOf({ url: u }).filter((k) => k.startsWith('url:'))
  const mine = urlKeys(url), here = parts(url)
  const byAddress = jobs.find((j) => (mine.length && urlKeys(j.url).some((k) => mine.includes(k))) || (here && (Array.isArray(j.links) ? j.links : []).some((l) => sameForm(parts(l), here))))
  if (byAddress) return [byAddress, 'address']
  const named = store.keysOf({ title, company }).filter((k) => k.startsWith('job:'))
  const byName = named.length ? jobs.find((j) => store.keysOf(j).some((k) => named.includes(k))) : null
  return byName ? [byName, 'title'] : [null, '']
}
// Many forms live at one path and differ only in what follows the question mark (…/apply?job=123). So an address you
// confirmed matches the page you are on when the site and path are the same and everything it carried after the
// question mark is still there. A later step of the same form may add to it; another job's form changes it.
const parts = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? { at: `${x.hostname.replace(/^www\./, '').toLowerCase()}${x.pathname.replace(/\/+$/, '')}`, query: [...x.searchParams] } : null } catch { return null } }
const sameForm = (saved, here) => !!saved && saved.at === here.at && saved.query.every(([k, v]) => here.query.some(([k2, v2]) => k2 === k && v2 === v))

module.exports = { ORIGIN, MAY, token, allowed, isExtension, findJob, parts, sameForm }
