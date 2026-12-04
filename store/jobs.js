// Jobs, and the keys of every job ever added or cleaned away so none comes back.
// A job is a plain object. Its well-known fields live in columns; anything else it carries is kept as it is in `extra`.
const { open, tx } = require('./db.js')
const { keysOf, slug } = require('./keys.js')
const { history } = require('./log.js')

class StoreError extends Error {}
const STATUSES = ['recommended', 'ready', 'applied', 'interview', 'offer', 'rejected', 'skipped']
const TEXT = { id: 'id', title: 'title', company: 'company', url: 'url', posted: 'posted', found: 'found', status: 'status', scoredBy: 'scored_by', source: 'source',
  location: 'location', workType: 'work_type', salary: 'salary', verdict: 'verdict', notes: 'notes', appliedAt: 'applied_at', interviewAt: 'interview_at', description: 'description' }
const LISTS = ['matches', 'gaps', 'claims', 'tips', 'keywords', 'changes']
const HEAVY = ['description', 'keywords', 'changes'] // long: left out of lists, read with get(id, { full: true })
const COLUMNS = [...Object.values(TEXT), 'fit', ...LISTS, 'extra']

// A field goes to its column only when it has the column's type; any other value is kept untouched in `extra`,
// so a job always reads back exactly as it was written.
function toRow(job) {
  const row = Object.fromEntries(COLUMNS.map((c) => [c, null])), extra = {}
  for (const [k, v] of Object.entries(job)) {
    if (TEXT[k] && typeof v === 'string') row[TEXT[k]] = v
    else if (k === 'fit' && typeof v === 'number' && Number.isFinite(v)) row.fit = v
    else if (LISTS.includes(k) && Array.isArray(v)) row[k] = JSON.stringify(v)
    else extra[k] = v
  }
  row.title ??= ''; row.company ??= ''; row.status ??= 'recommended'
  row.extra = JSON.stringify(extra)
  return row
}
function fromRow(row, full = false) {
  const job = {}
  for (const [k, c] of Object.entries(TEXT)) if (row[c] != null && (full || !HEAVY.includes(k))) job[k] = row[c]
  if (row.fit != null) job.fit = row.fit
  for (const k of LISTS) if (row[k] != null && (full || !HEAVY.includes(k))) job[k] = JSON.parse(row[k])
  return Object.assign(job, JSON.parse(row.extra || '{}'))
}
const insert = (job) => { const r = toRow(job); open().prepare(`INSERT INTO jobs (${COLUMNS.join(', ')}) VALUES (${COLUMNS.map(() => '?').join(', ')})`).run(...COLUMNS.map((c) => r[c])) }

function list({ status } = {}) {
  const rows = status ? open().prepare('SELECT * FROM jobs WHERE status = ? ORDER BY rowid').all(status) : open().prepare('SELECT * FROM jobs ORDER BY rowid').all()
  return rows.map((r) => fromRow(r))
}
function get(id, { full = false } = {}) {
  const r = open().prepare('SELECT * FROM jobs WHERE id = ?').get(String(id))
  return r ? fromRow(r, full) : null
}

// Checks the fields an agent or the page may set. Throws a StoreError that says what is wrong in plain words.
function check(patch) {
  for (const [k, v] of Object.entries(patch)) {
    if (k === 'id') throw new StoreError('id cannot be changed')
    if (!/^[a-zA-Z]{1,30}$/.test(k)) throw new StoreError(`"${k}" is not a field a job can have`)
    if (k === 'status' && !STATUSES.includes(v)) throw new StoreError(`status must be one of ${STATUSES.join(', ')}`)
    if (k === 'notFit' && typeof v !== 'string') throw new StoreError('notFit must be text')
    if (k === 'fit' && !(typeof v === 'number' && v >= 0 && v <= 10)) throw new StoreError('fit must be a number from 0 to 10')
    if (TEXT[k] && typeof v !== 'string') throw new StoreError(`${k} must be text`)
    if (k === 'url' && v && !/^https?:\/\//.test(v)) throw new StoreError('The job link must start with http.')
    if (['title', 'company'].includes(k) && !v.trim()) throw new StoreError(`${k} cannot be empty`)
    if (LISTS.includes(k) && !Array.isArray(v)) throw new StoreError(`${k} must be a list`)
    if (JSON.stringify(v ?? null).length > 200000) throw new StoreError(`${k} is too long`)
  }
}

// A read of the posting that says the job is not for the person sets it aside: out of Recommended into Skipped, with
// the reason kept in notFit for the page to show. The script check passes notFit itself (why you cannot apply, or '');
// an AI score of 3 or less is its own reason, in the verdict. A later read that finds no reason puts the job back.
// The person's own choice of status always wins, and putting a job back clears the reason.
function aside(now, patch) {
  if (patch.status !== undefined) return now.notFit && patch.status !== 'skipped' ? { ...patch, notFit: '' } : patch // moved by hand: no longer set aside
  if (patch.fit === undefined && patch.notFit === undefined) return patch
  const next = { ...now, ...patch }, { notFit: _, ...rest } = patch
  const why = patch.notFit !== undefined ? patch.notFit : next.scoredBy === 'ai' && typeof next.fit === 'number' && next.fit <= 3 ? String(next.verdict || 'Scored 3 or less out of 10.') : ''
  if (why) return now.status === 'recommended' ? { ...patch, notFit: why, status: 'skipped' } : now.notFit ? { ...patch, notFit: why } : rest // applied, ready and so on stay as they are
  return now.notFit && now.status === 'skipped' ? { ...patch, notFit: '', status: 'recommended' } : { ...patch, notFit: '' }
}

function update(id, patch) {
  return tx(() => {
    const now = get(id, { full: true })
    if (!now) throw new StoreError(`No job with id ${id}`)
    check(patch)
    const p = aside(now, patch)
    const r = toRow({ ...now, ...p }), cols = COLUMNS.filter((c) => c !== 'id')
    open().prepare(`UPDATE jobs SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`).run(...cols.map((c) => r[c]), String(id))
    if (p.status && patch.status === undefined) history.add(p.status === 'skipped' ? `${now.company}, ${now.title} set aside: ${p.notFit.slice(0, 200)}` : `${now.company}, ${now.title} is back in Recommended: a new read found no reason against it`, String(id))
    return get(id)
  })
}

// Adds one job unless it is already listed or was seen before. `asked` is for a job the person named themselves:
// it may come back after being cleaned away.
function add(job, { asked = false } = {}) {
  const title = String(job?.title ?? '').trim(), company = String(job?.company ?? '').trim()
  if (!title || !company) throw new StoreError('A job needs a title and a company.')
  if (job.url && !/^https?:\/\//.test(job.url)) throw new StoreError('The job link must start with http.')
  const { id: _, ...fields } = job
  check(fields)
  return tx(() => {
    const keys = keysOf(job)
    // ponytail: scans every listed job for a shared key; index the keys per job if the list reaches tens of thousands
    const same = list().find((j) => keysOf(j).some((k) => keys.includes(k)))
    if (same) return { id: same.id, existed: true, seen: false }
    if (!asked && seenHas(keys)) return { id: null, existed: false, seen: true }
    const base = slug(`${company} ${title}`) || 'job'
    let id = base
    for (let n = 2; id === 'master' || get(id); n++) id = `${base}-${n}` // "master" is the master resume's folder, never a job's
    insert({ status: 'recommended', found: new Date().toISOString().slice(0, 10), ...fields, title, company, id })
    seenAdd(keys)
    return { id, existed: false, seen: false }
  })
}

// Clean-up: takes jobs off the list for good (their keys stay in `seen`) and hands back the rows so it can be undone.
function remove(ids) {
  return tx(() => {
    const gone = ids.map((id) => get(id, { full: true })).filter(Boolean)
    seenAdd(gone.flatMap(keysOf))
    for (const j of gone) open().prepare('DELETE FROM jobs WHERE id = ?').run(j.id)
    return gone
  })
}
// Puts rows back as they were: used by undo and by the import. Trusted input, not checked.
function restore(rows) {
  tx(() => { for (const j of rows) { if (!get(j.id)) insert(j); seenAdd(keysOf(j)) } })
}

const seenHas = (keys) => keys.some((k) => open().prepare('SELECT 1 FROM seen WHERE key = ?').get(k))
const seenAdd = (keys) => { const s = open().prepare('INSERT OR IGNORE INTO seen (key) VALUES (?)'); tx(() => { for (const k of keys) s.run(k) }) }
const seenAll = () => open().prepare('SELECT key FROM seen ORDER BY rowid').all().map((r) => r.key)

module.exports = { StoreError, STATUSES, list, get, add, update, remove, restore, seenHas, seenAdd, seenAll }
