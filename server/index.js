// Jhunt, the local job-hunt dashboard: `npm start`, then open http://127.0.0.1:4747
// It serves one page, keeps everything in the data folder on this computer, and runs an AI agent CLI here when asked.
const express = require('express')
const store = require('../store')

const PORT = Number(process.env.PORT) || 4747
const EXTENSION = 'chrome-extension://bopnnpefddchhnhcghjngbnomcjidide', EXTENSION_MAY = ['/api/addjob', '/api/lookup', '/api/insight', '/api/run']
const ROUTES = ['state', 'onboarding', 'jobs', 'applications', 'profile', 'runs', 'linkedin', 'cleanup', 'backup']

function createApp() {
  const app = express()
  app.disable('x-powered-by')

  // Local only: refuse other hostnames (DNS rebinding) and writes coming from other websites.
  const self = [`127.0.0.1:${PORT}`, `localhost:${PORT}`]
  app.use((req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff')
    // The page is one file with its script and styles inside it, so those are allowed inline. Everything else is held
    // to this server: should a posting's text ever get past the page's escaping, it can load nothing and send nothing away.
    res.set('Content-Security-Policy', `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: ${EXTENSION}; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'`) // the one picture from the extension is how the page sees that it is installed
    if (!self.includes(req.headers.host)) return res.status(403).json({ error: 'forbidden' })
    if (!['GET', 'POST'].includes(req.method)) return res.status(405).json({ error: 'method not allowed' })
    if (req.method === 'POST' && req.headers.origin) {
      let from = ''
      try { from = new URL(req.headers.origin).host } catch {}
      // The Jhunt browser extension (the folder extension/, whose address the key in its manifest fixes) may do four
      // things and no more: save the job you are reading, ask whether a job is listed, have a posting read, and start a tailored resume.
      const ext = req.headers.origin === EXTENSION && EXTENSION_MAY.includes(req.path)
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

if (require.main === module) {
  store.open()
  createApp().listen(PORT, '127.0.0.1', () => {
    console.log(`Jhunt: http://127.0.0.1:${PORT}`)
    require('./services/runner.js').resume({ auto: process.env.AUTO_FETCH !== '0' }) // AUTO_FETCH=0 turns the automatic fetch off for that run
    require('./services/update.js').watch() // UPDATE_CHECK=0 turns the daily look for a newer version off
  })
}
module.exports = { createApp, PORT }
