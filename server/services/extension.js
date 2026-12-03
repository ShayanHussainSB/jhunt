// The browser extension, as the server sees it: who it is, what it may ask for, and how it is set up.
const crypto = require('node:crypto')
const store = require('../../store')

// The extension loaded from extension/ in Chrome, Edge, Brave or Arc: the key in its manifest fixes this address.
const ORIGIN = 'chrome-extension://bopnnpefddchhnhcghjngbnomcjidide'
// The four things an extension may ask for, and no more: save the job you are reading, ask whether a job is listed,
// have a posting read (nothing is stored), and start a tailored resume.
const MAY = ['/api/addjob', '/api/lookup', '/api/insight', '/api/run']

// The pass. Firefox gives an extension a new address on every computer, so its address cannot be known ahead. The
// dashboard page hands the pass to the extension in the same browser (extension/dash.js), and a request that carries
// it is let in. It is made once and kept in the settings.
function token() {
  let t = store.settings.get('extensionToken')
  if (typeof t !== 'string' || t.length < 32) { t = crypto.randomBytes(24).toString('hex'); store.settings.set('extensionToken', t) }
  return t
}
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b))
// May this request, which does not come from the dashboard page, go ahead?
function allowed(req) {
  const origin = String(req.headers.origin || '')
  if (!MAY.includes(req.path)) return false
  return origin === ORIGIN || (/^(moz|chrome)-extension:\/\/[\w-]+$/.test(origin) && typeof req.query.ext === 'string' && same(req.query.ext, token()))
}

module.exports = { ORIGIN, MAY, token, allowed }
