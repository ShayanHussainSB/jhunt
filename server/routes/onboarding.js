// Setting up, step by step. The steps themselves are in services/onboarding.js; this turns requests into them.
const express = require('express')
const onboarding = require('../services/onboarding.js')
const { json } = require('../lib.js')

const router = express.Router()
// A file is sent as raw bytes with ?name=; anything else is JSON.
const upload = express.raw({ type: () => true, limit: '10mb' })
const body = (req) => {
  if (req.query.name) return { name: String(req.query.name), buf: Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0) }
  try { return JSON.parse(Buffer.isBuffer(req.body) ? req.body.toString('utf8') || '{}' : '{}') } catch { throw new onboarding.Refused('bad json') }
}
const step = (fn) => async (req, res) => {
  try { res.json({ ...(await fn(req)), onboarding: onboarding.status() }) }
  catch (e) { if (!(e instanceof onboarding.Refused)) throw e; res.status(e.code).json({ error: e.message }) }
}

router.post('/api/onboarding/ai', json, async (req, res) => {
  const r = await onboarding.connectAi(String(req.body.agent || ''))
  res.status(r.ok ? 200 : r.error === 'Unknown agent.' ? 400 : 502).json({ ...r, onboarding: onboarding.status() })
})
router.post('/api/onboarding/resume', upload, step((req) => { onboarding.saveResume(body(req)) }))
router.post('/api/onboarding/linkedin', upload, step((req) => { onboarding.linkedin(body(req)) }))
router.post('/api/onboarding/github', json, step((req) => { onboarding.github(req.body) }))
router.post('/api/onboarding/build', json, step(() => onboarding.build()))
router.post('/api/onboarding/check', json, step(() => { onboarding.check() }))
router.post('/api/onboarding/confirm', json, step((req) => { onboarding.confirm(req.body) }))
router.post('/api/onboarding/finish', json, step(() => { onboarding.finish() }))

module.exports = { router }
