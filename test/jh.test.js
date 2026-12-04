// node --test test/jh.test.js   (the agent tool, run as a command on a throwaway folder)
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'jh-tool-'))
test.after(() => fs.rmSync(DATA, { recursive: true, force: true }))
const run = (args) => {
  const r = spawnSync('node', [path.join(__dirname, '../tools/jh.js'), ...args], { env: { ...process.env, JOBHUNT_DATA: DATA }, encoding: 'utf8' })
  return { status: r.status, stderr: r.stderr.trim(), out: (() => { try { return JSON.parse(r.stdout) } catch { return r.stdout.trim() } })() }
}
const file = (name, body) => { const f = path.join(DATA, name); fs.writeFileSync(f, typeof body === 'string' ? body : JSON.stringify(body)); return f }

test('job-add adds a job, then refuses a duplicate and says which job it is', () => {
  const a = run(['job-add', file('a.json', { title: 'Staff Nurse', company: 'City Clinic', url: 'https://clinic.example/jobs/9', fit: 6, verdict: 'Looks fine' })])
  assert.deepEqual([a.status, a.out], [0, { id: 'city-clinic-staff-nurse', existed: false, seen: false }])
  const b = run(['job-add', file('b.json', { title: 'staff nurse', company: 'City Clinic Ltd' })])
  assert.deepEqual(b.out, { id: 'city-clinic-staff-nurse', existed: true, seen: false })
  const j = run(['job', 'city-clinic-staff-nurse'])
  assert.deepEqual([j.out.title, j.out.status, j.out.fit], ['Staff Nurse', 'recommended', 6])
  assert.match(j.out.found, /^\d{4}-\d{2}-\d{2}$/)
  assert.equal(run(['jobs']).out.length, 1)
  assert.equal(run(['jobs', '--status', 'applied']).out.length, 0)
})

test('job-update changes a job, and a bad status exits 1 with the reason', () => {
  const ok = run(['job-update', 'city-clinic-staff-nurse', file('u.json', { status: 'ready', keywords: ['triage'] })])
  assert.deepEqual([ok.status, ok.out.status], [0, 'ready'])
  assert.deepEqual(run(['job', 'city-clinic-staff-nurse']).out.keywords, ['triage'])
  const bad = run(['job-update', 'city-clinic-staff-nurse', file('u2.json', { status: 'done' })])
  assert.equal(bad.status, 1)
  assert.match(bad.stderr, /status must be one of/)
  assert.equal(run(['job', 'nope']).status, 1)
})

test('there is no delete command', () => {
  const r = run(['job-delete', 'city-clinic-staff-nurse'])
  assert.equal(r.status, 1)
  assert.match(r.stderr, /Unknown command/)
  assert.equal(run(['job', 'city-clinic-staff-nurse']).status, 0)
})

test('a file that is not JSON is refused and nothing changes', () => {
  const r = run(['job-update', 'city-clinic-staff-nurse', file('bad.json', '{ status: ')])
  assert.equal(r.status, 1)
  assert.match(r.stderr, /not valid JSON/)
  assert.equal(run(['job', 'city-clinic-staff-nurse']).out.status, 'ready')
  assert.match(run(['job-update', 'city-clinic-staff-nurse', path.join(DATA, 'missing.json')]).stderr, /Cannot read/)
})

test('setting-save and doc-save refuse names the agent may not touch', () => {
  assert.equal(run(['setting-save', 'ai', file('s.json', { agent: 'x' })]).status, 1)
  assert.equal(run(['setting-save', 'vocabulary', file('v.json', ['Triage', 'ICU'])]).status, 0)
  assert.equal(run(['doc-save', 'secrets', file('d.txt', 'x')]).status, 1)
  assert.equal(run(['doc-save', 'preferences', file('p.md', 'Remote only')]).status, 0)
})

test('setting-save checks the shape of what it is given, so a wrong one can never break the dashboard', () => {
  const save = (key, value) => run(['setting-save', key, file('set.json', value)])
  for (const bad of [{ vocabulary: ['Triage'] }, 'Triage', [1, null], ['ok', { x: 1 }]]) assert.equal(save('vocabulary', bad).status, 1, JSON.stringify(bad))
  assert.match(save('vocabulary', { vocabulary: [] }).stderr, /vocabulary must be a list of words/)
  assert.equal(save('vocabulary', ['Triage', '  ICU  ', 'triage', '']).status, 0)
  for (const bad of [{ categories: [] }, [{ key: 'icu' }], [{ key: 'icu', label: 'ICU', pattern: '(' }], [{ key: 'Bad Key', label: 'x', pattern: 'x' }], ['icu']]) assert.equal(save('categories', bad).status, 1, JSON.stringify(bad))
  assert.match(save('categories', [{ key: 'icu', label: 'ICU', pattern: '(' }]).stderr, /pattern of category "icu" is not a valid rule/)
  assert.equal(save('categories', [{ key: 'icu', label: 'Critical care', pattern: 'icu|critical care' }, { key: 'other', label: 'Other', pattern: '' }]).status, 0)
  for (const bad of [{ customSources: [] }, [{ about: 'no name' }], ['Jobberman'], [{ name: 'X', cost: 'cheap' }]]) assert.equal(save('customSources', bad).status, 1, JSON.stringify(bad))
  assert.equal(save('customSources', [{ name: 'Lagos Jobs', about: 'A local board.', cost: 'free', costNote: 'Free to apply.' }]).status, 0)
  const c = run(['context']).out
  assert.deepEqual(c.customSources, [{ name: 'Lagos Jobs', about: 'A local board.', cost: 'free', costNote: 'Free to apply.' }])
})

test('profile-save writes the profile and context returns everything about the person', () => {
  assert.equal(run(['profile-save', file('p.json', { fields: [{ label: 'Name', value: 'Ada Example' }], search: [{ titleInclude: ['nurse'] }] })]).status, 0)
  const c = run(['context']).out
  assert.equal(c.profile.fields[0].value, 'Ada Example')
  assert.deepEqual(c.search, { titleInclude: ['nurse'] })
  assert.equal(c.docs.preferences, 'Remote only')
  assert.deepEqual([c.github, c.sourcesOff, c.customSources.length], [null, [], 1])
  assert.equal(c.masterResume, path.join(DATA, 'master', 'resume.md'))
  assert.equal(c.scratch, path.join(DATA, 'tmp')) // where the agent writes the JSON files it passes back
  assert.ok(fs.existsSync(c.scratch))
  assert.equal(c.name, 'Ada Example')
})

test('app-dir makes the folder with a copy of the master resume, for a known job only', () => {
  fs.writeFileSync(path.join(DATA, 'master', 'resume.md'), '# Ada Example\n')
  const r = run(['app-dir', 'city-clinic-staff-nurse'])
  assert.equal(r.status, 0)
  assert.equal(fs.readFileSync(path.join(r.out, 'resume.md'), 'utf8'), '# Ada Example\n')
  fs.writeFileSync(path.join(r.out, 'resume.md'), '# Tailored\n')
  run(['app-dir', 'city-clinic-staff-nurse'])
  assert.equal(fs.readFileSync(path.join(r.out, 'resume.md'), 'utf8'), '# Tailored\n') // never overwritten
  assert.equal(run(['app-dir', 'no-such-job']).status, 1)
  assert.equal(run(['app-dir', '../../etc']).status, 1)
})

test('ats reads a job\'s keywords by script and says which the master resume has and lacks', () => {
  assert.equal(run(['ats', 'city-clinic-staff-nurse']).out.keywords.length, 0) // no posting text saved yet: it says so instead of guessing
  run(['job-update', 'city-clinic-staff-nurse', file('d.json', { description: '# Staff Nurse\nCity Clinic\nRequirements\n- Active RN licence with BLS and ACLS certification\n- Two years charting in Epic' })])
  fs.mkdirSync(path.join(DATA, 'master'), { recursive: true })
  fs.writeFileSync(path.join(DATA, 'master', 'resume.md'), '# Ada\n## Skills\n- RN, BLS\n')
  const r = run(['ats', 'city-clinic-staff-nurse']).out
  assert.deepEqual(r.keywords, ['RN', 'BLS', 'ACLS', 'Epic'])
  assert.deepEqual(r.masterResume, { percent: 50, have: ['RN', 'BLS'], missing: ['ACLS', 'Epic'] })
  assert.equal(run(['ats', 'no-such-job']).status, 1)
})
