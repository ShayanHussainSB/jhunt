// Free job fetch: pulls public job feeds, filters by rule, keyword-scores against the profile,
// and adds the new jobs to the database. No AI, no account, no tokens.
//   node tools/fetch_jobs.js            add new jobs
//   node tools/fetch_jobs.js --dry      show what would be added, write nothing
const { keysOf, slug } = require('../store/keys.js')

const store = require('../store')

// Your search rules and skills, read from the profile when they are needed (never when this file is merely loaded).
const DEFAULTS = { titleInclude: [], titleExclude: [], locationsOk: [], companiesExclude: [], blockedSites: [], watchCompanies: [], utcOffset: '', maxAgeDays: 30, minScore: 5, maxPerRun: 30 }
const load = () => { const p = store.profile.read(); return { rules: { ...DEFAULTS, ...p.search[0] }, skills: [...new Set(p.skills.flatMap((g) => g.items || []).map((x) => x.trim()).filter(Boolean))] } }
let conf = null // held for the length of one fetch, so thousands of listings do not each re-read the profile
const cfg = () => conf || load()

// Tags are dropped and the common character codes are read, so "R&amp;D" stays "R&D" and "Men&#39;s" stays "Men's".
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: '-', rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', hellip: '...' }
const decode = (s) => s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (m, e) => {
  if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? ' '
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1))
  return n > 31 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : ' '
})
const text = (html) => decode(String(html || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()
const iso = (d) => { const t = new Date(typeof d === 'number' ? d * 1000 : d); return isNaN(t) ? '' : t.toISOString().slice(0, 10) }
const money = (min, max, cur = 'USD', per = 'year') => min || max ? `${cur} ${[min, max].filter(Boolean).map((n) => Number(n).toLocaleString('en-US')).join(' to ')} per ${per}` : ''
const get = async (url, as = 'json') => {
  const r = await fetch(url, { headers: { 'User-Agent': 'jhunt (personal use)' }, signal: AbortSignal.timeout(25000) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r[as]()
}
const tag = (xml, name) => text((xml.match(new RegExp(`<${name}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${name}>`)) || [])[1])

// Companies you watch (Profile > Search) publish their open roles on Ashby, Greenhouse or Lever, which all have public job APIs.
// Most tech roles on LinkedIn are copies of these. Where each company's board was found is remembered in the settings.
const ATS = {
  ashby: async (slug) => ((await get(`https://api.ashbyhq.com/posting-api/job-board/${slug}`)).jobs || []).filter((j) => j.isListed !== false).map((j) => ({
    title: j.title, url: j.jobUrl, posted: iso(j.publishedAt), html: j.descriptionHtml || j.descriptionPlain,
    location: [...new Set([j.location, ...(j.secondaryLocations || []).map((l) => l.location)].filter(Boolean))].join(', ') })),
  greenhouse: async (slug) => ((await get(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`)).jobs || []).map((j) => ({
    title: j.title, url: j.absolute_url, posted: iso(j.first_published || j.updated_at), location: j.location?.name || '', html: j.content })),
  lever: async (slug) => (await get(`https://api.lever.co/v0/postings/${slug}?mode=json`)).map((j) => ({
    title: j.text, url: j.hostedUrl, posted: j.createdAt ? new Date(j.createdAt).toISOString().slice(0, 10) : '',
    location: [...new Set([j.categories?.location, ...(j.categories?.allLocations || [])].filter(Boolean))].join(', '),
    html: [j.description, ...(j.lists || []).map((l) => `<h3>${l.text}</h3><ul>${l.content}</ul>`), j.additional].filter(Boolean).join('') })),
}
// "Phantom" is tried as phantom on each system; a pasted board link (jobs.ashbyhq.com/phantom) is used as it is.
function boardsFor(entry) {
  const u = entry.match(/(ashbyhq\.com|greenhouse\.io|lever\.co)\/([A-Za-z0-9_.-]+)/i)
  if (u) return [[{ 'ashbyhq.com': 'ashby', 'greenhouse.io': 'greenhouse', 'lever.co': 'lever' }[u[1].toLowerCase()], u[2]]]
  const base = entry.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim()
  return Object.keys(ATS).flatMap((ats) => [...new Set([base.replace(/ /g, ''), base.replace(/ /g, '-')])].map((s) => [ats, s]))
}
const nameOf = (entry) => /\//.test(entry) ? (entry.match(/\/([A-Za-z0-9_.-]+)\/?$/)?.[1] || entry).replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : entry
async function pool(items, n, fn) { const q = [...items]; await Promise.all(Array.from({ length: n }, async () => { while (q.length) await fn(q.shift()) })) }

// Each source returns: { title, company, url, posted, location, salary, description, tz? }
const SOURCES = {
  'Company boards': async () => {
    const watch = [...new Set((cfg().rules.watchCompanies || []).map((c) => String(c).trim()).filter(Boolean))]
    if (!watch.length) return []
    const cache = store.settings.get('boards', {})
    const { lines } = require('./score_jobs.js'), out = [], missing = []
    await pool(watch, 4, async (entry) => {
      let c = cache[entry], jobs = null
      if (c?.ats) { try { jobs = await ATS[c.ats](c.slug) } catch { c = null } }
      if (!jobs && !(c?.none && Date.now() - c.at < 7 * 864e5)) { // not looked up yet, gone, or last missed a week ago
        c = { none: true, at: Date.now() }
        for (const [ats, slug] of boardsFor(entry)) { try { jobs = await ATS[ats](slug); c = { ats, slug, at: Date.now() }; break } catch {} }
      }
      cache[entry] = c
      if (!jobs) return missing.push(entry)
      for (const j of jobs) out.push({ ...j, company: nameOf(entry), salary: '', description: lines(j.html || '').join('\n') })
    })
    store.settings.set('boards', cache)
    if (missing.length) console.log(`  not on Ashby, Greenhouse or Lever: ${missing.join(', ')}. Paste the company's job board link instead of its name.`)
    return out
  },
  Remotive: async () => (await get('https://remotive.com/api/remote-jobs')).jobs.map((j) => ({
    title: j.title, company: j.company_name, url: j.url, posted: iso(j.publication_date), location: j.candidate_required_location, salary: j.salary, description: text(j.description) })),
  'Remote OK': async () => (await get('https://remoteok.com/api')).filter((j) => j.position).map((j) => ({
    title: j.position, company: j.company, url: j.url, posted: iso(j.date), location: j.location, salary: money(j.salary_min, j.salary_max), description: text(j.description) })),
  Himalayas: async () => {
    const pages = await Promise.all([0, 20, 40, 60, 80].map((o) => get(`https://himalayas.app/jobs/api?limit=20&offset=${o}`)))
    return pages.flatMap((p) => p.jobs || []).map((j) => ({
      title: j.title, company: j.companyName, url: j.applicationLink || j.guid, posted: iso(j.pubDate), tz: j.timezoneRestrictions,
      location: (j.locationRestrictions || []).join(', ') || 'Worldwide', salary: money(j.minSalary, j.maxSalary, j.currency, j.salaryPeriod === 'annual' ? 'year' : j.salaryPeriod), description: text(j.description) }))
  },
  Jobicy: async () => ((await get('https://jobicy.com/api/v2/remote-jobs?count=50')).jobs || []).map((j) => ({
    title: j.jobTitle, company: j.companyName, url: j.url, posted: iso(j.pubDate), location: j.jobGeo, salary: money(j.salaryMin, j.salaryMax, j.salaryCurrency, j.salaryPeriod === 'yearly' ? 'year' : j.salaryPeriod), description: text(j.jobDescription) })),
  'Working Nomads': async () => (await get('https://www.workingnomads.com/api/exposed_jobs/')).map((j) => ({
    title: j.title, company: j.company_name, url: j.url, posted: iso(j.pub_date), location: j.location, salary: '', description: text(j.description) + ' ' + (j.tags || '') })),
  'We Work Remotely': async () => {
    const feed = await get('https://weworkremotely.com/remote-jobs.rss', 'text') // every category; your title words do the filtering
    return feed.split('<item>').slice(1).map((it) => {
      const [company, ...rest] = tag(it, 'title').split(': ')
      return { title: rest.join(': ') || company, company: rest.length ? company : '', url: tag(it, 'link'), posted: iso(tag(it, 'pubDate')), location: tag(it, 'region'), salary: '', description: tag(it, 'description') }
    })
  },
  // Crypto and web3 roles (one of the BRIEF boards below). The one-line description says where the job is: see summaryPlace.
  'Crypto Currency Jobs': async () => (await get('https://cryptocurrencyjobs.co/index.xml', 'text')).split('<item>').slice(1).map((it) => {
    const t = tag(it, 'title'), at = t.lastIndexOf(' at '), d = tag(it, 'description')
    return { title: at > 0 ? t.slice(0, at) : t, company: at > 0 ? t.slice(at + 4) : '', url: tag(it, 'link'), posted: iso(tag(it, 'pubDate')), location: summaryPlace(d), salary: '', description: d }
  }),
  // dc:creator holds "Company<br>⚲ Location"
  Jobspresso: async () => (await get('https://jobspresso.co/feed/?post_type=job_listing', 'text')).split('<item>').slice(1).map((it) => {
    const [company = '', where = ''] = ((it.match(/<dc:creator><!\[CDATA\[([\s\S]*?)\]\]><\/dc:creator>/) || [])[1] || '').split(/<br\s*\/?>/i).map((x) => text(x).replace(/^⚲\s*/, ''))
    return { title: tag(it, 'title'), company, url: tag(it, 'link'), posted: iso(tag(it, 'pubDate')), location: where, salary: '', description: tag(it, 'description') }
  }),
  // This month's "Ask HN: Who is hiring?": each top-level comment is one company, first line "Company | Role | Location | ...".
  'Hacker News': async () => {
    const story = (await get('https://hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring&hitsPerPage=6')).hits.find((h) => /who is hiring/i.test(h.title))
    if (!story) return []
    return ((await get(`https://hn.algolia.com/api/v1/items/${story.objectID}`)).children || []).filter((c) => c.text && /remote/i.test(c.text.split(/<p>/i)[0])).map((c) => {
      const parts = text(c.text.split(/<p>/i)[0]).split('|').map((x) => x.trim()).filter(Boolean)
      const role = parts.slice(1).find((x) => cfg().rules.titleInclude.some((k) => x.toLowerCase().includes(k.toLowerCase()))) // one line often lists several roles: take the one you want
      return { title: role || parts.slice(1).find((x) => /engineer|developer|programmer|architect|devops|\bsre\b|\bcto\b/i.test(x)) || parts[1] || '', company: parts[0] || '',
        url: `https://news.ycombinator.com/item?id=${c.id}`, posted: iso(c.created_at), location: parts.find((x) => /remote/i.test(x)) || '',
        salary: parts.find((x) => /[$€£]\s?\d/.test(x)) || '', description: text(c.text) }
    })
  },
}

// Crypto Currency Jobs words where a job is in a few fixed ways: "is based in New York NY", "can be done remotely
// anywhere in APAC", "is 100% remote with no geographical restrictions". Returns it as a location, or '' when it says nothing.
function summaryPlace(d) {
  if (/no geographical restrictions|from anywhere/i.test(d)) return 'Worldwide'
  const p = (String(d || '').match(/position that (?:is|can be) (.+?)\.?\s*$/) || [])[1] || ''
  const s = p.replace(/\b(?:can be )?based in\b/, 'on-site in').replace(/^done remotely anywhere in\b/, 'remote in')
  return s.charAt(0).toUpperCase() + s.slice(1)
}

const BRIEF = new Set(['Crypto Currency Jobs']) // boards whose feed has only a one-line summary

// The job sites that serve everyone, what each is good for, and what it costs you as a job seeker, as each site's own
// pages stated it in December 2026. Sites for one country or one field are not listed here: they are each person's own
// (settings 'customSources', proposed during setup), and sourceInfo() below adds them. kind: 'fetch' is read by the free daily fetch; 'ai' by the AI search; 'bookmark' through Save to Jhunt.
// cost: 'free', 'extras' (free to apply, paid add-ons) or 'paid' (paying is needed to apply or to read listings in full).
const SOURCE_INFO = {
  'Company boards': ['fetch', 'free', 'The companies you watch, read straight from their own Ashby, Greenhouse or Lever boards. Freshest, and you apply on the company\'s own site.', 'Free. You apply directly with the company.'],
  'Hacker News': ['fetch', 'free', 'The monthly "Who is hiring?" thread: startups, often founders posting themselves.', 'Free. Each post says how to apply.'],
  'Crypto Currency Jobs': ['fetch', 'free', 'Crypto and web3 roles, many open worldwide.', 'Free to browse and apply. No paid plan for job seekers found.'],
  Himalayas: ['fetch', 'extras', 'Large remote board that states country and time-zone limits clearly.', 'Free to search and apply. Himalayas Plus, $9 a month, adds AI tools and daily alerts.'],
  Jobicy: ['fetch', 'free', 'Remote roles in many fields, often with salaries.', 'Free. No paid plan for job seekers found.'],
  Remotive: ['fetch', 'extras', 'Hand-checked remote roles in many fields.', 'The public board is free. The paid Accelerator, $79 once or $29 a month, shows more listings.'],
  'Remote OK': ['fetch', 'extras', 'Big remote board, many startups.', 'Free to browse and apply. Premium, $14.95 a month for 12 months, shows the salaries most listings hide.'],
  'Working Nomads': ['fetch', 'extras', 'Curated remote roles.', 'Free to browse and apply. Premium shows about ten times more postings.'],
  Jobspresso: ['fetch', 'free', 'Small, curated remote board.', 'Free. No paid plan for job seekers found.'],
  'We Work Remotely': ['fetch', 'paid', 'Large remote board; many roles are US-only.', 'An account is needed even to browse, and the free plan does not include unlimited applications. That needs WWR Pro, $14.95 a month with a 12-month commitment.'],
  LinkedIn: ['bookmark', 'free', 'The biggest board. Filter by your location or by Remote, then use the Save to Jhunt bookmark.', 'Free to apply. Premium is optional.'],
  Indeed: ['bookmark', 'free', 'Use the Save to Jhunt bookmark on your country\'s Indeed site.', 'Free to apply.'],
  Wellfound: ['ai', 'free', 'Startups, often with salary and equity shown.', 'Free to apply.'],
  FlexJobs: ['ai', 'paid', 'Hand-screened remote and flexible jobs.', 'Full listings need a paid membership: $2.95 for 14 days, then $23.95 every 4 weeks.'],
}
// The built-in sites plus the person's own. Their own are read by the AI search, and can never replace a built-in one.
const sourceInfo = () => ({ ...Object.fromEntries(store.settings.list('customSources').filter((c) => c && typeof c.name === 'string' && c.name.trim())
  .map((c) => [c.name.trim().slice(0, 60), ['ai', ['free', 'extras', 'paid'].includes(c.cost) ? c.cost : 'free', String(c.about || '').slice(0, 300), String(c.costNote || '').slice(0, 300)]])), ...SOURCE_INFO })
const has = (hay, needle) => new RegExp(`(^|[^a-z0-9])${needle.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(hay)
const SCAM = [
  [/\b(registration|training|processing|application) fee\b|\bpay (a |an )?(deposit|fee)\b|upfront payment/i, 'asks for a payment'],
  [/contact (us|me) (on|via) (telegram|whatsapp)|t\.me\//i, 'recruits over Telegram or WhatsApp'],
  [/apply.{0,40}@(gmail|yahoo|outlook|hotmail)\.com/i, 'personal email as the apply address'],
  [/no experience (needed|required).{0,80}\$\s?\d{3,}\s?(\/|per) ?(day|hour)/i, 'unrealistic pay for no experience'],
]

// Board location tags are often wrong (We Work Remotely's "Anywhere in the World" especially), so the posting text is checked too.
const PLACE = '(the )?(u\\.?s\\.?a?|united states|canada|north america|americas|latam|latin america|uk|united kingdom|europe|eu|emea|india|australia)'
const RESTRICTED = [
  new RegExp(`(authorized|authorised|eligible|legally able|right) to work in ${PLACE}\\b`, 'i'),
  new RegExp(`must (be|reside|live|be located|be based) (located |based )?(in|within) ${PLACE}\\b`, 'i'),
  new RegExp(`\\b${PLACE}[- ](only|based|residents?)\\b`, 'i'),
  new RegExp(`\\bremote[ ,:(-]+(in |within |from )?${PLACE}\\b`, 'i'),
  /\b(no|not able to offer|unable to offer|cannot offer|do(es)? not offer) (visa )?sponsorship\b/i,
]

// A limit in a posting is no limit for you when it names a place you said you can work from (Profile > Search):
// "authorized to work in the United States" does not rule out someone who lives there. One place has several spellings.
const SAME_PLACE = [['us', 'usa', 'u.s', 'u.s.a', 'united states', 'america'], ['uk', 'u.k', 'united kingdom', 'britain'], ['eu', 'europe', 'european union'], ['latam', 'latin america'], ['uae', 'united arab emirates']]
const spellings = (places) => [...new Set((places || []).map((p) => String(p).toLowerCase().trim().replace(/\.$/, '')).filter(Boolean).flatMap((p) => SAME_PLACE.find((g) => g.includes(p)) || [p]))]
const mine = (text, places) => { const t = String(text || '').toLowerCase(); return spellings(places).some((p) => has(t, p)) }
// The limits in a posting's text that do apply to you, as the posting words them. "No visa sponsorship" names no place,
// so it applies unless the job itself is somewhere you can work from.
function limits(text, location, places, rules = RESTRICTED) {
  const here = mine(location, places)
  return rules.map((re) => String(text || '').match(re)?.[0]).filter((m) => m && !mine(m, places) && !(here && /sponsorship/i.test(m)))
}

// Level and job type, the two things LinkedIn and Indeed filter on that title words cannot say well.
// A title states its level, or (most often) states none; the first rule that matches wins, so "Senior Staff Engineer" is staff.
// The page lists the same levels (LEVELS in dashboard/index.html); test/page.test.js keeps the two the same.
const LEVELS = [['founding', 'Founding', /founding/i], ['staff', 'Staff or principal', /\b(staff|principal|distinguished)\b/i], ['lead', 'Lead or manager', /\b(lead|head|manager|director|l[ií]der)\b/i],
  ['senior', 'Senior', /\b(senior|sr|s[eê]nior|iii)\b/i], ['intern', 'Internship', /\b(intern|internship|trainee|apprentice)\b/i], ['junior', 'Entry or junior', /\b(junior|jr|associate|entry|graduate|i)\b/i]]
const levelOf = (title) => LEVELS.find(([, , re]) => re.test(String(title || '')))?.[0] || 'unstated'
// The job types a posting states. A title or an "Employment type:" line is taken at its word; in the running text only
// the start is read, and "contract" must be about how you are hired. A smart contract is something you build.
const HIRED = { fulltime: /\bfull[- ]time\b/i, contract: /\bcontract(or)?\b|\bfreelance\b|\bc2c\b/i, parttime: /\bpart[- ]time\b/i, internship: /\b(internship|intern)\b/i }
const CONTRACT_IN_TEXT = /\b\d+[- ]months? contract\b|\bcontract (role|position|basis|engagement|job|work|opportunity)\b|\bcontract[- ]to[- ]hire\b|\b(full[- ]time|part[- ]time|permanent) or contract\b|\bcontract or (full|part|perm)|\bcontractor (role|position)\b|\bfreelance (role|position|basis|contract)\b|\bhourly contract\b/i
function typesOf(j) {
  const clean = (s) => String(s || '').replace(/\bsmart[- ]contracts?\b/gi, ' ')
  const d = clean(j.description), sure = `${clean(j.title)}\n${(d.match(/\b(employment|job) type\b.{0,40}/gi) || []).join('\n')}`, start = d.slice(0, 500)
  return Object.keys(HIRED).filter((k) => HIRED[k].test(sure) || (k === 'contract' ? CONTRACT_IN_TEXT.test(start) : k !== 'internship' && HIRED[k].test(start)))
}
// Stated pay as yearly USD [low, high]; null when no figure can be trusted (no pay, or another currency).
// The page reads pay the same way (payOf in dashboard/index.html); test/page.test.js keeps the two the same.
function payOf(text) {
  const s = String(text || '')
  if (!/\$|USD/i.test(s)) return null
  const per = /month|\/mo\b/i.test(s) ? 12 : /hour|\/hr\b/i.test(s) ? 2080 : 1
  const n = [...s.replace(/(\d),(?=\d{3})/g, '$1').matchAll(/(\d+(?:\.\d+)?)\s*(k\b)?/gi)].map(([, v, k]) => +v * (k ? 1000 : 1) * per).filter((v) => v >= 1e4) // drops "6-month", "100% health"
  return n.length ? [Math.min(n[0], n[1] ?? n[0]), Math.max(n[0], n[1] ?? n[0])] : null
}
// What you ticked (Profile > Search, or the Fetch dialog), as known keys. Nothing ticked means everything is kept.
const picked = (list, known) => (Array.isArray(list) ? list : []).map((x) => String(x).toLowerCase().replace(/[^a-z]/g, '')).filter((x) => known.includes(x))

// Office or hybrid work, as the posting words it, or ''. It rules a job out only for someone who searches for remote
// work (Profile > Search > work type). A title, location or line that also offers remote work is not office work, and
// neither is an on-site step in the interview.
const OFFICE = /\b(hybrid|on-?site|in[- ]office|in[- ]person|office[- ]based)\b/i
const wantsOffice = (rules) => ['onsite', 'either'].includes(String(rules?.workType || '').toLowerCase().replace(/[^a-z]/g, ''))
function office(job, text = '') {
  const head = `${job.title || ''} ${job.location || ''}`, body = String(text || '')
  if (/\bremote/i.test(head)) return ''
  if (OFFICE.test(head)) return head.match(OFFICE)[0]
  // "Location: Hybrid in NYC", "Work model: on-site"
  const label = body.match(/\b(?:location|work(?:place)? (?:model|arrangement|mode|style|type|policy)|workplace)\b\W{0,6}((?:hybrid|on-?site|in[- ]office|in[- ]person)\b.{0,40})/i)
  if (label && !/remote/i.test(label[1])) return label[1].trim()
  if (/remote/i.test(body.slice(0, 400))) return ''
  const days = body.match(/\b(on-?site|in[- ]office|hybrid)\b.{0,60}\b(days?|office)\b/i) // "hybrid, three days a week in the office"
  const place = body.match(/\b(?:[Hh]ybrid|[Oo]n-?[Ss]ite|[Ii]n[- ][Oo]ffice|[Ii]n[- ][Pp]erson)(?: role| position| work)? (?:in|from|at|out of) (?:the |our )?[A-Z][a-z]/) // "on-site in London"
  return (days || place)?.[0] || ''
}

// "Solutions Engineer (Americas)": a place in brackets in the title is where the job is open, when the board gives none.
const placeIn = (title) => [...String(title || '').matchAll(/\(([^)]+)\)/g)].map((m) => m[1]).find((x) => new RegExp(`\\b${PLACE}\\b`, 'i').test(x)) || ''
// Sites you marked "Site blocks my country": a job whose link is on one of them, or a subdomain of one, is never added.
const blockedSite = (url, sites = cfg().rules.blockedSites) => { let h = ''; try { h = new URL(url).hostname.toLowerCase() } catch {} return (sites || []).find((d) => h && (h === d.toLowerCase() || h.endsWith(`.${d.toLowerCase()}`))) || '' }

// Returns a reason to drop the job, or '' to keep it.
function reject(j) {
  const { rules } = cfg()
  if (!j.title || !/^https?:\/\//.test(j.url || '')) return 'broken listing'
  if (!j.company || j.company.trim().length < 2) return 'no company name'
  if (blockedSite(j.url)) return 'site blocks sign-in from your country'
  if (rules.companiesExclude.some((c) => j.company.toLowerCase().includes(c.toLowerCase()))) return 'agency or company you excluded'
  if (!j.posted || (j.source !== 'Company boards' && (Date.now() - new Date(j.posted)) / 864e5 > Number(rules.maxAgeDays))) return 'too old or undated' // a company's own board lists open roles only
  const t = j.title.toLowerCase()
  if (!rules.titleInclude.some((k) => t.includes(k.toLowerCase()))) return 'title not a match'
  if (rules.titleExclude.some((k) => has(t, k))) return 'excluded title'
  // a posting that states no level or no job type could be yours, so only one that states another is dropped
  const levels = picked(rules.levels, LEVELS.map(([k]) => k)), level = levelOf(j.title)
  if (levels.length && level !== 'unstated' && !levels.includes(level)) return 'a level you did not ask for'
  const types = picked(rules.jobTypes, Object.keys(HIRED)), stated = typesOf(j)
  if (types.length && stated.length && !stated.some((x) => types.includes(x))) return 'a job type you did not ask for'
  // most postings state no pay, and those are kept: only one whose stated top is under your floor is dropped
  const floor = Number(rules.minSalary) || 0, pay = floor ? payOf(j.salary) : null
  if (pay && pay[1] < floor) return 'pays less than you asked for'
  const loc = (j.location || '').toLowerCase()
  // with no places set (Profile > Search), no location is ruled out
  if (loc && loc !== 'remote' && rules.locationsOk.length && !rules.locationsOk.some((k) => loc.includes(k.toLowerCase()))) return 'location excludes you'
  if (rules.utcOffset !== '' && j.tz?.length && !j.tz.includes(Number(rules.utcOffset))) return 'timezone excludes you'
  if (!wantsOffice(rules) && office(j, j.description)) return 'office or hybrid work, and you search for remote work'
  if (limits(`${j.title} ${j.description}`, j.location, rules.locationsOk).length) return 'posting text limits who can apply'
  const scam = SCAM.find(([re]) => re.test(j.description))
  return scam ? `scam signal: ${scam[1]}` : ''
}

// ponytail: plain keyword overlap, not understanding. "Score with AI" in the dashboard is the upgrade path per job.
function score(j) {
  const hay = `${j.title} ${j.description}`.toLowerCase(), title = j.title.toLowerCase()
  const matched = cfg().skills.filter((s) => has(hay, s)).sort((a, b) => has(title, b) - has(title, a))
  return { fit: Math.max(3, Math.min(9, 3 + Math.floor(matched.length / 1.5))), matched }
}

async function main({ dry = false } = {}) {
  conf = load()
  try {
    const { rules } = conf
    // Nothing can match without title words, so do not read 800 listings to drop them all.
    if (!rules.titleInclude.length) return console.log('Set the job titles you want on Profile > Search first. The fetch keeps a job only when its title contains one of them.')
    const seen = new Set([...store.jobs.seenAll(), ...store.jobs.list().flatMap(keysOf)])
    const dropped = {}, fresh = []
    const today = new Date().toISOString().slice(0, 10)

    const stats = {}
    const offNames = new Set(store.settings.list('sourcesOff')), off = Object.keys(SOURCES).filter((n) => offNames.has(n))
    if (off.length) console.log(`Turned off on Profile > Sources: ${off.join(', ')}`)
    const results = await Promise.all(Object.entries(SOURCES).filter(([name]) => !offNames.has(name)).map(async ([name, read]) => {
      stats[name] = { read: 0, kept: 0, added: 0 }
      try { const jobs = await read(); console.log(`${name}: ${jobs.length} listings`); stats[name].read = jobs.length; return jobs.map((j) => ({ ...j, source: name })) }
      catch (e) { console.log(`${name}: could not be read (${e.message})`); stats[name].error = e.message; return [] }
    }))

    for (const j of results.flat()) {
      j.location = placeIn(j.title) || j.location // "(Americas)" in the title beats a board's or summary's "Worldwide"
      const why = reject(j)
      const reason = why || (keysOf(j).some((k) => seen.has(k)) ? 'duplicate, or seen before' : '')
      if (reason) { dropped[reason] = (dropped[reason] || 0) + 1; continue }
      const { fit, matched } = score(j)
      // A board that sends a one-line summary can't be keyword-scored; its jobs stay as grey guesses for the script check to read in full.
      if (fit < Number(rules.minScore) && !BRIEF.has(j.source)) { dropped['too few of your skills'] = (dropped['too few of your skills'] || 0) + 1; continue }
      keysOf(j).forEach((k) => seen.add(k))
      stats[j.source].kept++
      fresh.push({
        title: j.title.trim(), company: j.company.trim(), url: j.url, posted: j.posted, found: today,
        workType: /hybrid/i.test(j.location || '') ? 'Hybrid' : /on-?site|in[- ]office/i.test(j.location || '') && !/remote/i.test(j.location) ? 'On-site' : 'Remote', location: !j.location ? 'Not stated: check the posting' : j.location.toLowerCase() === 'remote' ? (j.source === 'Company boards' ? 'Remote (the board names no countries: check the posting)' : 'Not stated: check the posting')
          : j.source === 'We Work Remotely' ? `${j.location} (board tag, often wrong: check the posting)` : j.location.length > 140 ? `${j.location.slice(0, 140).replace(/,[^,]*$/, '')}, and more` : j.location,
        salary: j.salary || '', legit: j.source === 'Company boards' ? `Listed on ${j.company}'s own job board.` : `Listed on ${j.source}.`, source: j.source, scoredBy: 'keywords', fit,
        verdict: `${matched.length} of your skills appear in this posting. Keyword match only: not yet read by AI.`,
        matches: matched.slice(0, 6), gaps: [], status: 'recommended', notes: '',
        // a company's own board sends the whole posting: keep it, so the script check need not fetch the page again
        ...(j.source === 'Company boards' && j.description && { description: `# ${j.title}\n${j.company}, ${j.location || 'location not stated'}\n${j.url}\n\n${j.description}\n` }),
      })
    }
    fresh.sort((a, b) => b.fit - a.fit || b.posted.localeCompare(a.posted))
    const picked = fresh.slice(0, Number(rules.maxPerRun))
    // the store refuses a job that is already listed or was cleaned away, so one that arrived meanwhile is not added twice
    const added = dry ? picked : picked.filter((j) => { const r = store.jobs.add(j); return r.id && !r.existed })

    for (const j of added) stats[j.source].added++
    if (!dry) store.settings.set('sourceStats', { at: new Date().toISOString(), sources: stats })
    for (const [why, n] of Object.entries(dropped).sort((a, b) => b[1] - a[1])) console.log(`  dropped ${n}: ${why}`)
    for (const j of added) console.log(`+ ${j.fit}/10  ${j.company}, ${j.title}  (${j.source}, ${j.posted}, ${j.location})`)
    console.log(`${dry ? 'Would add' : 'Added'} ${added.length} new job${added.length === 1 ? '' : 's'}${fresh.length > picked.length ? ` (${fresh.length - picked.length} more held back by the per-run limit)` : ''}.`)
  } finally { conf = null }
}

if (require.main === module) main({ dry: process.argv.includes('--dry') }).catch((e) => { console.error(e.message); process.exitCode = 1 }).finally(() => store.close())
module.exports = { main, SOURCE_INFO, sourceInfo, has, text, slug, score, RESTRICTED, mine, limits, keysOf, placeIn, blockedSite, boardsFor, SOURCES, reject, office, wantsOffice, summaryPlace, LEVELS, levelOf, typesOf, payOf }
