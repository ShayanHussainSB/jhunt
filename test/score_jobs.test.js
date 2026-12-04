// node --test test/score_jobs.test.js   (offline: fixed postings and a fixed profile, no network)
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

process.env.JOBHUNT_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'jh-score-'))
const store = require('../store')
const scoreJobs = require('../tools/score_jobs.js')
const { analyze, sections, lines } = scoreJobs
test.after(() => { store.close(); fs.rmSync(process.env.JOBHUNT_DATA, { recursive: true, force: true }) })

const ev = { // what "you" have done: shown in work, or only listed
  where: [['Initech', 'built nestjs services in typescript with postgresql, redis and bullmq; aws deployments with prometheus monitoring'], ['ratewall', 'rust and typescript rate limiter']],
  listed: ['TypeScript', 'Rust', 'PostgreSQL', 'Redis', 'Kubernetes', 'AWS'], years: 6, vocabulary: require('../tools/presets/software.json').vocabulary, resume: 'typescript postgresql redis', projects: ['ratewall'],
}
const job = { title: 'Senior Backend Engineer', company: 'Acme', url: 'https://example.com/job', source: 'Test' }
const post = (body) => body.trim().split('\n').map((l) => l.trim())

test('scores required items against shown work, and names the gaps', () => {
  const r = analyze(post(`
    Requirements
    - 5+ years of backend experience
    - Strong proficiency in Rust and TypeScript
    - Production experience with Postgres and Redis
    - Experience with Firecracker or Deno
    - Kubernetes in production
    Benefits
    - Free lunch`), job, ev)
  assert.ok(r.fit >= 5 && r.fit <= 7, `fit ${r.fit}`)
  assert.ok(r.gaps.some((g) => /Firecracker|Deno/.test(g)))
  assert.ok(r.gaps.some((g) => /Kubernetes only listed/.test(g)), 'a skill that is only listed is a half match')
  assert.ok(r.tips.some((t) => /spelling: Postgres/.test(t)))
})

test('a location rule makes it 1', () => {
  const r = analyze(post(`
    Requirements
    - TypeScript and Postgres
    - AWS
    - Redis
    This position is fully remote and can be based in the US or Canada.`), job, ev)
  assert.equal(r.fit, 1)
  assert.match(r.verdict, /Not open to you/)
})

test('a closed posting says so', () => {
  assert.match(analyze(['We are no longer reviewing applications submitted through this page.'], job, ev).verdict, /^Closed/)
})

test("a take-home brief's requirements are not the job's", () => {
  const sec = sections(post(`
    What we're looking for
    - TypeScript
    Take-home assignment
    Requirements
    - Use Convex and Clerk`))
  assert.deepEqual(sec.need, ['TypeScript'])
})

test('HTML postings keep their list structure', () => {
  assert.deepEqual(lines('&lt;ul&gt;&lt;li&gt;&lt;p&gt;Rust&lt;/p&gt;&lt;/li&gt;&lt;/ul&gt;'), ['- Rust'])
})

test('a Brazil-only or non-English posting is flagged', () => {
  assert.equal(analyze(['Requisitos', '- TypeScript', '- Postgres', '- Redis', 'Você pode trabalhar de qualquer lugar do Brasil.'], job, ev).fit, 1)
  const pt = analyze(['Requisitos', '- Experiência com TypeScript para a nossa equipe', '- Conhecimento de Postgres com você', '- Redis para os dados da vaga'], job, ev)
  assert.ok(pt.gaps.some((g) => /not in English/.test(g)), pt.gaps.join(' / '))
})

test('what you have done is read from the database, and the saved word list names a gap', async () => {
  store.profile.write({ fields: [{ label: 'Years of experience', value: '4 years' }], skills: [{ group: 'Clinical', items: ['Triage', 'Charting'] }],
    experience: [{ company: 'St Mary Hospital', summary: 'Phone triage on the night shift', bullets: ['Triage for 40 callers a night'] }] })
  store.docs.set('preferences', '- Employment type: full-time or contract')
  store.settings.set('vocabulary', ['Epic', 'ICU'])
  fs.writeFileSync(path.join(store.masterDir(), 'resume.md'), '# Ada Example\nTriage nurse\n')
  const mine = scoreJobs.evidence()
  assert.deepEqual([mine.years, mine.contractOk, mine.listed, mine.vocabulary], [4, true, ['Triage', 'Charting'], ['Epic', 'ICU']])
  assert.ok(mine.where.some(([label, text]) => label === 'St Mary Hospital' && text.includes('night shift')) && mine.resume.includes('triage nurse'))

  const { id } = store.jobs.add({ title: 'Triage Nurse', company: 'City Clinic', url: 'https://clinic.example/jobs/9', scoredBy: 'keywords', fit: 5,
    description: '# Triage Nurse\nRequirements\n- Triage experience\n- Experience with Epic\n' })
  const log = console.log; console.log = () => {}
  try { await scoreJobs.main([]) } finally { console.log = log }
  const j = store.jobs.get(id)
  assert.equal(j.scoredBy, 'rules')
  assert.ok(j.matches.some((m) => /^Triage/.test(m)), JSON.stringify(j.matches))
  assert.ok(j.gaps.some((g) => /Epic/.test(g)), JSON.stringify(j.gaps))
})

test('someone who lives where the job is, and wants office work, is not told it is closed to them', () => {
  const body = post(`
    Requirements
    - TypeScript and Postgres
    You must be authorized to work in the United States. Must be a US citizen.
    This role is on-site, five days a week in our Austin office.`)
  const local = analyze(body, { ...job, location: 'Austin, United States' }, { ...ev, rules: { locationsOk: ['united states', 'us'], workType: 'onsite' } })
  assert.notEqual(local.fit, 1, local.verdict)
  const wantsRemote = analyze(body, { ...job, location: 'Austin, United States' }, { ...ev, rules: { locationsOk: ['united states'], workType: 'remote' } })
  assert.match(wantsRemote.verdict, /Not open to you: office or hybrid work/)
  const abroad = analyze(body, job, { ...ev, rules: { locationsOk: ['nigeria'], workType: 'either' } })
  assert.equal(abroad.fit, 1)
  assert.match(abroad.verdict, /Not open to you/)
})

test('a posting open to some countries only is judged by the places you accept, and the time zone note is yours', () => {
  const body = post(`
    Requirements
    - TypeScript and Postgres
    We overlap with US business hours.`)
  const open = analyze(body, job, { ...ev, rules: { locationsOk: ['Germany', 'worldwide'], utcOffset: '1' } }, { countries: ['Germany', 'France'] })
  assert.notEqual(open.fit, 1)
  assert.ok(open.gaps.some((g) => g.includes('you are on UTC+1')), JSON.stringify(open.gaps))
  const shut = analyze(body, job, { ...ev, rules: { locationsOk: ['Nigeria'], utcOffset: '' } }, { countries: ['Germany', 'France'] })
  assert.equal(shut.fit, 1)
  assert.match(shut.verdict, /open only to people in Germany, France/)
  assert.ok(!shut.gaps.some((g) => /you are on UTC/.test(g)))
  const american = analyze(body, job, { ...ev, rules: { utcOffset: '-5' } }, {})
  assert.ok(!american.gaps.some((g) => /US working hours/.test(g))) // those are your own hours
})

test('a hybrid job in one city is not open to someone who searches for remote work, however the posting words it', () => {
  const body = post(`
    Location: Hybrid in NYC
    Requirements
    - 3+ years of backend experience
    - TypeScript and PostgreSQL
    Interview process
    After the take-home, you will meet us on-site to whiteboard a system design problem.
  `)
  const r = analyze(body, job, ev)
  assert.deepEqual([r.fit, r.verdict, r.notFit], [1, 'Not open to you: office or hybrid work.', 'Not open to you: office or hybrid work.'])
  assert.equal(analyze(body, job, { ...ev, rules: { workType: 'either' } }).notFit, '')
  const remote = analyze(post(`
    Requirements
    - 3+ years of backend experience
    - TypeScript and PostgreSQL
    Interview process
    You will meet us on-site to whiteboard a system design problem.
  `), job, ev)
  assert.equal(remote.notFit, '') // an on-site interview step is not an office job
})

test('the script check moves a job you cannot apply to out of Recommended, with the reason', async () => {
  store.profile.write({ fields: [{ label: 'Years of experience', value: '4 years' }], skills: [{ group: 'Clinical', items: ['Triage'] }], search: [{ titleInclude: ['nurse'] }] })
  const { id } = store.jobs.add({ title: 'Ward Nurse', company: 'Bay Hospital', url: 'https://bay.example/jobs/3', scoredBy: 'keywords', fit: 6,
    description: '# Ward Nurse\nLocation: Hybrid in Boston\nRequirements\n- Triage experience\n' })
  const log = console.log; console.log = () => {}
  try { await scoreJobs.main([]) } finally { console.log = log }
  const j = store.jobs.get(id)
  assert.deepEqual([j.status, j.fit, j.notFit], ['skipped', 1, 'Not open to you: office or hybrid work.'])
})

test('ATS keywords are read from the posting with no AI: what it needs first, names kept whole', () => {
  const { atsKeywords } = require('../tools/ats.js')
  const posting = `# Senior Backend Engineer\nContoso, Remote\nAbout us\nContoso builds payment tools in Berlin.\nRequirements\n- 5+ years of experience with TypeScript and Node.js in production\n- Strong PostgreSQL knowledge, and experience running Kafka\n- You have deployed services on AWS (ECS, S3) with Terraform\n- Experience with CI/CD pipelines, ideally GitHub Actions\n- Bachelor's degree or equivalent, and fluent English\nNice to have\n- Experience with Kubernetes\n- Go or Rust\nBenefits\n- 30 days PTO and a MacBook Pro`
  const kw = atsKeywords(posting, { company: 'Contoso', title: 'Senior Backend Engineer', known: ['TypeScript', 'Go', 'Rust', 'Kafka'] })
  for (const k of ['TypeScript', 'Node.js', 'PostgreSQL', 'Kafka', 'AWS', 'S3', 'Terraform', 'CI/CD', 'GitHub Actions', 'Kubernetes', 'Go']) assert.ok(kw.includes(k), `${k} missing from ${kw.join(', ')}`)
  for (const k of ['Contoso', 'Berlin', 'Bachelor', 'English', 'PTO', 'MacBook Pro', 'Node', 'GitHub', 'Senior']) assert.ok(!kw.includes(k), `${k} should not be a keyword`)
  assert.ok(kw.indexOf('TypeScript') < kw.indexOf('Kubernetes')) // required before nice-to-have
  assert.deepEqual(atsKeywords('# Registered Nurse\nSt Mary\nRequirements\n- Active RN licence with BLS and ACLS certification\n- Two years in a step-down unit using Epic for charting', { known: [] }), ['RN', 'BLS', 'ACLS', 'Epic'])
  assert.deepEqual(atsKeywords('', {}), [])
})

test('the full ATS check weighs keywords by where they are, and reads the PDF back', () => {
  const { atsReport } = require('../tools/ats.js')
  const job = { title: 'Senior Backend Engineer', description: '# Senior Backend Engineer\nContoso\nRequirements\n- 5+ years with TypeScript and PostgreSQL\n- Experience with Kafka\nNice to have\n- Kubernetes' }
  const resume = '# Ada Example\nBackend Engineer\nada@example.com\n## Summary\nBackend engineer who builds billing services.\n## Experience\n### Engineer, Fabrikam\n- Built billing services in TypeScript\n## Skills\n- PostgreSQL, Docker\n## Education\n- BSc'
  const keywords = ['TypeScript', 'PostgreSQL', 'Kafka', 'Kubernetes']
  const r = atsReport({ resume, pdfText: 'Ada Example\nBackend Engineer ada@example.com\nSummary\nBackend engineer who builds billing services.\nExperience\nEngineer, Fabrikam\nBuilt billing services in Type-\nscript\nSkills PostgreSQL, Docker\nEducation BSc', pages: 1, job, keywords, years: 6 })
  assert.deepEqual(r.keywords.map((k) => [k.word, k.need, k.where]), [['TypeScript', true, 'bullet'], ['PostgreSQL', true, 'listed'], ['Kafka', true, 'missing'], ['Kubernetes', false, 'missing']])
  const part = Object.fromEntries(r.parts.map((p) => [p.key, [p.got, p.of]]))
  assert.deepEqual(part, { keywords: [27, 60], pdf: [20, 20], title: [10, 10], years: [10, 10] }) // (2*1 + 2*0.6) of 7 weighted; a word broken across lines in the PDF still reads
  assert.equal(r.score, 67)
  assert.ok(r.fixes[0].startsWith('Required and missing: Kafka.') && r.fixes[1].startsWith('Only listed, never shown in your work: PostgreSQL.'), r.fixes.join(' | '))
  // a PDF that lost its text, and a posting that asks for more years than the profile states
  const bad = atsReport({ resume, pdfText: 'Ada', pages: 3, job: { ...job, description: job.description.replace('5+', '10+') }, keywords, years: 6 })
  assert.ok(bad.pdf.problems.length >= 4 && bad.fixes[0].includes('almost no text'), bad.pdf.problems.join(' | '))
  assert.deepEqual(bad.parts.find((p) => p.key === 'years').got, 6)
  assert.equal(atsReport({ resume, job, keywords, years: 0 }).parts.some((p) => p.key === 'pdf' || p.key === 'years'), false) // what is not known is left out, not counted against you
})

test('a strange posting cannot make the keyword reading think for ever', () => {
  const { atsKeywords } = require('../tools/ats.js')
  const t0 = Date.now()
  atsKeywords('# Engineer\nCo\nRequirements\n- Experience with x' + '+'.repeat(400) + '_ and y' + '#'.repeat(400) + '_ and ' + 'A.b/'.repeat(300) + '_\n- ' + 'Aa'.repeat(2000) + '!', { known: [] })
  assert.ok(Date.now() - t0 < 1500, `took ${Date.now() - t0} ms`)
  assert.ok(atsKeywords('# E\nCo\nRequirements\n- Experience with C++, C#, Node.js and CI/CD', { known: [] }).join().includes('Node.js')) // and the names it is for are still read
})
