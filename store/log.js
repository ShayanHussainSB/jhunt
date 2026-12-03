// Three append-style lists: the History page, the record of AI runs, and the runs waiting their turn.
const { open, tx } = require('./db.js')

const history = {
  add(text, jobId) {
    open().prepare('INSERT INTO history (at, text, job_id) VALUES (?, ?, ?)').run(new Date().toISOString(), String(text), jobId || null)
    open().exec('DELETE FROM history WHERE id <= (SELECT MAX(id) FROM history) - 500') // keep the newest 500
  },
  // For the import: keeps each entry's own time.
  load(entries) { tx(() => { const s = open().prepare('INSERT INTO history (at, text, job_id) VALUES (?, ?, ?)'); for (const h of entries) s.run(String(h.at), String(h.text), h.jobId || null) }) },
  recent(n = 200) {
    return open().prepare('SELECT at, text, job_id FROM history ORDER BY id DESC LIMIT ?').all(n).map((r) => ({ at: r.at, text: r.text, ...(r.job_id && { jobId: r.job_id }) }))
  },
  findLast(regex) { return this.recent(500).find((h) => regex.test(h.text)) || null },
  clear() { open().exec('DELETE FROM history') },
}

const usage = {
  add(entry) {
    open().prepare('INSERT INTO ai_usage (at, entry) VALUES (?, ?)').run(Number(entry.at) || Date.now(), JSON.stringify(entry))
    open().exec('DELETE FROM ai_usage WHERE id <= (SELECT MAX(id) FROM ai_usage) - 1000')
  },
  recent(n = 500) { return open().prepare('SELECT entry FROM ai_usage ORDER BY id DESC LIMIT ?').all(n).map((r) => JSON.parse(r.entry)).reverse() },
}

const queue = {
  all() { return open().prepare('SELECT run FROM queue ORDER BY position').all().map((r) => JSON.parse(r.run)) },
  replace(list) {
    tx(() => {
      open().exec('DELETE FROM queue')
      const s = open().prepare('INSERT INTO queue (position, run) VALUES (?, ?)')
      list.forEach((r, i) => s.run(i, JSON.stringify(r)))
    })
  },
}

module.exports = { history, usage, queue }
