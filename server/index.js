// Jhunt, the local job-hunt dashboard: `npm start`, then open http://127.0.0.1:4747
// It serves one page, keeps everything in the data folder on this computer, and runs an AI agent CLI here when asked.
const express = require('express')
const store = require('../store')

const PORT = Number(process.env.PORT) || 4747
const extension = require('./services/extension.js')
const ROUTES = ['state', 'onboarding', 'jobs', 'applications', 'profile', 'runs', 'linkedin', 'cleanup', 'backup', 'extension']

function createApp() {
  const app = express()
  app.disable('x-powered-by')

  // Local only: refuse other hostnames (DNS rebinding) and writes coming from other websites.
  const self = [`127.0.0.1:${PORT}`, `localhost:${PORT}`]
  app.use((req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff')
    // The page is one file with its script and styles inside it, so those are allowed inline. Everything else is held
    // to this server: should a posting's text ever get past the page's escaping, it can load nothing and send nothing away.
    res.set('Content-Security-Policy', `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'`)
    if (!self.includes(req.headers.host)) return res.status(403).json({ error: 'forbidden' })
    if (!['GET', 'POST'].includes(req.method)) return res.status(405).json({ error: 'method not allowed' })
    if (req.headers.origin) { // a request that says where it comes from: this page itself, the Jhunt extension for what it may ask, and nobody else
      let from = ''
      try { from = new URL(req.headers.origin).host } catch {}
      // The Jhunt browser extension may ask for a short list of things and no more (services/extension.js says which, and how it is known).
      const ext = extension.allowed(req)
      if (!self.includes(from) && !ext) return res.status(403).json({ error: 'forbidden' })
    }
    next()
  })

  // Until setup has built a profile, the dashboard's own actions have nothing to work on.
  const onboarding = require('./services/onboarding.js')
  app.use((req, res, next) => (onboarding.closed(req.method, req.path) ? res.status(409).json({ error: 'Finish setting up first.' }) : next()))

  for (const name of ROUTES) app.use(require(`./routes/${name}.js`).router)

  app.use((req, res) => res.status(404).json({ error: 'not found' }))
  app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    if (err instanceof store.StoreError) return res.status(400).json({ error: err.message })
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'bad json' })
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'That is too large to save.' })
    console.error(err)
    res.status(500).json({ error: 'Something went wrong on the server. The terminal running it has the details.' })
  })
  return app
}

// `npm start` runs two processes: this one only keeps the real server going in the same terminal, and starts it again
// when it ends with RESTART, which it does after Jhunt has updated itself. Ctrl+C reaches both and stops both.
// JHUNT_SUPERVISED=0 runs the server alone.
const { RESTART } = require('./services/update.js')
if (require.main === module && !process.env.JHUNT_SUPERVISED) {
  const { spawn } = require('node:child_process')
  let child
  const go = () => {
    child = spawn(process.execPath, [...process.execArgv, __filename], { stdio: 'inherit', env: { ...process.env, JHUNT_SUPERVISED: '1' } })
    child.on('exit', (code, sig) => { if (code === RESTART) { console.log('Jhunt: starting the new version'); go() } else process.exit(code ?? (sig ? 1 : 0)) })
  }
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => child.kill(sig)) // stop when the server stops
  go()
} else if (require.main === module) {
  store.open()
  createApp().listen(PORT, '127.0.0.1', () => {
    console.log(`Jhunt: http://127.0.0.1:${PORT}`)
    require('./services/runner.js').resume({ auto: process.env.AUTO_FETCH !== '0' }) // AUTO_FETCH=0 turns the automatic fetch off for that run
    require('./services/update.js').watch() // UPDATE_CHECK=0 turns the daily look for a newer version off
  })
}
module.exports = { createApp, PORT }
