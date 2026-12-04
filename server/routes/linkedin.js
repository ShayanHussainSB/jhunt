// LinkedIn: the kit of rewritten profile sections, and the upload of your data export.
const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const express = require('express')
const store = require('../../store')
const agents = require('../services/agents.js')
const linkedin = require('../services/linkedin.js')
const { linkedinPrompt } = require('../services/prompts.js')
const { json, remember } = require('../lib.js')

const router = express.Router()

router.post('/api/linkedin', json, async (req, res) => {
  const [code, body] = await agents.oneShot(linkedinPrompt(), { ms: 300e3, action: 'linkedin' })
  if (code !== 200) return res.status(code).json(body)
  let kit
  try { kit = JSON.parse(body.text.slice(body.text.indexOf('{'), body.text.lastIndexOf('}') + 1)) } catch { return res.status(502).json({ error: 'The AI answer was not in the expected shape. Try again.' }) }
  if (!Array.isArray(kit.headlines) || typeof kit.about !== 'string') return res.status(502).json({ error: 'The AI answer was missing parts. Try again.' })
  const cur = linkedin.now(), writtenAt = new Date().toISOString() // what the export says the profile holds now, to show beside the rewrite
  store.snapshots.set('linkedinKit', { writtenAt, ...kit, ...(cur && { current: { readAt: cur.readAt, headline: cur.headline } }) }, writtenAt)
  remember('LinkedIn kit written')
  res.json(store.snapshots.get('linkedinKit'))
})

// The export ZIP LinkedIn emails you (or one CSV from it), sent as raw bytes.
router.post('/api/linkedin-export', express.raw({ type: () => true, limit: '50mb' }), (req, res) => {
  const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0), dir = store.linkedinDir()
  const name = path.basename(String(req.query.name || '')).replace(/[^\w. -]/g, '_'), isZip = buf.subarray(0, 2).toString() === 'PK'
  if (!/\.csv$/i.test(name) && !isZip) return res.status(400).json({ error: 'Pick the ZIP file LinkedIn emailed you, or a CSV file from it.' })
  if (!isZip) fs.writeFileSync(path.join(dir, name), buf)
  else {
    const zip = path.join(dir, 'export.zip')
    fs.writeFileSync(zip, buf)
    const r = spawnSync('unzip', ['-o', '-q', '-j', zip, '*.csv', '-d', dir]) // CSVs only, folders flattened
    fs.rmSync(zip, { force: true })
    if (r.status === 11) return res.status(400).json({ error: 'That ZIP has no CSV files in it. Pick the export LinkedIn emailed you.' })
    if (r.status !== 0 && r.status !== 1) return res.status(400).json({ error: 'Could not open that ZIP file.' })
  }
  remember('LinkedIn export added')
  res.json({ now: linkedin.now() })
})

module.exports = { router }
