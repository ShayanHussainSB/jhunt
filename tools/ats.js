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
const SHAPED = /(?<![\w.+#/-])(?:[A-Z][a-z0-9]+(?:[A-Z][a-z0-9]*)+|[A-Za-z][A-Za-z0-9]*(?:[.+#/][A-Za-z0-9+#]+)+\+*|[A-Za-z]\+\+|[A-Z]#|[A-Z]{2,6}[0-9]*|[A-Z][a-z]*[0-9]+[A-Za-z0-9]*)(?![\w+#])/g
const PHRASE = new RegExp(`(?:${SHAPED.source})(?: [A-Z][A-Za-z0-9]+){1,2}(?![\\w+#])`, 'g') // "GitHub Actions", "PCI DSS": a name of two or three words
const MIDLINE = /(?<=[a-z,;:(] )[A-Z][a-z]{2,}(?: [A-Z][a-z]{2,})?(?![\w])/g

// The keywords of one posting, the ones it needs first. `company` and `title` keep the employer's own name and the
// job title's words from counting as skills.
function atsKeywords(description, { company = '', title = '', known = knownSkills(), max = 30 } = {}) {
  const ls = lines(String(description || '')), sec = sections(ls)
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
module.exports = { atsKeywords, atsMatch, knownSkills }
