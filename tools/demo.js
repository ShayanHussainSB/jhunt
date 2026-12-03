// Try the dashboard with a made-up person and made-up jobs: `npm run demo`, then http://127.0.0.1:4748
// Everything here is invented. It lives in its own folder, data/demo (or JHUNT_DEMO_DATA), and never touches your data.
// Delete that folder to start the demo again.
const fs = require('node:fs')
const path = require('node:path')

process.env.JOBHUNT_DATA = process.env.JHUNT_DEMO_DATA || path.join(__dirname, '..', 'data', 'demo')
const store = require('../store')

const day = (ago) => new Date(Date.now() - ago * 864e5).toISOString().slice(0, 10)
const link = (n) => `https://example.com/jobs/${n}`
const RESUME = `# Ada Example
Senior Backend Engineer
Lisbon, Portugal | ada@example.com | github.com/ada-example

## PROFESSIONAL SUMMARY
Backend engineer with 7 years building payment and data services in TypeScript and Go. Led the move of a billing system to event-driven services that now handle 40 million events a day.

## PROFESSIONAL EXPERIENCE
### Senior Backend Engineer, Northwind Pay
*Lisbon, Portugal | 2022 - Present*
- Led a team of 4 that split the billing monolith into 6 event-driven services on Kafka and PostgreSQL.
- Cut invoice latency from 9 seconds to 400 ms by moving totals to a read model.
- Wrote the on-call guide the whole backend group now uses.

### Backend Engineer, Contoso Health
*Remote | 2019 - 2022*
- Built the appointment API in Node.js and PostgreSQL, used by 300 clinics.
- Added tracing with OpenTelemetry, which halved the time to find a failing request.

## SKILLS
**Languages:** TypeScript, Go, SQL
**Data:** PostgreSQL, Redis, Kafka
**Cloud:** AWS, Docker, Kubernetes, Terraform

## EDUCATION
### BSc Computer Science, University of Example
*2015 - 2019*
`
const JOBS = [
  { title: 'Senior Backend Engineer, Payments', company: 'Fabrikam', source: 'Remotive', posted: day(1), found: day(0), location: 'Worldwide', workType: 'Remote', salary: '$130,000 - $160,000', scoredBy: 'ai', fit: 9,
    verdict: 'Strong match: the role is event-driven payment services in TypeScript, which is your last three years.', matches: ['Event-driven billing on Kafka', 'PostgreSQL at 40 million events a day', 'Led a team of 4'], gaps: ['No Stripe Connect work in your profile'] },
  { title: 'Platform Engineer', company: 'Tailspin', source: 'We Work Remotely', posted: day(2), found: day(0), location: 'Europe', workType: 'Remote', salary: '€85,000 - €105,000', scoredBy: 'ai', fit: 8,
    verdict: 'Good match on Kubernetes and Terraform; they want more Go than your profile shows.', matches: ['Kubernetes and Terraform on AWS', 'OpenTelemetry tracing'], gaps: ['Go is listed, with one project to show for it'] },
  { title: 'Staff Engineer, Data Platform', company: 'Wingtip', source: 'Hacker News', posted: day(3), found: day(1), location: 'Worldwide', workType: 'Remote', scoredBy: 'rules', fit: 7,
    verdict: 'Meets 7 of 9 stated requirements.', matches: ['Kafka', 'PostgreSQL', 'Team lead'], gaps: ['Spark', 'Airflow'] },
  { title: 'Backend Engineer, API', company: 'Proseware', source: 'Himalayas', posted: day(2), found: day(1), location: 'EMEA', workType: 'Remote', salary: '$95,000 - $120,000', scoredBy: 'rules', fit: 6,
    verdict: 'Meets 5 of 8 stated requirements.', matches: ['Node.js', 'PostgreSQL'], gaps: ['GraphQL federation', 'Elixir'] },
  { title: 'Software Engineer, Billing', company: 'Lucerne', source: 'Jobicy', posted: day(4), found: day(1), location: 'Worldwide', workType: 'Remote', scoredBy: 'keywords', fit: 6 },
  { title: 'Senior Software Engineer', company: 'Adatum', source: 'Remotive', posted: day(6), found: day(4), location: 'Worldwide', workType: 'Remote', salary: '$140,000 - $170,000', scoredBy: 'ai', fit: 8, status: 'ready',
    verdict: 'Strong match; the resume is tailored and waiting for you to apply.', matches: ['Billing systems', 'TypeScript services'], gaps: ['No fintech licence work'] },
  { title: 'Backend Engineer', company: 'Litware', source: 'Company boards', posted: day(12), found: day(9), location: 'Europe', workType: 'Remote', scoredBy: 'ai', fit: 7, status: 'applied', appliedAt: day(7),
    verdict: 'Good match on the API work.', matches: ['Node.js API used by 300 clinics'], gaps: ['Healthcare compliance beyond one product'] },
  { title: 'Senior Engineer, Developer Tools', company: 'Trey Research', source: 'Hacker News', posted: day(20), found: day(18), location: 'Worldwide', workType: 'Remote', scoredBy: 'ai', fit: 8, status: 'interview', appliedAt: day(15), interviewAt: day(2),
    verdict: 'Strong match; first interview booked.', matches: ['Tracing and on-call tooling'], gaps: ['No public open-source work'] },
  { title: 'Senior Backend Engineer', company: 'Blue Yonder Freight', source: 'We Work Remotely', posted: day(3), found: day(2), location: 'New York, NY', workType: 'Hybrid', scoredBy: 'ai', fit: 2, status: 'skipped',
    verdict: 'Not open to you: three days a week in the New York office.', notFit: 'Hybrid: three days a week in the New York office, and you search for remote work.' },
  { title: 'Full Stack Engineer', company: 'Coho Winery', source: 'Remote OK', posted: day(25), found: day(22), location: 'Worldwide', workType: 'Remote', scoredBy: 'ai', fit: 6, status: 'rejected', appliedAt: day(20),
    verdict: 'Fair match; more frontend than your profile.', matches: ['TypeScript'], gaps: ['React at scale'] },
]

function seed() {
  store.open()
  if (store.jobs.list().length) return false // already there: keep what the visitor did with it
  store.settings.set('onboarding', { done: true })
  store.profile.write({
    fields: [{ label: 'Full name', value: 'Ada Example' }, { label: 'Headline', value: 'Senior Backend Engineer' }, { label: 'Location', value: 'Lisbon, Portugal' }, { label: 'Email', value: 'ada@example.com' }, { label: 'Years of experience', value: '7 years' }],
    summary: [{ text: 'Backend engineer with 7 years building payment and data services in TypeScript and Go.' }],
    experience: [{ role: 'Senior Backend Engineer', company: 'Northwind Pay', location: 'Lisbon, Portugal', start: '2022', end: 'Present', bullets: ['Led a team of 4 that split the billing monolith into 6 event-driven services on Kafka and PostgreSQL.', 'Cut invoice latency from 9 seconds to 400 ms by moving totals to a read model.'] },
      { role: 'Backend Engineer', company: 'Contoso Health', location: 'Remote', start: '2019', end: '2022', bullets: ['Built the appointment API in Node.js and PostgreSQL, used by 300 clinics.', 'Added tracing with OpenTelemetry, which halved the time to find a failing request.'] }],
    skills: [{ group: 'Languages', items: ['TypeScript', 'Go', 'SQL'] }, { group: 'Data', items: ['PostgreSQL', 'Redis', 'Kafka'] }, { group: 'Cloud', items: ['AWS', 'Docker', 'Kubernetes', 'Terraform'] }],
    education: [{ degree: 'BSc Computer Science', school: 'University of Example', start: '2015', end: '2019' }],
    search: [{ titleInclude: ['backend', 'platform', 'software engineer'], titleExclude: ['frontend', 'intern'], locationsOk: ['Worldwide', 'Europe', 'EMEA', 'Portugal'], workType: 'remote', maxAgeDays: '30', minScore: '4', maxPerRun: '40', autoFetchHours: '0', utcOffset: '0' }],
  })
  fs.writeFileSync(path.join(store.masterDir(), 'resume.md'), RESUME)
  JOBS.forEach((j, i) => {
    const { id } = store.jobs.add({ url: link(i + 1), description: `${j.title} at ${j.company}. A made-up posting for the demo.`, ...j, status: 'recommended' }, { asked: true })
    if (j.status) store.jobs.update(id, { status: j.status, ...(j.notFit && { notFit: j.notFit }) })
    if (j.status === 'ready') { fs.mkdirSync(store.appDir(id), { recursive: true }); fs.writeFileSync(path.join(store.appDir(id), 'resume.md'), RESUME.replace('payment and data services', 'billing and payment services')) }
  })
  store.history.add('Demo data added: one made-up person and 10 made-up jobs')
  return true
}

if (require.main === module) {
  console.log(seed() ? 'Demo data added.' : 'Demo data was already there.')
  process.env.PORT ||= '4748'
  process.env.AUTO_FETCH = '0' // the demo reads no job board
  process.env.UPDATE_CHECK = '0' // and asks GitHub nothing
  store.close()
  require('node:child_process').spawn(process.execPath, [path.join(__dirname, '..', 'server', 'index.js')], { stdio: 'inherit', env: process.env })
}
module.exports = { seed }
