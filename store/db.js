// The one SQLite file everything is stored in: <data>/jobhunt.db. Only the files in store/ run SQL.
const fs = require('node:fs')
const path = require('node:path')

// Node still labels its built-in SQLite "experimental" and prints a warning on first use; hide that one warning only.
const emit = process.emitWarning
process.emitWarning = (w, ...rest) => (/SQLite/i.test(String(w?.message || w)) ? undefined : emit.call(process, w, ...rest))
const { DatabaseSync } = require('node:sqlite')

const MIGRATIONS = path.join(__dirname, 'migrations')
const dataDir = () => path.resolve(process.env.JOBHUNT_DATA || path.join(__dirname, '..', 'data')) // JOBHUNT_DATA puts it somewhere else

let db = null, depth = 0
function open() {
  if (db) return db
  fs.mkdirSync(dataDir(), { recursive: true })
  db = new DatabaseSync(path.join(dataDir(), 'jobhunt.db'), { timeout: 5000 }) // wait up to 5s for another process's write
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON')
  for (const f of fs.readdirSync(MIGRATIONS).filter((x) => /^\d+-.*\.sql$/.test(x)).sort()) {
    const n = parseInt(f, 10)
    db.exec('BEGIN IMMEDIATE') // takes the write lock first, so two processes starting together cannot both apply a migration
    try {
      if (n > db.prepare('PRAGMA user_version').get().user_version) db.exec(`${fs.readFileSync(path.join(MIGRATIONS, f), 'utf8')}; PRAGMA user_version = ${n}`)
      db.exec('COMMIT')
    } catch (e) { db.exec('ROLLBACK'); throw e }
  }
  return db
}

// Run fn as one write: all of it is saved, or none. A tx inside a tx joins the outer one.
function tx(fn) {
  const d = open()
  if (depth) return fn()
  d.exec('BEGIN IMMEDIATE')
  depth++
  try { const out = fn(); d.exec('COMMIT'); return out } catch (e) { d.exec('ROLLBACK'); throw e } finally { depth-- }
}

function close() { if (db) { db.close(); db = null } }

// A complete, consistent copy of the database in one new file, safe to take while the dashboard runs. Saved API keys
// are left out of the copy: a backup gets passed around and kept in other places, and a key is quick to paste again.
function snapshot(file) {
  open().exec(`VACUUM INTO '${String(file).replace(/'/g, "''")}'`)
  const copy = new DatabaseSync(file)
  try { copy.exec("DELETE FROM settings WHERE key = 'aiKeys'; VACUUM") } finally { copy.close() }
  return file
}

module.exports = { open, tx, close, dataDir, snapshot }
