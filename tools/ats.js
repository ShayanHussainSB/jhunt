// ATS keywords with no AI: the words an applicant tracking system is likely to filter a resume on, read from the
// posting itself. Free and instant, so every job has an ATS match from the moment its text is known; tailoring with
// AI later writes a fuller list in its place.
//   node tools/ats.js <job id>      print the keywords found for one job
// Two ways a word is found, in the lines that state what the job needs (all lines when a posting has no such part):
//   1. it is a known skill: one of yours, one in your saved word list, or one in the built-in list of common tools
//   2. it is written like a name: PostgreSQL, Node.js, CI/CD, AWS, S3, or a capitalised word in the middle of a line
// ponytail: the second way is shape, not meaning, so it can pick up a product or place name that is no skill. The
// stop list below takes the common ones out; an AI-tailored job replaces this list with a read one.
const { lines, sections } = require('./score_jobs.js')
const { has } = require('./fetch_jobs.js')
const store = require('../store')
const COMMON = require('./presets/software.json').vocabulary

const STOP = new Set(`a an the and or of in on at to for with by from as is are be you your we our us they their it its this that these those will can may must should have has had do does not no yes
  about who what why how when where which all any each every more most some such other than then also etc via per plus within across over under into out up
  experience experienced years year months month strong excellent good great solid proven deep proficiency proficient knowledge familiarity familiar understanding ability able skills skill
  work working team teams role job position company candidate candidates requirements required preferred qualifications responsibilities benefits bonus nice ideal ideally minimum
  bachelor bachelors master masters degree phd bs ba ms msc bsc mba equivalent english fluent native remote hybrid onsite office full part time senior junior staff lead principal
  monday tuesday wednesday thursday friday january february march april june july august september october november december
  us usa uk eu emea apac latam europe america american european canada india asia africa australia germany france spain
  inc llc ltd gmbh co corp pto usd eur gbp ceo cto cfo coo vp hr faq tbd asap eoe`.split(/\s+/))
// Every piece of this can be read one way only, so a strange posting cannot make it think for ever.
const SHAPED = /(?<![\w.+#/-])(?:[A-Z][a-z0-9]+(?:[A-Z][a-z0-9]*)+|[A-Za-z][A-Za-z0-9]*(?:[./][A-Za-z0-9]+)+[+#]{0,2}|[A-Za-z]\+\+|[A-Z]#|[A-Z]{2,6}[0-9]*|[A-Z][a-z]*[0-9]+[A-Za-z0-9]*)(?![\w+#])/g
const PHRASE = new RegExp(`(?:${SHAPED.source})(?: [A-Z][A-Za-z0-9]+){1,2}(?![\\w+#])`, 'g') // "GitHub Actions", "PCI DSS": a name of two or three words
const MIDLINE = /(?<=[a-z,;:(] )[A-Z][a-z]{2,}(?: [A-Z][a-z]{2,})?(?![\w])/g

// The keywords of one posting, the ones it needs first. `company` and `title` keep the employer's own name and the
// job title's words from counting as skills.
function atsKeywords(description, { company = '', title = '', known = knownSkills(), max = 30 } = {}) {
  const ls = lines(String(description || '').slice(0, 60000)), sec = sections(ls)
  const parts = sec.need.length + sec.nice.length ? [sec.need, sec.nice] : [ls.length > 5 ? ls.slice(3) : ls, []] // no "requirements" part: the whole text, without its heading lines
  const own = `${company} ${title}`.toLowerCase(), whole = ls.join('\n').toLowerCase(), found = new Map() // lower-case word -> { word, rank }
  const add = (word, rank) => {
    const w = word.trim().replace(/[.,;:]+$/, ''), k = w.toLowerCase()
    if (w.length < 2 || w.length > 40 || STOP.has(k) || k.split(' ').every((x) => STOP.has(x)) || (k.length > 2 && own.split(/[^a-z0-9+#.]+/).includes(k)) || /^\d+$/.test(w)) return
    const f = found.get(k)
    if (!f || rank < f.rank) found.set(k, { word: f && /[A-Z]/.test(f.word) ? f.word : w, rank })
  }
  parts.forEach((items, nice) => {
    const text = items.join('\n'), low = text.toLowerCase()
    for (const k of known) if (has(low, k.toLowerCase()) && (k !== 'Go' || /\bGo\b|golang/i.test(text))) add(k, nice * 2)
    for (const m of text.match(PHRASE) || []) add(m, nice * 2 + 1)
    for (const m of text.match(SHAPED) || []) add(m, nice * 2 + 1)
    for (const m of text.match(MIDLINE) || []) add(m, nice * 2 + 1)
  })
  const count = (k) => whole.split(k).length - 1
  // "React" beside "React Native", "Node" beside "Node.js", "GitHub" in "GitHub Actions": the longer name stands for both
  const all = [...found.entries()], kept = all.filter(([k]) => !all.some(([o]) => o !== k && o.length > k.length && o.includes(k) && (o.startsWith(k + ' ') || o.endsWith(' ' + k) || o.startsWith(k + '.') || o.startsWith(k + '/'))))
  return kept.sort(([a, x], [b, y]) => x.rank - y.rank || count(b) - count(a)).slice(0, max).map(([, v]) => v.word)
}
function knownSkills() {
  const mine = store.profile.read().skills.flatMap((g) => g.items || []), saved = store.settings.list('vocabulary').filter((w) => typeof w === 'string')
  return [...new Map([...mine, ...saved, ...COMMON].map((k) => String(k).trim()).filter((k) => k.length > 1).map((k) => [k.toLowerCase(), k])).values()]
}

if (require.main === module) {
  const job = store.jobs.get(process.argv[2] || '', { full: true })
  if (!job) { console.error('Give a job id: node tools/ats.js <job id>'); process.exitCode = 1 } else console.log(atsKeywords(job.description, job).join('\n') || 'No keywords found: this job has no saved posting text yet.')
  store.close()
}
// How one resume stands against one job's keywords: which it holds, which it lacks, and the share.
function atsMatch(resumeText, keywords) {
  const hay = String(resumeText || '').toLowerCase(), have = keywords.filter((k) => has(hay, k.toLowerCase()))
  return { percent: keywords.length ? Math.round(have.length / keywords.length * 100) : null, have, missing: keywords.filter((k) => !have.includes(k)) }
}

// ---- The full ATS check: one report on one resume for one job. Four things are weighed, 100 points in all:
//   keywords (60)  a required one counts double a nice-to-have; one used in a bullet of your work counts in full,
//                  one that is only listed (skills, summary) counts for 6 tenths, a missing one for nothing
//   the PDF (20)   the finished PDF is read back as an ATS reads it: your name, your email, the section headings
//                  and every keyword must still be there as text, in 2 pages or fewer
//   job title (10) the posting's title words are in your headline or summary
//   years (10)     the years the posting asks for against the years your profile states; left out when either is unknown
// Everything is counted from the text. Nothing here is a promise about one company's ATS: it is what they all need.
const norm = (s) => String(s || '').normalize('NFKC').replace(/[‘’]/g, "'").replace(/-\n(?=[a-z])/g, '').replace(/\s+/g, ' ').toLowerCase()
const TITLE_STOP = /^(senior|sr|junior|jr|staff|lead|principal|remote|hybrid|the|and|for|with|of|in|at|ii|iii|i|contract|full|part|time)$/
function atsReport({ resume = '', pdfText = null, pages = 0, job = {}, keywords = [], years = 0 }) {
  const md = String(resume), low = md.toLowerCase(), ls = md.split('\n')
  // bullets of your work: every bullet outside the sections that only list things
  let listing = false
  const bullets = ls.filter((l) => { if (l.startsWith('## ')) listing = /skill|technolog|tools|certif|language|education|interest/i.test(l); return !listing && l.trim().startsWith('- ') }).join('\n').toLowerCase()
  const top = md.split(/^## /m).slice(0, 2).join('\n').toLowerCase() // the header, and the first section (the summary)
  const sec = sections(lines(String(job.description || ''))), niceText = sec.nice.join('\n').toLowerCase(), needText = sec.need.join('\n').toLowerCase()
  const words = keywords.map((word) => {
    const k = word.toLowerCase(), need = !(has(niceText, k) && !has(needText, k))
    return { word, need, where: holds(bullets, k) ? 'bullet' : holds(low, k) ? 'listed' : 'missing' }
  })
  // A keyword of three words or more ("high-availability cloud infrastructure") is rarely written the same way twice:
  // it is held when each of its telling words is there.
  function holds(hay, k) { const ws = k.split(/[^a-z0-9+#.]+/).filter((w) => w.length > 3 && !STOP.has(w)); return has(hay, k) || (k.split(/\s+/).length >= 3 && ws.length >= 2 && ws.every((w) => has(hay, w))) }
  const weight = (w) => (w.need ? 2 : 1), credit = { bullet: 1, listed: 0.6, missing: 0 }
  const kwOf = words.reduce((n, w) => n + weight(w), 0), kwGot = words.reduce((n, w) => n + weight(w) * credit[w.where], 0)
  const parts = [], fixes = []
  const missingNeed = words.filter((w) => w.need && w.where === 'missing').map((w) => w.word), listedOnly = words.filter((w) => w.need && w.where === 'listed').map((w) => w.word)
  if (words.length) parts.push({ key: 'keywords', name: 'Keywords', of: 60, got: Math.round(60 * kwGot / kwOf),
    note: `${words.filter((w) => w.where !== 'missing').length} of ${words.length} are in your resume, ${words.filter((w) => w.where === 'bullet').length} of them in a bullet of your work.` })
  if (missingNeed.length) fixes.push(`Required and missing: ${missingNeed.slice(0, 6).join(', ')}. Add each one that is true for you, in the bullet where you used it.`)
  if (listedOnly.length) fixes.push(`Only listed, never shown in your work: ${listedOnly.slice(0, 5).join(', ')}. Name ${listedOnly.length > 1 ? 'them' : 'it'} in a bullet: keywords in context count for more.`)

  // the PDF, read back
  const heads = (md.match(/^## .*/gm) || []).map((h) => h.slice(3).trim()), name = (ls.find((l) => l.startsWith('# ')) || '').slice(2).trim(), email = (md.match(/[^\s@|()]+@[^\s@|()]+\.[a-z]{2,}/i) || [])[0] || ''
  const std = [['Experience', /experience|employment|work history/i], ['Education', /education/i], ['Skills', /skills/i]].filter(([, re]) => !heads.some((h) => re.test(h))).map(([n]) => n)
  const pdf = { read: pdfText !== null, pages, problems: [] }
  if (pdfText !== null) {
    const t = norm(pdfText), lost = words.filter((w) => w.where !== 'missing' && !holds(t, w.word.toLowerCase())).map((w) => w.word)
    const checks = [
      [t.length > 200, 'The PDF holds almost no text an ATS can read. Save the resume again to rebuild it.'],
      [!!name && t.includes(norm(name)), 'Your name could not be read from the PDF.'],
      [!!email && t.includes(email.toLowerCase()), email ? 'Your email could not be read from the PDF.' : 'There is no email address in your resume header. An ATS files a resume by it.'],
      [!std.length && heads.every((h) => t.includes(norm(h))), std.length ? `No ${std.join(' or ')} section. ATS parsers look for those exact headings.` : 'A section heading could not be read from the PDF.'],
      [!lost.length, `In your resume but not readable in the PDF: ${lost.slice(0, 5).join(', ')}. Write ${lost.length > 1 ? 'them' : 'it'} as plain text, with no special symbols.`],
      [pages > 0 && pages <= 2, `The PDF is ${pages} pages. Cut it to 2: many ATS previews, and most recruiters, stop there.`],
    ]
    pdf.problems = checks.filter(([ok]) => !ok).map(([, say]) => say)
    parts.push({ key: 'pdf', name: 'The PDF reads cleanly', of: 20, got: Math.round(20 * checks.filter(([ok]) => ok).length / checks.length),
      note: pdf.problems.length ? `${pdf.problems.length} of ${checks.length} checks failed when the PDF was read back.` : 'Read back as an ATS reads it: your name, email, headings and every keyword are there as text.' })
    fixes.unshift(...pdf.problems)
  }

  const titleWords = [...new Set(String(job.title || '').toLowerCase().split(/[^a-z0-9+#.]+/).filter((w) => w.length > 1 && !TITLE_STOP.test(w)))]
  if (titleWords.length) {
    const hit = titleWords.filter((w) => has(top, w))
    parts.push({ key: 'title', name: 'Job title', of: 10, got: Math.round(10 * hit.length / titleWords.length), note: hit.length === titleWords.length ? 'Your headline and summary use the posting\'s job title.' : `Not in your headline or summary: ${titleWords.filter((w) => !hit.includes(w)).join(', ')}.` })
    if (hit.length < titleWords.length) fixes.push(`Put the job title's own words in your headline or summary where they are true: ${titleWords.filter((w) => !hit.includes(w)).join(', ')}.`)
  }
  const asked = Math.max(0, ...[...String(job.description || '').matchAll(/(\d{1,2})\s*\+?\s*(?:years?|yrs?)(?! old)/gi)].map((m) => Number(m[1])).filter((n) => n <= 20))
  if (asked && years) {
    parts.push({ key: 'years', name: 'Years of experience', of: 10, got: years >= asked ? 10 : Math.round(10 * years / asked), note: `The posting asks for ${asked}; your profile states ${years}.` })
    if (years < asked) fixes.push(`The posting asks for ${asked} years and your profile states ${years}. An ATS question may ask this outright: answer it as it is.`)
  }
  const of = parts.reduce((n, p) => n + p.of, 0), got = parts.reduce((n, p) => n + p.got, 0)
  return { score: of ? Math.round(100 * got / of) : null, parts, keywords: words, pdf, fixes: fixes.slice(0, 6) }
}
module.exports = { atsKeywords, atsMatch, atsReport, knownSkills }
