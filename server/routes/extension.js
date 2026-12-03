// Setting the browser extension up from the dashboard: its pass, its download, and opening the browser's own
// extensions page for you.
const path = require('node:path')
const { spawn } = require('node:child_process')
const express = require('express')
const extension = require('../services/extension.js')
const { build } = require('../../tools/build_extension.js')
const { ROOT, json } = require('../lib.js')

const router = express.Router()
const kind = (b) => (b === 'firefox' ? 'firefox' : 'chrome')

// The pass, for the extension's own script on this page. A browser says where a request comes from: only one made
// from this page itself gets it.
router.get('/api/extension/pair', (req, res) => {
  if (!['same-origin', undefined].includes(req.headers['sec-fetch-site'])) return res.status(403).json({ error: 'forbidden' })
  res.set('Cache-Control', 'no-store').json({ token: extension.token() })
})

// The extension for one browser as one file to download. Firefox loads the zip as it is.
router.get('/extension.zip', (req, res) => {
  const b = kind(req.query.browser), zip = spawn('zip', ['-r', '-q', '-', '.', '-x', '*.DS_Store'], { cwd: build(b), stdio: ['ignore', 'pipe', 'ignore'] })
  zip.on('error', () => { if (!res.headersSent) res.status(500).json({ error: 'This computer has no zip program. Use the extension folder inside the Jhunt folder instead: it is the same thing.' }) })
  zip.stdout.once('data', () => res.set('Content-Disposition', `attachment; filename="jhunt-extension-${b}.zip"`).type('application/zip'))
  zip.stdout.pipe(res)
})

// One press from the dashboard: open the browser's extensions page and show the extension folder beside it. A web
// page may not open that address itself; this server, running on the same computer, may. The browser is picked from
// a fixed list, never from the request's text.
//   [the app's name on a Mac, its command on Linux, the page to open, what to show in the folder window]
const chromeFamily = (app, bin) => [app, bin, 'chrome://extensions', () => path.join(ROOT, 'extension')]
const BROWSERS = { chrome: chromeFamily('Google Chrome', 'google-chrome'), edge: chromeFamily('Microsoft Edge', 'microsoft-edge'), brave: chromeFamily('Brave Browser', 'brave-browser'), arc: chromeFamily('Arc', ''),
  firefox: ['Firefox', 'firefox', 'about:debugging#/runtime/this-firefox', () => path.join(build('firefox'), 'manifest.json')] }
router.post('/api/extension/setup', json, (req, res) => {
  const [app, bin, page, show] = BROWSERS[req.body.browser] || BROWSERS.chrome, mac = process.platform === 'darwin'
  if (!mac && (process.platform !== 'linux' || !bin)) return res.status(400).json({ error: 'Jhunt can only do this by itself on macOS and Linux. Follow the steps below instead.' })
  const target = show()
  const start = (cmd, args) => new Promise((done) => { const p = spawn(cmd, args, { stdio: 'ignore', detached: !mac }); p.on('error', () => done(false)); mac ? p.on('close', (code) => done(code === 0)) : (p.unref(), setTimeout(() => done(true), 300)) })
  Promise.all([start(mac ? 'open' : bin, mac ? ['-a', app, page] : [page]), start(mac ? 'open' : 'xdg-open', mac ? ['-R', target] : [path.dirname(target)])]).then(([opened, folder]) => {
    if (!opened) return res.status(502).json({ error: `Jhunt could not open ${app}. Follow the steps below instead.` })
    res.json({ ok: true, browser: app, folder, path: target })
  })
})

module.exports = { router }
