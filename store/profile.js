// The profile: ten sections of rows. A row's values are short strings or lists of short strings; anything else is dropped.
const { open, tx } = require('./db.js')

const SECTIONS = ['fields', 'summary', 'experience', 'projects', 'skills', 'education', 'achievements', 'search', 'answers', 'facts']

const cleanRow = (row) => Object.fromEntries(Object.entries(row && typeof row === 'object' ? row : {}).slice(0, 30)
  .filter(([k]) => /^[a-zA-Z]{1,30}$/.test(k))
  .map(([k, v]) => [k, Array.isArray(v) ? [...new Map(v.slice(0, 400).map((x) => String(x).slice(0, 600).trim()).filter(Boolean).map((x) => [x.toLowerCase(), x])).values()] : String(v ?? '').slice(0, 6000)]))
const clean = (p) => Object.fromEntries(SECTIONS.map((sec) => [sec, (Array.isArray(p?.[sec]) ? p[sec] : []).slice(0, 200).map(cleanRow)
  .filter((r) => Object.values(r).some((v) => (Array.isArray(v) ? v.length : v.trim())))]))

function read() {
  const out = Object.fromEntries(SECTIONS.map((s) => [s, []]))
  for (const r of open().prepare('SELECT section, row FROM profile_rows ORDER BY section, position').all()) out[r.section]?.push(JSON.parse(r.row))
  return out
}
// Saves the sections p gives as lists, cleaned, and leaves every other section as it is. So a save that carries one
// section can never erase the rest; a section is emptied on purpose by giving it an empty list.
function write(p) {
  const c = clean(p), given = SECTIONS.filter((sec) => Array.isArray(p?.[sec]))
  tx(() => {
    const del = open().prepare('DELETE FROM profile_rows WHERE section = ?'), ins = open().prepare('INSERT INTO profile_rows (section, position, row) VALUES (?, ?, ?)')
    for (const sec of given) { del.run(sec); c[sec].forEach((row, i) => ins.run(sec, i, JSON.stringify(row))) }
  })
  return read()
}

module.exports = { SECTIONS, clean, read, write }
