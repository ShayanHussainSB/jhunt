// Clean-up from the Jobs and Resumes pages. Nothing here destroys a file: folders and PDFs go to the Trash.
const path = require('node:path')
const express = require('express')
const store = require('../../store')
const { ROOT, json, listDir, remember } = require('../lib.js')
const { KINDS, cleanable, staleFolders, trash } = require('../services/cleanup.js')
const runner = require('../services/runner.js')

const router = express.Router()

router.post('/api/cleanup', json, (req, res) => {
  const { kind } = req.body
  if (runner.state().run.running) return res.status(409).json({ error: 'Wait for the current run to finish.' })
  if (kind === 'history') { store.history.clear(); return res.json({ removed: 0 }) }
  if (kind === 'files') {
    const ids = staleFolders()
    for (const id of ids) trash(path.join(store.dataDir(), 'applications', id))
    if (ids.length) remember(`Moved the files of ${ids.length} closed job${ids.length === 1 ? '' : 's'} to the Trash`)
    return res.json({ removed: ids.length })
  }
  if (kind === 'undo') {
    const rows = store.settings.get('cleanupUndo')
    if (!rows) return res.status(400).json({ error: 'Nothing to undo.' })
    store.tx(() => { store.jobs.restore(rows); store.settings.remove('cleanupUndo') })
    remember('Clean-up undone')
    return res.json({ removed: 0 })
  }
  // kinds: several at once, removed together so that one undo puts all of them back
  const kinds = req.body.kinds === undefined ? [kind] : req.body.kinds
  if (!Array.isArray(kinds) || !kinds.length || !kinds.every((k) => KINDS.includes(k))) return res.status(400).json({ error: 'Pick what to clean up first.' })
  const ids = [...new Set(kinds.flatMap(cleanable))]
  if (!ids.length) return res.json({ removed: 0 })
  store.tx(() => store.settings.set('cleanupUndo', store.jobs.remove(ids))) // the removed rows are kept so this one clean-up can be undone
  remember(`Clean-up removed ${ids.length} job${ids.length === 1 ? '' : 's'}`)
  res.json({ removed: ids.length })
})

// The older exported PDFs, all at once.
router.post('/api/delete-archive', json, (req, res) => {
  const dir = path.join(ROOT, 'archive'), files = listDir(dir, /\.pdf$/)
  for (const f of files) trash(path.join(dir, f))
  if (files.length) remember(`${files.length} older resume${files.length === 1 ? '' : 's'} moved to the Trash`)
  res.json({ removed: files.length })
})

module.exports = { router }
