// The profile, the three documents the agents read, and which job sources are switched on.
const express = require('express')
const store = require('../../store')
const { sourceInfo } = require('../../tools/fetch_jobs.js')
const { json, remember } = require('../lib.js')

const DOCS = { preferences: 'Search preferences edited', clarifications: 'Extra facts edited', original: 'Original resume text edited' }
const router = express.Router()

router.post('/api/profile', json, (req, res) => {
  store.profile.write(req.body)
  remember('Profile updated')
  res.json({ ok: true })
})

router.post('/api/doc', json, (req, res) => {
  const { name, text } = req.body
  if (!DOCS[name]) return res.status(400).json({ error: 'Unknown document.' })
  if (typeof text !== 'string' || !text.trim()) return res.status(400).json({ error: 'The document cannot be empty.' })
  store.docs.set(name, text.slice(0, 200000))
  remember(DOCS[name])
  res.json({ ok: true })
})

// Turn one job source on or off; the fetch and the AI search both skip the ones that are off.
router.post('/api/sources', json, (req, res) => {
  const { name, on } = req.body
  if (typeof name !== 'string' || !Object.hasOwn(sourceInfo(), name)) return res.status(400).json({ error: 'Unknown source.' })
  const off = new Set(store.settings.list('sourcesOff'))
  if (on) off.delete(name); else off.add(name)
  store.settings.set('sourcesOff', [...off].sort())
  remember(`${name} ${on ? 'turned on' : 'turned off'} as a job source`)
  res.json({ off: [...off].sort() })
})

module.exports = { router }
