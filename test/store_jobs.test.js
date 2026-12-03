// node --test test/store_jobs.test.js   (jobs and the keys of every job ever seen, on a throwaway folder)
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

process.env.JOBHUNT_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'jh-jobs-'))
const { close } = require('../store/db.js')
const jobs = require('../store/jobs.js')
test.after(() => { close(); fs.rmSync(process.env.JOBHUNT_DATA, { recursive: true, force: true }) })

test('a job reads back exactly as written, unknown fields included', () => {
  const j = { id: 'acme-engineer', title: 'Engineer', company: 'Acme', url: 'https://acme.example/jobs/1', status: 'recommended', fit: 7, scoredBy: 'rules',
    matches: ['a'], gaps: [], notes: '', legit: 'ok', tz: 'UTC+1', claims: [{ text: 'x', ok: false }] }
  const odd = { id: 'odd', title: 'Odd', company: 'Odd Co', status: 'skipped', fit: null, salary: 0, gaps: 'none listed' } // wrong types survive too
  jobs.restore([j, odd])
  assert.deepEqual(jobs.get('acme-engineer'), j)
  assert.deepEqual(jobs.get('odd'), odd)
  assert.deepEqual(jobs.list().map((x) => x.id), ['acme-engineer', 'odd'])
  assert.deepEqual(jobs.list({ status: 'skipped' }).map((x) => x.id), ['odd'])
  jobs.remove(['acme-engineer', 'odd'])
})

test('the same posting is not added twice, and a cleaned one does not come back', () => {
  const a = jobs.add({ title: 'Platform Engineer', company: 'Globex', url: 'https://globex.example/jobs/1' })
  assert.deepEqual(a, { id: 'globex-platform-engineer', existed: false, seen: false })
  assert.deepEqual(jobs.add({ title: 'platform engineer', company: 'GLOBEX, Inc.' }), { id: a.id, existed: true, seen: false })
  const gone = jobs.remove([a.id])
  assert.equal(gone.length, 1)
  assert.equal(jobs.get(a.id), null)
  assert.deepEqual(jobs.add({ title: 'Platform Engineer', company: 'Globex' }), { id: null, existed: false, seen: true })
  assert.equal(jobs.add({ title: 'Platform Engineer', company: 'Globex' }, { asked: true }).id, 'globex-platform-engineer')
})

test('two different jobs with the same slug get different ids', () => {
  jobs.restore([{ id: 'initech-analyst', title: 'Something else', company: 'Other', status: 'recommended' }])
  assert.equal(jobs.add({ title: 'Analyst', company: 'Initech' }).id, 'initech-analyst-2')
})

test('no job can take the id of the master resume folder', () => {
  assert.equal(jobs.add({ title: '-', company: 'Master' }).id, 'master-2') // "master" would point its documents at your master resume
})

test('a job needs a title, a company and a real link', () => {
  assert.throws(() => jobs.add({ title: '', company: 'Acme' }), /needs a title and a company/)
  assert.throws(() => jobs.add({ title: 'X', company: 'Acme', url: 'javascript:alert(1)' }), /link must start with http/)
})

test('bad updates are refused in plain words', () => {
  const { id } = jobs.add({ title: 'Nurse', company: 'Clinic' })
  assert.throws(() => jobs.update('x', { status: 'applied' }), /No job with id x/)
  assert.throws(() => jobs.update(id, { status: 'done' }), /status must be one of/)
  assert.throws(() => jobs.update(id, { fit: 11 }), /fit must be a number from 0 to 10/)
  assert.throws(() => jobs.update(id, { id: 'other' }), /id cannot be changed/)
  assert.throws(() => jobs.update(id, { gaps: 'none' }), /gaps must be a list/)
  assert.throws(() => jobs.update(id, { 'bad key!': 1 }), /not a field/)
  assert.ok(jobs.StoreError && (() => { try { jobs.update(id, { fit: 'x' }) } catch (e) { return e instanceof jobs.StoreError } })())
  const j = jobs.update(id, { status: 'ready', fit: 8, gaps: ['No ICU experience'], legit: 'Company site' })
  assert.deepEqual([j.status, j.fit, j.gaps, j.legit], ['ready', 8, ['No ICU experience'], 'Company site'])
})

test('list leaves the heavy fields out, get full includes them', () => {
  const { id } = jobs.add({ title: 'Teacher', company: 'School', description: 'Teach maths' })
  jobs.update(id, { keywords: ['maths'], changes: [{ section: 'Summary', change: 'c', why: 'w' }] })
  const listed = jobs.list().find((j) => j.id === id)
  assert.ok(!('description' in listed) && !('keywords' in listed) && !('changes' in listed))
  assert.ok(!('description' in jobs.get(id)))
  const full = jobs.get(id, { full: true })
  assert.deepEqual([full.description, full.keywords, full.changes.length], ['Teach maths', ['maths'], 1])
})

test('seen keys are remembered', () => {
  jobs.seenAdd(['job:a|b'])
  assert.ok(jobs.seenHas(['job:x|y', 'job:a|b']) && !jobs.seenHas(['job:x|y']))
  assert.ok(jobs.seenAll().includes('job:a|b'))
})

// ---- a read that says a job is not for the person sets it aside
const fresh = (id, extra = {}) => jobs.add({ title: `Role ${id}`, company: `Co ${id}`, url: `https://co.example/jobs/${id}`, status: 'recommended', fit: 6, scoredBy: 'keywords', ...extra }).id
const history = require('../store/log.js').history

test('an AI score of 3 or less moves a recommended job out, and keeps the reason', () => {
  const id = fresh('aside-ai')
  const j = jobs.update(id, { fit: 1, scoredBy: 'ai', verdict: 'Not a match: the role is hybrid in New York City.' })
  assert.deepEqual([j.status, j.notFit], ['skipped', 'Not a match: the role is hybrid in New York City.'])
  assert.equal(jobs.list().find((x) => x.id === id).notFit, j.notFit) // the page reads it from the short list
  assert.ok(history.recent().some((h) => h.jobId === id && /set aside: Not a match: the role is hybrid/.test(h.text)))
  // a later AI read that finds it a fit puts it back
  const back = jobs.update(id, { fit: 7, scoredBy: 'ai', verdict: 'Strong match.' })
  assert.deepEqual([back.status, back.notFit], ['recommended', ''])
})

test('the script check sets a job aside only when it names why you cannot apply, never for a weak guess', () => {
  const weak = jobs.update(fresh('aside-weak'), { fit: 2, scoredBy: 'rules', verdict: 'Weak fit, roughly: the posting lists no clear requirements.', notFit: '' })
  assert.deepEqual([weak.status, weak.notFit], ['recommended', ''])
  const id = fresh('aside-rules')
  const out = jobs.update(id, { fit: 1, scoredBy: 'rules', verdict: 'Not open to you: US-Based.', notFit: 'Not open to you: US-Based.' })
  assert.deepEqual([out.status, out.notFit], ['skipped', 'Not open to you: US-Based.'])
  const again = jobs.update(id, { fit: 6, scoredBy: 'rules', verdict: 'Worth a try.', notFit: '' }) // a re-check that finds no limit
  assert.deepEqual([again.status, again.notFit], ['recommended', ''])
})

test('your own choice wins: putting a job back clears the reason, and a job you skipped or applied to stays where you put it', () => {
  const id = fresh('aside-mine')
  jobs.update(id, { fit: 1, scoredBy: 'ai', verdict: 'Not a match: on-site in Berlin.' })
  const back = jobs.update(id, { status: 'recommended' })
  assert.deepEqual([back.status, back.notFit], ['recommended', ''])
  assert.equal(jobs.update(id, { notes: 'asked a friend there' }).status, 'recommended') // an unrelated edit does not set it aside again
  jobs.update(id, { fit: 1, scoredBy: 'ai', verdict: 'Not a match: on-site in Berlin.' })
  assert.deepEqual([jobs.update(id, { status: 'applied' }).notFit, jobs.get(id).status], ['', 'applied']) // applied anyway: no longer listed as not a fit
  const skipped = fresh('aside-skipped', { status: 'skipped' })
  assert.equal(jobs.update(skipped, { fit: 8, scoredBy: 'ai', verdict: 'Strong match.' }).status, 'skipped') // you skipped it yourself
  const applied = fresh('aside-applied', { status: 'applied' })
  const a = jobs.update(applied, { fit: 2, scoredBy: 'ai', verdict: 'Weak match.' })
  assert.deepEqual([a.status, a.notFit ?? ''], ['applied', ''])
})

test('a job link can only be changed to a web address', () => {
  const { id } = jobs.add({ title: 'Engineer', company: 'Linkco', url: 'https://linkco.example/jobs/eng/1' })
  assert.throws(() => jobs.update(id, { url: 'javascript:alert(1)' }), /must start with http/)
  assert.equal(jobs.update(id, { url: 'https://linkco.example/jobs/eng/2' }).url, 'https://linkco.example/jobs/eng/2')
})
