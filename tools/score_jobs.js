// Rule-based job scoring: the checks the AI scorer makes, done by a script. No AI, no quota.
//   node tools/score_jobs.js                 score every job that only has a keyword guess
//   node tools/score_jobs.js <id> [<id>...]  score these jobs (an AI score is kept unless you add --force)
//   node tools/score_jobs.js --dry           print the results, change nothing
// For each job it reads the full posting, finds the required items, and checks each one against what you have
// actually done (work and project bullets count fully, a skill that is only listed counts half). It also checks
// who may apply, whether the posting is closed, salary, and warning signs. Results are saved on the job with
// scoredBy "rules".
const fs = require('node:fs')
const path = require('node:path')
const { RESTRICTED, mine, limits, office, wantsOffice, SCAM = [] } = require('./fetch_jobs.js')

const store = require('../store')
const read = (file) => { try { return fs.readFileSync(file, 'utf8') } catch { return '' } }

// ---- what you have done, from your own files
function evidence() {
  const p = store.profile.read(), gh = store.snapshots.get('github', {})
  const where = [] // [label, text]: places a skill counts as shown, not just listed
  for (const e of p.experience) where.push([(e.workstream || e.company || '').split(/[:(]/)[0].trim(), [e.summary, ...(e.bullets || []), ...(e.skills || [])].join(' ')])
  for (const x of p.projects) where.push([x.name, [x.tagline, ...(x.bullets || []), ...(x.stack || [])].join(' ')])
  for (const l of gh.languages || []) if (l.commits >= 30) where.push(['GitHub', l.name])
  where.push(['your extra facts', store.docs.get('clarifications', '')], ['your summary', p.summary.map((x) => x.text).join(' ')])
  const listed = p.skills.flatMap((g) => g.items || [])
  const years = Number((p.fields.find((f) => /years/i.test(f.label || ''))?.value || '').match(/\d+/)?.[0] || 0)
  const resume = read(path.join(store.masterDir(), 'resume.md')).toLowerCase()
  const contractOk = /employment type:.*(contract|freelance)/i.test(store.docs.get('preferences', '')) // your search settings say whether contracts are fine
  return { where: where.map(([l, t]) => [l, String(t || '').toLowerCase()]), listed, years, resume, contractOk, projects: p.projects.map((x) => x.name), rules: p.search[0] || {},
    vocabulary: store.settings.list('vocabulary').filter((w) => typeof w === 'string') }
}

// ---- the words that name a requirement: your own skills, plus the saved word list for your field (common ones you may
// lack, so gaps get named too). Onboarding writes that list; see settings 'vocabulary'.
// Other spellings of the same thing: the posting may say either.
const ALIAS = { postgres: ['postgresql'], postgresql: ['postgres'], kubernetes: ['k8s'], k8s: ['kubernetes'], go: ['golang'], golang: ['go'],
  'node.js': ['node', 'nodejs'], node: ['node.js'], javascript: ['js'], typescript: ['ts'], 'next.js': ['nextjs'], react: ['react.js', 'reactjs'],
  'ci/cd': ['ci/cd pipelines', 'continuous integration'], websockets: ['websocket'], 'real-time': ['realtime', 'real time', 'real-time event systems'],
  llm: ['llms', 'large language models', 'vllm', 'ollama', 'llama.cpp'], 'machine learning': ['ml'], aws: ['amazon web services'], gcp: ['google cloud'],
  'open source': ['open-source', 'npm packages'], monitoring: ['prometheus', 'grafana', 'datadog'], observability: ['opentelemetry', 'prometheus', 'grafana', 'datadog', 'distributed tracing'], cli: ['cli tools'], sdk: ['sdks', 'sdk development'],
  microservices: ['microservice'], 'system design': ['architected', 'architecture', 'architectural decisions'], 'api design': ['schema design', 'api versioning'],
  'data modeling': ['schema design'], 'performance tuning': ['ops/sec', 'optimization', 'faster than'], 'event-driven': ['real-time event systems'], 'technical leadership': ['team lead', 'led project teams', 'led engineering teams'], mentoring: ['code review standards'] }
// Phrasings fetch_jobs' rules miss: "can be based in the US or Canada", "Remote work from US / Canada".
const PLACED = /\b(?:(?:can|must|should|need to|will) be (?:based|located|living|residing) in|remote (?:work )?(?:from|in|within)) (?:the )?(?:u\.?s\.?a?|united states|canada|north america|uk|united kingdom|europe|eu|emea|latam|australia|india)\b/i
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const has = (hay, k) => k === 'go' ? /(^|[^a-z0-9.])go(lang)?([^a-z0-9]|$)/.test(hay) && /\bGo\b|golang/i.test(hay) // "go" is also an English word
  : new RegExp(`(^|[^a-z0-9])${esc(k)}(e?s)?([^a-z0-9]|$)`).test(hay)
const forms = (k) => [k, ...(ALIAS[k] || [])]

// ---- read a posting: your saved copy, Jobicy's API (its pages refuse scripts), or the page's structured JobPosting data
const decode = (s) => String(s || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&nbsp;/g, ' ')
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(d)).replace(/&amp;/g, '&')
const lines = (html) => decode(decode(html)).replace(/[‘’]/g, "'").replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<li[^>]*>/gi, '\n- ')
  .replace(/<\/(p|div|h\d|li|ul|ol|tr)>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ').split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean)
  .reduce((out, l) => { if (out.at(-1) === '-') out[out.length - 1] = `- ${l}`; else out.push(l); return out }, []) // <li><p>text</p></li>
const UA = { headers: { 'User-Agent': 'jhunt (personal use)' }, signal: AbortSignal.timeout(25000) }

// Himalayas pages refuse scripts, but its public list API (the one the fetch uses) carries the full posting.
let himalayas = null
const himalayasJob = async (link) => {
  himalayas ||= Promise.all([...Array(10).keys()].map((n) => fetch(`https://himalayas.app/jobs/api?limit=20&offset=${n * 20}`, UA).then((r) => r.json()).then((d) => d.jobs || [], () => [])))
  return (await himalayas).flat().find((x) => (x.guid || x.applicationLink || '').split('?')[0].endsWith(link))
}
const when = (t) => t ? new Date(typeof t === 'number' && t < 1e12 ? t * 1000 : t) : null

async function posting(job) {
  const saved = store.jobs.get(job.id, { full: true })?.description || ''
  if (saved) return { lines: saved.split('\n').map((l) => l.replace(/^#+\s*/, '').trim()).filter(Boolean), meta: {} }
  const jobicy = (job.url || '').match(/jobicy\.com\/jobs\/(\d+)/)
  if (jobicy) {
    for (const tag of [job.company, ...job.title.split(/[^a-z0-9]+/i).filter((w) => w.length > 4)]) {
      const r = await fetch(`https://jobicy.com/api/v2/remote-jobs?count=100&tag=${encodeURIComponent(tag)}`, UA).then((x) => x.json()).catch(() => ({}))
      const j = (r.jobs || []).find((x) => String(x.id) === jobicy[1])
      if (j) return { lines: lines(j.jobDescription), meta: { geo: j.jobGeo, salary: j.annualSalaryMin ? `${j.salaryCurrency || 'USD'} ${j.annualSalaryMin} to ${j.annualSalaryMax} per year` : '' } }
    }
    return { error: 'Jobicy no longer lists it, so it is probably closed' }
  }
  const hima = (job.url || '').match(/himalayas\.app(\/companies\/[^/]+\/jobs\/[^?#]+)/)
  if (hima) {
    const x = await himalayasJob(hima[1])
    if (!x) return { error: 'Himalayas no longer lists it, so it is probably closed' }
    return { lines: lines(x.description), meta: { countries: [x.locationRestrictions].flat().filter(Boolean).map((c) => c.name || c), until: when(x.expiryDate),
      salary: x.minSalary ? `${x.currency || 'USD'} ${x.minSalary} to ${x.maxSalary || x.minSalary} per ${String(x.salaryPeriod || 'year').toLowerCase()}` : '' } }
  }
  const r = await fetch(job.url, UA).catch((e) => ({ ok: false, status: e.message }))
  if (!r.ok) return { error: [404, 410].includes(r.status) ? 'the posting is gone' : `could not open the posting (${r.status})`, closed: [404, 410].includes(r.status) }
  const html = await r.text()
  if (new URL(r.url).pathname.length <= 1 && new URL(job.url).pathname.length > 1) return { error: 'the link now opens the site\'s home page, so the posting was taken down', closed: true }
  if (/<title>\s*(just a moment|attention required)/i.test(html)) return { error: 'the site showed a bot check; try again later' }
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let d; try { d = JSON.parse(m[1].replace(/[\u0000-\u001f]+/g, ' ')) } catch { continue }
    const p = [d].flat().flatMap((x) => x?.['@graph'] || [x]).find((x) => /JobPosting/.test(x?.['@type']))
    if (!p) continue
    const v = p.baseSalary?.value, money = v && Number(v.maxValue || v.value) > 0 ? `${p.baseSalary.currency || ''} ${v.minValue || v.value} to ${v.maxValue || v.value} per ${String(v.unitText || 'year').toLowerCase()}`.trim() : ''
    const countries = [p.applicantLocationRequirements].flat().filter(Boolean).map((c) => c.name || c)
    return { lines: lines(p.description), meta: { salary: money, countries, until: p.validThrough } }
  }
  const main = html.match(/<main[\s\S]*?<\/main>/i)?.[0] || html.replace(/<(nav|header|footer)[\s\S]*?<\/\1>/gi, '')
  const ls = lines(main) // no structured data: trust the page only if it is about this job
  return ls.some((l) => l.toLowerCase().includes(job.title.toLowerCase().slice(0, 30))) ? { lines: ls, meta: {} } : { error: 'could not find the posting on its page' }
}

// ---- split the posting into required, nice-to-have and duties, the way a reader would
const HEAD = [
  ['task', /take[- ]home|assignment|exercise|test task|case study|coding challenge/i],
  ['nice', /nice[- ]to[- ]haves?|bonus|preferred|plus(es)?\b|extra credit|ideally|would be great|stand out|not required/i],
  ['skip', /benefit|perk|we offer|offers|compensation|salary|about (us|the company)|who we are|equal opportunit|eeo|our values|how to apply|interview process|hiring process|location/i],
  ['need', /require|qualifications|must[- ]haves?|what you('ll)? (bring|need|have)|you (have|bring|are|should)|about you|looking for|skills|experience|who you are|your background/i],
  ['duty', /responsibilit|what you('ll)? (do|own|work on)|the role|you will|day[- ]to[- ]day|in this role|your impact|key/i],
]
function sections(ls) {
  const out = { need: [], nice: [], duty: [], all: ls }
  let cur = '', task = false // a take-home brief has its own "Requirements": those are the task's, not the job's
  for (const l of ls) {
    const heading = l.length < 70 && !/[.;]$/.test(l) && !l.startsWith('- ') && HEAD.find(([, re]) => re.test(l))
    if (heading && task && !/about you|looking for|qualifications|benefit|nice[- ]to[- ]have/i.test(l)) continue
    if (heading) { cur = heading[0]; task = cur === 'task'; continue }
    if (cur && !['skip', 'task'].includes(cur)) out[/\b(is|are|a) (a )?(plus|bonus)\b|\(bonus\)|nice to have|preferred/i.test(l) ? 'nice' : cur].push(l.replace(/^- /, ''))
  }
  if (!out.need.length) out.need = ls.filter((l) => /\d+\+? years|experience (with|in)|proficien|knowledge of|familiar|expert|must have|required/i.test(l)).map((l) => l.replace(/^- /, ''))
  return out
}

// ---- score
function analyze(ls, job, ev, meta = {}) {
  const vocab = [...new Set([...ev.listed, ...(ev.vocabulary || [])].map((s) => s.trim()).filter((s) => s.length > 1 && !/^(git|linux|testing|security|tdd|indexing)$/i.test(s)))]
  const text = ls.join('\n'), title = (job.title || '').toLowerCase(), company = (job.company || '').toLowerCase()
  const strong = (k) => ev.where.filter(([, t]) => forms(k.toLowerCase()).some((f) => has(t, f))).map(([l]) => l)
  const listed = (k) => ev.listed.some((s) => forms(k.toLowerCase()).includes(s.toLowerCase()) || forms(s.toLowerCase()).includes(k.toLowerCase()))
  const termsIn = (l) => vocab.filter((k) => !company.includes(k.toLowerCase()) && has(l.toLowerCase(), k.toLowerCase()) && (k !== 'Go' || /\bGo\b|golang/i.test(l)))
    .filter((k, _, all) => !all.some((o) => o !== k && o.toLowerCase().includes(k.toLowerCase()) && has(l.toLowerCase(), o.toLowerCase()))) // "V8 Isolates" beats "V8"

  // who may apply
  const blockers = []
  const places = (ev.rules?.locationsOk || []).map((p) => String(p).toLowerCase().trim()).filter(Boolean) // the places you said you can work from; with none set, nothing is ruled out
  // a limit that names one of your own places is no limit for you
  blockers.push(...limits(text, job.location, places, [...RESTRICTED, PLACED]))
  if (/security clearance|(us|u\.s\.) citizen(ship)? (is )?required|must be a (us|u\.s\.) citizen/i.test(text) && !mine('united states', places)) blockers.push('needs citizenship or a clearance')
  if (!wantsOffice(ev.rules) && office(job, text)) blockers.push('office or hybrid work') // Profile > Search; remote unless you said otherwise
  const countries = (meta.countries || []).map(String)
  if (countries.length && countries.length < 15 && places.length && !countries.some((c) => /worldwide|anywhere/i.test(c) || places.some((p) => c.toLowerCase().includes(p) || p.includes(c.toLowerCase()))) && !/worldwide|anywhere in the world|work from anywhere/i.test(text)) blockers.push(`open only to people in ${countries.slice(0, 4).join(', ')}`)
  if (/(qualquer lugar|residir|morar|residente|baseado) (do|no) brasil|(only|exclusively) (in|from) brazil|brazil[- ]only/i.test(text)) blockers.push('Brazil only')
  const words = text.toLowerCase().match(/[a-zà-ú]+/g) || [], foreign = words.filter((w) => /^(você|voce|para|com|não|nao|uma|dos|das|experiência|conhecimento|requisitos|vaga|nossa|nosso|usted|experiencia|conocimiento|trabajo|equipo|también|también|und|mit|wir|sind|nous|vous|avec)$/.test(w)).length / (words.length || 1)
  const language = foreign > 0.02 ? 'The posting is not in English, so the team likely works in that language' : ''
  const contract = !ev.contractOk && /hourly contract|contract (role|position|basis|engagement)|freelance|part[- ]time|\d+\s*[-–]\s*\d+\s*hours?\s*(\/|per|a)\s*week|\b\d+[- ]month contract/i.test(text) ? 'Contract or part-time work, not a full-time job' : ''
  const offset = ev.rules?.utcOffset === '' || ev.rules?.utcOffset == null || !Number.isFinite(Number(ev.rules.utcOffset)) ? null : Number(ev.rules.utcOffset) // your own time zone, when you set it
  const tzNote = !(offset !== null && offset >= -10 && offset <= -3) && /(overlap|within|during|aligned with).{0,40}\b(pst|pt|est|et|cst|ct|mst|eastern|pacific|central|us) (time|hours|business)/i.test(text) ? 'expects US working hours' : ''
  const closed = /no longer (accepting|reviewing|available)|position (has been )?filled|job (has )?expired|this (job|position) is (closed|no longer)/i.test(text) || (meta.until && new Date(meta.until) < new Date())

  // required items, each checked against your work
  const sec = sections(ls), rows = []
  for (const [kind, items] of [['need', sec.need], ['nice', sec.nice], ['duty', sec.duty]]) {
    for (const item of items) {
      if (/subject line|in your (application|cover letter)|when (you )?apply|to apply,? (please )?(send|include|email)/i.test(item)) continue // how to apply, not the job
      const terms = termsIn(item), yrs = Number(item.match(/(\d+)\+?\s*(?:-\s*\d+\s*)?years?/i)?.[1] || 0)
      if (!terms.length && !yrs) continue // soft skills: a reader would not score them
      const marks = terms.map((k) => { const at = strong(k); return { k, at, v: at.length ? 1 : listed(k) ? 0.4 : 0 } })
      const either = /\bor\b|similar|such as|e\.g\.|one of|any of|equivalent|like\b|\betc\b/i.test(item) || terms.length > 4
      const vals = [...(marks.length ? [either ? Math.max(...marks.map((m) => m.v)) : marks.reduce((n, m) => n + m.v, 0) / marks.length] : []), ...(yrs ? [ev.years >= yrs ? 1 : 0] : [])]
      rows.push({ kind, item, marks, yrs, v: vals.reduce((a, b) => a + b, 0) / vals.length })
    }
  }
  const need = rows.filter((r) => r.kind === 'need'), nice = rows.filter((r) => r.kind === 'nice'), duty = rows.filter((r) => r.kind === 'duty')
  const mean = (rs) => rs.reduce((n, r) => n + r.v, 0) / (rs.length || 1)
  const core = need.length ? mean(need) : mean(rows), share = duty.length ? 0.7 * core + 0.3 * mean(duty) : core // the day-to-day work counts too
  const offDomain = /\b(front[- ]?end|mobile|ios|android|data scientist|machine learning engineer|ml engineer|qa|test engineer|designer|sre|site reliability)\b/i.exec(title)
  const entry = /\b(engineer|developer) (i|1)\b|\b(junior|jr\.?|entry[- ]level|associate|new grad|graduate)\b/i.test(job.title || '') && ev.years >= 4
  let fit = Math.round(1 + 8 * share + (nice.length ? mean(nice) - 0.5 : 0) - (offDomain && !strong(offDomain[1]).length ? 1 : 0) - (tzNote ? 1 : 0) - (entry ? 2 : 0) - (language ? 3 : 0) - (contract ? 1 : 0))
  fit = Math.max(1, Math.min(need.length < 3 ? 7 : 9, fit)) // a script never gives 10, and few clear requirements cap it at 7
  if (blockers.length) fit = 1

  // what a reader would tell you
  const short = (s, n = 80) => s.length > n ? s.slice(0, n - 1).replace(/[ ,;:]+\S*$/, '') + '…' : s
  const gaps = [...new Set([
    ...blockers.map((b) => `Who can apply: ${b}`),
    ...need.filter((r) => r.yrs > ev.years).map((r) => `Asks for ${r.yrs}+ years; you have ${ev.years}+`),
    ...need.filter((r) => r.marks.length && r.marks.every((m) => !m.v)).map((r) => `No ${r.marks.map((m) => m.k).join(', ')}`),
    ...need.flatMap((r) => r.marks.filter((m) => m.v > 0 && m.v < 1).map((m) => `${m.k} only listed in your skills, not shown in your work`)),
    ...duty.filter((r) => r.marks.length && r.marks.every((m) => !m.v)).map((r) => `No ${r.marks.map((m) => m.k).join(', ')} (part of the job)`),
    ...(tzNote ? [`The posting ${tzNote}${offset === null ? '' : `; you are on UTC${offset >= 0 ? '+' : ''}${offset}`}`] : []),
    ...(entry ? [`Entry-level title: you are likely overqualified, and the pay may match the level`] : []),
    ...(language ? [language] : []), ...(contract ? [contract] : []),
  ])].slice(0, 3)
  const shown = rows.filter((r) => r.kind === 'need').concat(nice).flatMap((r) => r.marks.filter((m) => m.v === 1)), seen = new Set()
  const skill = (k) => ev.listed.some((x) => x.toLowerCase() === k.toLowerCase()) ? 0 : 1 // real skills before broad ideas like "mentoring"
  const matches = shown.filter((m) => !seen.has(m.k) && seen.add(m.k)).sort((a, b) => skill(a.k) - skill(b.k)).slice(0, 3).map((m) => `${m.k}: ${[...new Set(m.at)].slice(0, 2).join(', ')}`)
  if (ev.years && need.some((r) => r.yrs && r.yrs <= ev.years) && matches.length < 3) matches.push(`${ev.years}+ years of experience`)
  const word = fit >= 7 ? 'Strong fit' : fit >= 5 ? 'Worth a try' : 'Weak fit'
  const missing = [...new Set(need.filter((r) => r.v === 0).flatMap((r) => r.marks.map((m) => m.k)))].slice(0, 3)
  const verdict = closed ? 'Closed: the posting says it is no longer taking applications.'
    : blockers.length ? `Not open to you: ${blockers[0]}.`
      : need.length >= 3 ? `${word}: your work shows ${need.filter((r) => r.v >= 0.75).length} of ${need.length} required items${missing.length ? `; missing ${missing.join(', ')}` : ''}.`
        : need.length ? `${word}, roughly: the posting names only ${need.length} clear requirement${need.length > 1 ? 's' : ''}${missing.length ? ` and you lack ${missing.join(', ')}` : `, and you show ${need.length > 1 ? 'them' : 'it'}`}. Read it before you tailor.`
        : `${word}, roughly: the posting lists no clear requirements. Read it before you tailor.`

  // tips: concrete, and only things that are true of you
  const tips = []
  const thin = [...new Set(need.flatMap((r) => r.marks.filter((m) => m.v > 0 && m.v < 1).map((m) => m.k)))]
  if (thin.length) tips.push(`The posting requires ${thin.slice(0, 3).join(', ')}, which your resume only lists. If you used ${thin.length > 1 ? 'them' : 'it'} at work, say where in a bullet.`)
  const SPELL = [['postgres', 'postgresql'], ['k8s', 'kubernetes'], ['golang', 'go'], ['nodejs', 'node.js'], ['nextjs', 'next.js'], ['websocket', 'websockets']]
  const spell = rows.flatMap((r) => r.marks).filter((m) => m.v && !has(ev.resume, m.k.toLowerCase()) && SPELL.some((pair) => pair.includes(m.k.toLowerCase()) && pair.some((f) => has(ev.resume, f))))
  if (spell.length) tips.push(`Use the posting's spelling: ${[...new Set(spell.map((m) => m.k))].slice(0, 3).join(', ')}.`)
  const fromProjects = shown.filter((m) => !forms(m.k.toLowerCase()).some((f) => has(ev.resume, f))) // shown in a project your resume leaves out
    .flatMap((m) => m.at.filter((a) => ev.projects.includes(a) && !ev.resume.includes(a.toLowerCase())).map((a) => [a, m.k]))
  if (fromProjects.length) tips.push(`Add ${fromProjects[0][0]} to the resume: it shows ${[...new Set(fromProjects.filter(([a]) => a === fromProjects[0][0]).map(([, k]) => k))].slice(0, 3).join(', ')}.`)
  if (missing.length) tips.push(`Leave ${missing.join(', ')} off the resume unless you have done it; name the closest thing you have done in the cover letter.`)
  const salary = job.salary || meta.salary || (text.match(/(?:US)?\$\s?\d{2,3}(?:,\d{3}|k)\s?(?:-|–|to)\s?(?:US)?\$?\s?\d{2,3}(?:,\d{3}|k)(?:\s?(?:per|\/)\s?(?:year|yr|annum))?/i)?.[0] || '')
  const scam = SCAM.find(([re]) => re.test(text))
  const signs = [/equal (employment )?opportunit|eeo/i.test(text) && 'equal-opportunity statement', salary && 'salary published', /greenhouse|lever\.co|ashbyhq|workable|recruitee|smartrecruiters|bamboohr|teamtailor/i.test(text + job.url) && 'applications go through a known hiring system'].filter(Boolean)
  const legit = scam ? `Warning: ${scam[1]}.` : `Listed on ${job.source || 'a job board'}${signs.length ? `; ${signs.join(', ')}` : ''}.`
  // notFit: why this job is not for you, when the posting itself rules you out or is closed. A weak score alone is no reason.
  return { fit, verdict, matches, gaps, tips: tips.slice(0, 5), salary, legit, closed, rows, notFit: closed || blockers.length ? verdict : '' }
}

async function main(args = process.argv.slice(2)) {
  const dry = args.includes('--dry'), force = args.includes('--force'), ids = args.filter((a) => !a.startsWith('--'))
  const jobs = store.jobs.list(), ev = evidence()
  const todo = ids.length ? jobs.filter((j) => ids.includes(j.id) && (force || j.scoredBy !== 'ai')) : jobs.filter((j) => j.scoredBy === 'keywords' && j.status === 'recommended')
  if (ids.length && todo.length < ids.length) console.log('Kept the AI score on jobs already read by AI (add --force to replace it).')
  const done = {}
  for (const job of todo) {
    const p = await posting(job)
    if (p.error) { console.log(`?  ${job.company}, ${job.title}: ${p.error}`); if (p.closed) done[job.id] = { verdict: `Closed: ${p.error}.`, scoredBy: 'rules', notFit: `Closed: ${p.error}.` }; continue }
    const r = analyze(p.lines, job, ev, p.meta)
    console.log(`${String(r.fit).padStart(2)}/10  ${job.company}, ${job.title}: ${r.verdict}`)
    done[job.id] = { fit: r.fit, verdict: r.verdict, matches: r.matches, gaps: r.gaps, tips: r.tips, legit: r.legit, scoredBy: 'rules', notFit: r.notFit, ...(r.salary && !job.salary && { salary: r.salary }) }
  }
  const n = Object.keys(done).length
  if (dry || !n) return console.log(`${dry ? 'Would score' : 'Scored'} ${n} job${n === 1 ? '' : 's'}.`)
  for (const [id, patch] of Object.entries(done)) if (store.jobs.get(id)) store.jobs.update(id, patch) // a job cleaned away while postings loaded is skipped
  console.log(`Scored ${n} job${n === 1 ? '' : 's'} with rules.`)
}

if (require.main === module) main().catch((e) => { console.error(e.message); process.exitCode = 1 }).finally(() => store.close())
module.exports = { main, analyze, evidence, sections, lines, posting }
