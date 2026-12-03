// Three small name-to-value tables: settings (JSON), docs (text the person and the agents read), snapshots (dated JSON).
const { open } = require('./db.js')

const json = (s, fallback) => { try { return JSON.parse(s) } catch { return fallback } }
const UPSERT = (table, key, cols) => `INSERT INTO ${table} (${key}, ${cols.join(', ')}) VALUES (?, ${cols.map(() => '?').join(', ')}) ON CONFLICT(${key}) DO UPDATE SET ${cols.map((c) => `${c} = excluded.${c}`).join(', ')}`

const settings = {
  get(key, fallback = null) { const r = open().prepare('SELECT value FROM settings WHERE key = ?').get(key); return r ? json(r.value, fallback) : fallback },
  // A setting that should be a list: whatever is stored, the caller gets a list (a wrong shape reads as empty).
  list(key) { const v = this.get(key); return Array.isArray(v) ? v : [] },
  set(key, value) { open().prepare(UPSERT('settings', 'key', ['value'])).run(key, JSON.stringify(value)) },
  remove(key) { open().prepare('DELETE FROM settings WHERE key = ?').run(key) },
}
const docs = {
  get(name, fallback = null) { const r = open().prepare('SELECT text FROM docs WHERE name = ?').get(name); return r ? r.text : fallback },
  set(name, text) { open().prepare(UPSERT('docs', 'name', ['text'])).run(name, String(text)) },
}
const snapshots = {
  get(name, fallback = null) { const r = open().prepare('SELECT data FROM snapshots WHERE name = ?').get(name); return r ? json(r.data, fallback) : fallback },
  at(name) { return open().prepare('SELECT at FROM snapshots WHERE name = ?').get(name)?.at ?? null },
  set(name, data, at = new Date().toISOString()) { open().prepare(UPSERT('snapshots', 'name', ['at', 'data'])).run(name, at, JSON.stringify(data)) },
}

module.exports = { settings, docs, snapshots }
