// node --test test/fetch_jobs.test.js
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

process.env.JOBHUNT_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'jh-fetch-'))
const store = require('../store')
const fetchJobs = require('../tools/fetch_jobs.js')
const SOURCES_AS_WRITTEN = Object.fromEntries(Object.entries(fetchJobs.SOURCES).map(([k, fn]) => [k, String(fn)])) // before the tests below replace them
const { keysOf, RESTRICTED, placeIn, blockedSite, boardsFor, SOURCES } = fetchJobs
test.after(() => { store.close(); fs.rmSync(process.env.JOBHUNT_DATA, { recursive: true, force: true }) })

test('the same posting spelled differently has the same key', () => {
  const a = keysOf({ company: 'Fluence International, Inc.', title: 'Senior Software Engineer - Backend', url: 'https://remotive.com/remote-jobs/x/123?utm=a' })
  const b = keysOf({ company: 'fluence international', title: 'Senior Software Engineer, Backend', url: 'https://www.remotive.com/remote-jobs/x/123/' })
  assert.deepEqual(a, b)
  assert.notDeepEqual(keysOf({ company: 'Acme', title: 'Senior Engineer' }), keysOf({ company: 'Acme', title: 'Staff Engineer' }))
  assert.deepEqual(keysOf({ company: 'Alpaca', title: 'X', url: 'https://boards.greenhouse.io/alpaca' }), ['job:alpaca|x']) // a board page is not a job link
})

test('location limits written in the posting are caught', () => {
  const hit = (t) => RESTRICTED.some((r) => r.test(t))
  assert.ok(hit('Must be authorized to work in the United States'))
  assert.ok(!hit('Work from anywhere in the world'))
})

test('a place in the title is read as the location, and blocked sites match their subdomains', () => {
  assert.equal(placeIn('Solutions Engineer (Americas)'), 'Americas')
  assert.equal(placeIn('Senior Engineer (Rust, Solana)'), '')
  assert.equal(blockedSite('https://app.alignerr.com/signin?job=1', ['alignerr.com']), 'alignerr.com')
  assert.equal(blockedSite('https://notalignerr.com/jobs/1', ['alignerr.com']), '')
})

test('a watched company is tried on each job board system, and a pasted board link is used as it is', () => {
  assert.deepEqual(boardsFor('Offchain Labs').map(([a, s]) => `${a}:${s}`), ['ashby:offchainlabs', 'ashby:offchain-labs', 'greenhouse:offchainlabs', 'greenhouse:offchain-labs', 'lever:offchainlabs', 'lever:offchain-labs'])
  assert.deepEqual(boardsFor('https://jobs.ashbyhq.com/phantom'), [['ashby', 'phantom']])
})

// ---- the fetch itself, with every source replaced so nothing touches the network
const quiet = async (fn) => { const log = console.log, lines = []; console.log = (...a) => lines.push(a.join(' ')); try { await fn() } finally { console.log = log } return lines.join('\n') }
const only = (listings) => { for (const k of Object.keys(SOURCES)) SOURCES[k] = async () => []; SOURCES['Company boards'] = async () => listings }
const today = new Date().toISOString().slice(0, 10)
const nurse = { title: 'Remote Triage Nurse', company: 'City Clinic', url: 'https://clinic.example/jobs/9', posted: today, location: 'Worldwide', salary: '', description: 'Triage patients by phone. IV therapy and charting.' }

test('the scripts can be loaded on an empty database, and a fetch with no profile adds nothing', async () => {
  require('../tools/score_jobs.js'); require('../tools/github_sync.js')
  only([nurse])
  await quiet(() => fetchJobs.main({ dry: false }))
  assert.deepEqual(store.jobs.list(), []) // no target titles yet, so nothing is a match
})

test('a fetch adds what matches the profile, keeps the posting text and the per-source counts, and never adds it twice', async () => {
  store.profile.write({ search: [{ titleInclude: ['nurse'], locationsOk: ['worldwide'], minScore: '3' }], skills: [{ group: 'Clinical', items: ['Triage', 'IV therapy'] }] })
  only([nurse, { ...nurse, title: 'Sales Lead', url: 'https://clinic.example/jobs/10' }])
  const dry = await quiet(() => fetchJobs.main({ dry: true }))
  assert.match(dry, /Would add 1 new job/)
  assert.deepEqual(store.jobs.list(), [])
  await quiet(() => fetchJobs.main({ dry: false }))
  const [j] = store.jobs.list()
  assert.deepEqual([j.id, j.title, j.status, j.scoredBy, j.source, j.matches], ['city-clinic-remote-triage-nurse', 'Remote Triage Nurse', 'recommended', 'keywords', 'Company boards', ['Triage', 'IV therapy']])
  assert.match(store.jobs.get(j.id, { full: true }).description, /Triage patients by phone/)
  assert.deepEqual(store.settings.get('sourceStats').sources['Company boards'], { read: 2, kept: 1, added: 1 })
  const again = await quiet(() => fetchJobs.main({ dry: false }))
  assert.match(again, /Added 0 new jobs/)
  assert.equal(store.jobs.list().length, 1)
})

test('the built-in job sites serve everyone: none names a country, and every feed asks for all kinds of work', () => {
  // a site for one country belongs in a person's own sources, never in the built-in list
  const COUNTRY = /\b(argentina|australia|bangladesh|brazil|canada|egypt|france|germany|india|indonesia|kenya|mexico|nigeria|pakistan|philippines|poland|spain|turkey|ukraine|vietnam)\b|\.(ar|au|bd|br|ca|eg|fr|de|in|id|ke|mx|ng|pk|ph|pl|es|tr|ua|vn)\b/i
  for (const [name, [, , about, cost]] of Object.entries(fetchJobs.SOURCE_INFO)) assert.doesNotMatch(`${name} ${about} ${cost}`, COUNTRY, name)
  for (const [name, read] of Object.entries(SOURCES_AS_WRITTEN)) assert.doesNotMatch(read, /category=software|industry=dev|programming-jobs/, name)
})

test('a job outside software passes the title filter when the profile asks for it', () => {
  store.profile.write({ search: [{ titleInclude: ['nurse'], locationsOk: ['worldwide'] }] })
  const listing = (title) => ({ title, company: 'City Clinic', url: 'https://clinic.example/jobs/1', posted: today, location: 'Worldwide', description: 'Care for patients by phone.', source: 'Remotive' })
  assert.equal(fetchJobs.reject(listing('Registered Nurse (Remote)')), '')
  assert.equal(fetchJobs.reject(listing('Backend Engineer')), 'title not a match')
})

test('a limit that names a place you can work from is no limit for you', () => {
  const listing = (extra) => ({ title: 'Registered Nurse', company: 'City Clinic', url: 'https://clinic.example/jobs/2', posted: today, location: 'United States', description: 'Care for patients.', source: 'Remotive', ...extra })
  store.profile.write({ search: [{ titleInclude: ['nurse'], locationsOk: ['united states', 'us'] }] })
  assert.equal(fetchJobs.reject(listing({ description: 'You must be authorized to work in the United States. This role is US-only.' })), '')
  assert.equal(fetchJobs.reject(listing({ description: 'We are unable to offer visa sponsorship.' })), '') // the job is where you are, so you need none
  assert.equal(fetchJobs.reject(listing({ location: 'Canada' })), 'location excludes you')
  assert.equal(fetchJobs.reject(listing({ location: '', description: 'Applicants must be based in Canada.' })), 'posting text limits who can apply')
  assert.equal(fetchJobs.reject(listing({ location: '', description: 'We are unable to offer visa sponsorship.' })), 'posting text limits who can apply') // nothing says it is where you are
  // someone elsewhere is still told
  store.profile.write({ search: [{ titleInclude: ['nurse'], locationsOk: ['nigeria', 'worldwide'] }] })
  assert.equal(fetchJobs.reject(listing({ location: 'Worldwide', description: 'You must be authorized to work in the United States.' })), 'posting text limits who can apply')
  // with no places set, no location is ruled out
  store.profile.write({ search: [{ titleInclude: ['nurse'], locationsOk: [] }] })
  assert.equal(fetchJobs.reject(listing({ location: 'Anywhere in the World' })), '')
  assert.equal(fetchJobs.mine('Remote in the U.S.', ['usa']), true) // one place, several spellings
  assert.equal(fetchJobs.mine('must be based in the UK', ['united kingdom']), true)
  assert.equal(fetchJobs.mine('focus on customers', ['us']), false) // "us" inside a word is not the country
})

test('with no target titles the fetch reads nothing and says what to set', async () => {
  store.profile.write({ search: [{ titleInclude: [] }] })
  let read = false
  for (const k of Object.keys(SOURCES)) SOURCES[k] = async () => { read = true; return [] }
  const out = await quiet(() => fetchJobs.main({ dry: false }))
  assert.match(out, /Set the job titles you want on Profile > Search first/)
  assert.equal(read, false)
})

test('a source that is switched off is not read', async () => {
  store.settings.set('sourcesOff', ['Company boards'])
  let read = false
  for (const k of Object.keys(SOURCES)) SOURCES[k] = async () => []
  SOURCES['Company boards'] = async () => { read = true; return [] }
  await quiet(() => fetchJobs.main({ dry: true }))
  assert.equal(read, false)
  store.settings.set('sourcesOff', [])
})

test('office or hybrid work is caught in the location, the title and the posting text; a posting that also offers remote work is not', () => {
  const { office } = fetchJobs
  assert.ok(office({ title: 'Software Engineer', location: 'Hybrid in New York City' }))
  assert.ok(office({ title: 'Software Engineer (On-site)', location: '' }))
  assert.ok(office({ title: 'Engineer', location: '' }, '**Location:** Hybrid in NYC\nWhat you will do'))
  assert.ok(office({ title: 'Engineer', location: '' }, 'We work hybrid, three days a week in the office.'))
  assert.ok(office({ title: 'Engineer', location: '' }, 'This role is on-site in London.'))
  assert.equal(office({ title: 'Engineer', location: 'Remote or on-site in Warsaw' }), '')
  assert.equal(office({ title: 'Engineer', location: 'Worldwide' }, 'After the take-home, you will meet us on-site to whiteboard a system design problem.'), '') // an interview step, not the job
  assert.equal(office({ title: 'Remote Engineer', location: '' }, 'Optional on-site days at our Lisbon office.'), '')
  assert.equal(office({ title: 'Engineer', location: '' }, 'Location: Remote or hybrid in Paris'), '')
})

test('the Crypto Currency Jobs summary says where the job is, and that is read', () => {
  const { summaryPlace } = fetchJobs, s = (tail) => `Acme is looking to hire an Engineer to join their team. This is a full-time position${tail}`
  assert.equal(summaryPlace(s(' that is 100% remote with no geographical restrictions. Work remotely from anywhere.')), 'Worldwide')
  assert.equal(summaryPlace(s(' that is based in New York NY.')), 'On-site in New York NY')
  assert.equal(summaryPlace(s(' that can be based in Miami, or San Francisco.')), 'On-site in Miami, or San Francisco')
  assert.equal(summaryPlace(s(' that can be done remotely anywhere in the United States, or Canada.')), 'Remote in the United States, or Canada')
  assert.equal(summaryPlace(s(' that is remote or can be based in Dubai.')), 'Remote or on-site in Dubai')
  assert.equal(summaryPlace(s(' that can be done remotely anywhere in Europe or on-site in Warsaw.')), 'Remote in Europe or on-site in Warsaw')
  assert.equal(summaryPlace(s('')), '')
})

test('someone who searches for remote work is not shown an office job; someone open to office work is', () => {
  const { reject } = fetchJobs
  const j = { title: 'Staff Nurse', company: 'City Clinic', url: 'https://clinic.example/jobs/77', posted: new Date().toISOString().slice(0, 10), source: 'Crypto Currency Jobs', description: 'City Clinic is looking to hire a Staff Nurse.' }
  store.profile.write({ search: [{ titleInclude: ['nurse'], locationsOk: [] }] }) // remote unless you said otherwise
  assert.equal(reject({ ...j, location: 'On-site in New York NY' }), 'office or hybrid work, and you search for remote work')
  assert.equal(reject({ ...j, location: 'Worldwide', description: 'Location: Hybrid in NYC' }), 'office or hybrid work, and you search for remote work')
  assert.equal(reject({ ...j, location: 'Worldwide' }), '')
  store.profile.write({ search: [{ titleInclude: ['nurse'], locationsOk: [], workType: 'either' }] })
  assert.equal(reject({ ...j, location: 'On-site in New York NY' }), '')
})

test('a title states its level the way LinkedIn and Indeed sort jobs, and most titles state none', () => {
  const { levelOf } = fetchJobs
  const at = (t) => levelOf(t)
  assert.deepEqual(['Software Engineering Intern', 'Junior Backend Developer', 'Associate Engineer', 'Graduate Software Engineer', 'Software Engineer I', 'Software Engineer II', 'Backend Engineer',
    'Senior Backend Engineer', 'Sr. Engineer', 'Software Engineer III', 'Staff Engineer', 'Senior Staff Engineer', 'Principal Engineer', 'Lead Engineer', 'Engineering Manager', 'Head of Platform', 'Founding Engineer', 'Internal Tools Engineer'].map(at),
  ['intern', 'junior', 'junior', 'junior', 'junior', 'unstated', 'unstated', 'senior', 'senior', 'senior', 'staff', 'staff', 'staff', 'lead', 'lead', 'lead', 'founding', 'unstated'])
})

test('a posting states its job type in a few known ways, and a smart contract is not a contract', () => {
  const { typesOf } = fetchJobs
  const t = (title, text = '') => typesOf({ title, description: text })
  assert.deepEqual(t('Backend Engineer', 'Acme is looking to hire a Backend Engineer. This is a full-time position that is based in Paris.'), ['fulltime'])
  assert.deepEqual(t('Backend Engineer (Contract)'), ['contract'])
  assert.deepEqual(t('Backend Engineer', 'This is a 6-month contract with a possible extension.'), ['contract'])
  assert.deepEqual(t('Backend Engineer', 'Employment type: Part-time'), ['parttime'])
  assert.deepEqual(t('Freelance Rust Developer'), ['contract'])
  assert.deepEqual(t('Software Engineering Intern'), ['internship'])
  assert.deepEqual(t('Backend Engineer', 'Full-time or contract, your choice.'), ['fulltime', 'contract'])
  assert.deepEqual(t('Smart Contract Engineer', 'You will write and audit smart contracts. Review each contract before launch.'), []) // the thing you build, not how you are hired
  assert.deepEqual(t('Backend Engineer', 'We build tools for teams.'), [])
})

test('the level and job type you ask for are kept; a posting that states neither is kept too', () => {
  const { reject } = fetchJobs
  const j = (title, description = 'City Clinic is hiring.') => ({ title, company: 'City Clinic', url: 'https://clinic.example/jobs/88', posted: new Date().toISOString().slice(0, 10), source: 'Remotive', location: 'Worldwide', description })
  store.profile.write({ search: [{ titleInclude: ['nurse'], locationsOk: [], levels: ['Senior', 'staff', 'nonsense'], jobTypes: ['fulltime'] }] })
  assert.equal(reject(j('Senior Nurse')), '')
  assert.equal(reject(j('Nurse')), '') // no level in the title: it could be yours
  assert.equal(reject(j('Junior Nurse')), 'a level you did not ask for')
  assert.equal(reject(j('Nurse Manager')), 'a level you did not ask for')
  assert.equal(reject(j('Senior Nurse (Contract)')), 'a job type you did not ask for')
  assert.equal(reject(j('Senior Nurse', 'Full-time or contract, your choice.')), '')
  store.profile.write({ search: [{ titleInclude: ['nurse'], locationsOk: [] }] }) // nothing picked: everything is kept
  assert.deepEqual([reject(j('Junior Nurse')), reject(j('Nurse (Contract)'))], ['', ''])
})

test('pay is read from what a posting states, as yearly US dollars, and only when it can be trusted', () => {
  const { payOf } = fetchJobs
  assert.deepEqual(['$120k - $160k', 'USD 90,000 to 110,000 per year', '$50/hour', '$8,000 per month', 'EUR 60,000 per year', '', 'Competitive, 100% health cover'].map(payOf),
    [[120000, 160000], [90000, 110000], [104000, 104000], [96000, 96000], null, null, null])
})

test('a posting that states pay below your floor is dropped; one that states none, or another currency, is kept', () => {
  const { reject } = fetchJobs
  const j = (salary) => ({ title: 'Staff Nurse', company: 'City Clinic', url: 'https://clinic.example/jobs/90', posted: new Date().toISOString().slice(0, 10), source: 'Remotive', location: 'Worldwide', description: 'City Clinic is hiring.', salary })
  store.profile.write({ search: [{ titleInclude: ['nurse'], locationsOk: [], minSalary: '100000' }] })
  assert.deepEqual(['$60k - $80k', '$90k - $120k', '', 'EUR 40,000 per year', '$30/hour'].map((s) => reject(j(s))), ['pays less than you asked for', '', '', '', 'pays less than you asked for'])
  store.profile.write({ search: [{ titleInclude: ['nurse'], locationsOk: [] }] })
  assert.equal(reject(j('$60k - $80k')), '') // no floor set
})

test('character codes in a feed are read, not dropped', () => {
  assert.equal(fetchJobs.text('<b>R&amp;D Engineer</b>, Men&#39;s Health &#x2013; caf&eacute; &lt;AI&gt;'), "R&D Engineer , Men's Health \u2013 caf <AI>")
})
