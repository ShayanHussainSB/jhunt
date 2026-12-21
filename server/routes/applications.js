// One application: the resume editor's files, the PDF, quick answers for the form, and saving a job from a job page.
const fs = require('node:fs')
const path = require('node:path')
const express = require('express')
const store = require('../../store')
const { score, has } = require('../../tools/fetch_jobs.js')
const { analyze, evidence, lines } = require('../../tools/score_jobs.js')
const { atsKeywords, atsReport } = require('../../tools/ats.js')
const { findJob } = require('../services/extension.js')
const { spawnSync } = require('node:child_process')
const agents = require('../services/agents.js')
const runner = require('../services/runner.js')
const assist = require('../services/assist.js')
const { answerPrompt } = require('../services/prompts.js')
const { TEMPLATES, templateOf, pdfPages, pdfOf, rebuildPdf } = require('../services/pdf.js')
const { trash } = require('../services/cleanup.js')
const { readLink } = require('../services/link.js')
const { ROOT, json, readText, jobName, today, remember, hasResume } = require('../lib.js')

// Everything the review-and-apply page needs for one job. Keywords come from the agent's list when it wrote one.
function application(id) {
  const dir = store.appDir(id)
  if (!dir) return null
  const job = id === 'master' ? null : store.jobs.get(id, { full: true }), jd = job?.description || ''
  // Tailoring with AI writes the posting's keyword list. Until then the script reads them from the posting, so the
  // ATS match is there from the start and also names what the resume lacks.
  const byAi = Array.isArray(job?.keywords) && job.keywords.length > 0
  const keywords = byAi ? job.keywords : atsKeywords(jd, { company: job?.company, title: job?.title })
  const pdf = pdfOf(id)
  return {
    id, jd, keywords: [...new Set(keywords.map(String))].slice(0, 60), keywordsBy: byAi ? 'ai' : 'script',
    master: id === 'master' ? '' : readText(path.join(store.masterDir(), 'resume.md')),
    changes: Array.isArray(job?.changes) ? job.changes : [],
    template: templateOf(id), pdfPages: pdfPages(path.join(dir, pdf || 'none.pdf')), pdf,
    resume: readText(path.join(dir, 'resume.md')), cover: readText(path.join(dir, 'cover-letter.md')),
    prev: readText(path.join(dir, 'resume.prev.md')), prep: readText(path.join(dir, 'interview-prep.md')),
  }
}

const router = express.Router()

router.get('/api/application', (req, res) => {
  const a = application(req.query.id)
  a ? res.json(a) : res.status(404).json({ error: 'No such application.' })
})

router.post('/api/appfile', json, (req, res) => {
  const b = req.body, dir = store.appDir(b.id), bad = (code, error) => res.status(code).json({ error })
  const prev = dir && path.join(dir, 'resume.prev.md')
  if (dir && ['undo', 'keep'].includes(b.name) && fs.existsSync(prev)) { // an AI change to the resume: put the old text back, or accept the new
    if (b.name === 'undo') fs.copyFileSync(prev, path.join(dir, 'resume.md'))
    fs.rmSync(prev)
    return res.json(b.name === 'undo' ? rebuildPdf(b.id) : { ok: true })
  }
  if (b.id !== 'master' && !store.jobs.get(b.id)) return bad(404, 'No such job.')
  if (dir && b.name === 'template') {
    if (!TEMPLATES.includes(b.text)) return bad(400, 'Unknown template.')
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'template.txt'), b.text + '\n')
    return res.json(hasResume(b.id) ? rebuildPdf(b.id) : { ok: true })
  }
  if (!dir || !['resume.md', 'cover-letter.md'].includes(b.name) || typeof b.text !== 'string') return bad(400, 'Unknown file.')
  if (b.name === 'resume.md' && !b.text.trim()) return bad(400, 'The resume cannot be empty.')
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, b.name), b.text.slice(0, 200000))
  if (b.id === 'master' && b.name === 'resume.md') remember('Master resume edited')
  res.json(b.name === 'resume.md' ? rebuildPdf(b.id) : { ok: true, message: 'Cover letter saved' })
})

// One tailored resume: its whole folder goes to the Trash, the job stays.
router.post('/api/delete-resume', json, (req, res) => {
  const { id } = req.body, dir = id !== 'master' && store.appDir(id)
  if (!dir) return res.status(400).json({ error: 'Unknown job.' })
  if (!fs.existsSync(dir)) return res.status(404).json({ error: 'That resume is already gone.' })
  const { run, queue } = runner.state()
  if ((run.running && run.arg === id) || queue.some((r) => r.action === 'revise' && r.arg === id)) return res.status(409).json({ error: 'A run is working on this resume, or waiting to. Wait for it to finish, or take it out of the queue.' })
  trash(dir)
  const job = store.jobs.get(id)
  if (job) store.jobs.update(id, { claims: [], ...(job.status === 'ready' && { status: 'recommended' }) }) // the claims were about this resume, and nothing is left to send
  remember(`Tailored resume for ${job ? jobName(job) : id} moved to the Trash`, job?.id)
  res.json({ ok: true })
})

// One job you brought yourself: checked, added to Recommended, and sent to the free script check. [status, body].
function saveJob(b) {
  const f = (k, n) => String(b[k] || '').replace(/\s+/g, ' ').trim().slice(0, n)
  const title = f('title', 200), company = f('company', 120), link = f('url', 1000), location = f('location', 200)
  const text = String(b.description || '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, 40000)
  if (!title || !company) return [400, { error: 'A job needs a title and a company.' }]
  if (!/^https?:\/\//.test(link) || !URL.canParse(link)) return [400, { error: 'The job link must be a full web address, starting with http.' }]
  const host = new URL(link).hostname.replace(/^www\./, ''), source = /(^|\.)linkedin\./.test(host) ? 'LinkedIn' : /(^|\.)indeed\./.test(host) ? 'Indeed' : host
  const { fit, matched } = score({ title, description: text })
  const job = { title, company, url: link, posted: /^\d{4}-\d{2}-\d{2}/.test(b.posted || '') ? b.posted.slice(0, 10) : today(), found: today(),
    workType: /remote/i.test(`${location} ${title}`) ? 'Remote' : 'Not stated', location: location || 'Not stated: check the posting', salary: f('salary', 200),
    legit: `Saved by you from ${source}.`, source, scoredBy: 'keywords', fit, verdict: `${matched.length} of your skills appear in this posting. Keyword match only: the script check reads it next.`,
    matches: matched.slice(0, 6), gaps: [], status: 'recommended', notes: '',
    ...(text && { description: `# ${title}\n${company}${location ? `, ${location}` : ''}\n${link}\n\n${text}\n` }) }
  const r = store.jobs.add(job, { asked: true }) // you picked this job yourself, so it may come back after a clean-up
  if (r.existed) return [200, { id: r.id, existed: true }]
  remember(`Saved ${jobName(job)} from ${source}`, r.id)
  runner.enqueue('rules', r.id, 'script')
  return [200, { id: r.id }]
}
// A posting you saved with the Save to Jhunt bookmark, from any job page.
router.post('/api/addjob', json, (req, res) => { const [code, body] = saveJob(req.body); res.status(code).json(body) })

// One job as the browser extension shows it.
const brief = (j) => ({ id: j.id, title: j.title, company: j.company, status: j.status, fit: j.fit ?? null, scoredBy: j.scoredBy || '', notFit: j.notFit || '', resume: hasResume(j.id) })
// Is the job on this page in your list, and where does it stand? Asked by the browser extension.
router.post('/api/lookup', json, (req, res) => {
  const [j, how] = findJob({ url: String(req.body.url || ''), title: String(req.body.title || ''), company: String(req.body.company || '') })
  res.json({ job: j ? brief(j) : null, how })
})

// What the browser extension shows on a job page before anything is saved: the free script check's reading of the
// posting (fit, what you have, the gaps, whether you can apply), and how many of the posting's keywords your master
// resume already holds. Nothing is stored. A page with too little text to judge says so.
router.post('/api/insight', json, (req, res) => {
  const b = req.body, f = (k, n) => String(b[k] || '').replace(/\s+/g, ' ').trim().slice(0, n)
  const job = { title: f('title', 200), company: f('company', 120), location: f('location', 200), url: f('url', 1000) }
  const text = String(b.description || '').slice(0, 40000), [j] = findJob(job)
  const listed = j ? brief(j) : null
  if (!job.title || text.trim().length < 200) return res.json({ listed, thin: true })
  const ev = evidence(), r = analyze(lines(text), job, ev)
  const resume = readText(path.join(store.masterDir(), 'resume.md')).toLowerCase()
  const asked = atsKeywords(text, job), have = asked.filter((k) => has(resume, k.toLowerCase()))
  res.json({ listed, fit: r.fit, verdict: r.verdict, matches: r.matches, gaps: r.gaps, notFit: r.notFit || '',
    ats: asked.length >= 4 && resume ? { pct: Math.round(have.length / asked.length * 100), have: have.length, of: asked.length, missing: asked.filter((k) => !have.includes(k)).slice(0, 8) } : null })
})

// The full ATS check, in one press: the saved resume's PDF is rebuilt if it is missing or older than the resume, read
// back as text the way an ATS reads it, and weighed with the keywords, the job title and the years the posting asks for.
router.post('/api/ats', json, (req, res) => {
  const id = req.body.id, job = typeof id === 'string' ? store.jobs.get(id, { full: true }) : null, dir = job && store.appDir(id)
  if (!job || !hasResume(id)) return res.status(404).json({ error: 'No resume for that job yet.' })
  const md = path.join(dir, 'resume.md'), age = (f) => { try { return fs.statSync(f).mtimeMs } catch { return 0 } }
  let pdf = pdfOf(id), built = null
  if (!pdf || age(path.join(dir, pdf)) < age(md)) { built = rebuildPdf(id); pdf = pdfOf(id) }
  const file = pdf ? path.join(dir, pdf) : '', read = file ? spawnSync('python3', [path.join(ROOT, 'tools/pdf_text.py'), file], { encoding: 'utf8', timeout: 60e3 }) : null
  const byAi = Array.isArray(job.keywords) && job.keywords.length > 0
  const report = atsReport({ resume: readText(md), pdfText: read && read.status === 0 ? read.stdout : null, pages: file ? pdfPages(file) : 0, job,
    keywords: (byAi ? job.keywords.map(String) : atsKeywords(job.description, job)).slice(0, 60), years: evidence().years })
  // why the PDF could not be read back, in words: no PDF could be built, or the reader's library is not installed
  if (!report.pdf.read) report.pdf.why = !file ? (built?.message || 'The PDF could not be built.') : /pypdf/.test(read?.stderr || '') ? 'Reading the PDF back needs python3 with pypdf (pip install -r requirements.txt).' : 'The PDF could not be read back.'
  res.json({ ...report, keywordsBy: byAi ? 'ai' : 'script', checkedAt: new Date().toISOString() })
})

// A job link you pasted. The job is listed straight away when its page can be read, so you see it before any AI run
// starts. A page that cannot be read comes back as { needs: true }: the page then asks you for what is missing.
router.post('/api/addlink', json, async (req, res) => {
  const url = String(req.body.url || '').trim().slice(0, 1000)
  if (!/^https?:\/\//.test(url) || !URL.canParse(url)) return res.status(400).json({ error: 'The job link must be a full web address, starting with http.' })
  const keys = store.keysOf({ url }), listed = store.jobs.list().find((j) => store.keysOf(j).some((k) => keys.includes(k)))
  if (listed) return res.json({ id: listed.id, existed: true })
  const found = await readLink(url)
  if (!found.title || !found.company) return res.json({ needs: true, url, ...found })
  const [code, body] = saveJob({ ...found, url })
  res.status(code).json(body)
})

// Quick answers for application forms: one short agent call with every tool turned off, so it can only write text.
router.post('/api/answer', json, async (req, res) => {
  const b = req.body, q = String(b.question || '').trim().slice(0, 2000), letter = String(b.text || '').trim().slice(0, 6000)
  if (b.mode === 'form') { const [code, body] = await formAnswers(b); return res.status(code).json(body) }
  if (b.mode === 'followup' && !(typeof b.id === 'string' && store.jobs.get(b.id))) return res.status(404).json({ error: 'No such job.' })
  if (b.mode === 'followup' ? false : b.mode === 'cover' ? !letter : !q) return res.status(400).json({ error: b.mode === 'cover' ? 'Write or paste a cover letter first.' : 'Paste a question first.' })
  if (b.id && !/^[a-z0-9-]+$/.test(b.id)) return res.status(400).json({ error: 'Unknown job.' })
  const [code, body] = await agents.oneShot(answerPrompt(b, q, letter), { action: b.mode === 'cover' ? 'cover' : 'answer' })
  res.status(code).json(body)
})

// Every question on one application form, answered in one call. Each comes back as text, "" where the facts do not
// say: the box is left for you. An answer to a question with options must be one of its options.
async function formAnswers(b) {
  const qs = (Array.isArray(b.questions) ? b.questions : []).slice(0, 40).map((x) => ({ q: String(x?.q || '').replace(/\s+/g, ' ').trim().slice(0, 500),
    ...(Array.isArray(x?.options) && x.options.length && { options: x.options.slice(0, 40).map((o) => String(o).replace(/\s+/g, ' ').trim().slice(0, 200)) }) }))
  if (!qs.length || qs.some((x) => !x.q)) return [400, { error: 'No questions to answer.' }]
  if (b.id && !(typeof b.id === 'string' && /^[a-z0-9-]+$/.test(b.id) && store.jobs.get(b.id))) return [404, { error: 'No such job.' }]
  const [code, body] = await agents.oneShot(answerPrompt({ mode: 'form', id: b.id, questions: qs }), { action: 'answer', ms: 180e3 })
  if (code !== 200) return [code, body]
  let list = null
  try { list = JSON.parse(String(body.text).replace(/^[^[]*/, '').replace(/[^\]]*$/, '')) } catch {}
  if (!Array.isArray(list)) return [502, { error: 'The AI did not answer in the expected shape. Try again.' }]
  return [200, { answers: qs.map((x, i) => { const a = String(list[i] ?? '').trim(); return !x.options || x.options.includes(a) ? a : (x.options.find((o) => o.toLowerCase() === a.toLowerCase()) || '') }) }]
}

// A quick edit of one piece of your text (shorter, stronger, fix the wording, or a change you ask for). No tools: text in, text out.
router.post('/api/assist', json, async (req, res) => {
  const [code, body] = await assist.run(req.body)
  res.status(code).json(body)
})

module.exports = { router, application, brief }
