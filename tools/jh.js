#!/usr/bin/env node
// jh: how an AI agent reads and writes job-hunt data. It goes through the same storage layer as the dashboard,
// checks everything it is given, and has no way to delete. Answers are JSON on stdout; a problem is one line on
// stderr and exit code 1. To save something, write it to a JSON file and pass the file's path.
//
//   node tools/jh.js context                       who the person is: profile, facts, preferences, search rules, GitHub
//   node tools/jh.js jobs [--status <status>]      every job (without the long fields)
//   node tools/jh.js job <id>                      one job in full: description, keywords, changes
//   node tools/jh.js job-add <file.json> [--asked] add a job; answers with the listed job's id when it is already there
//   node tools/jh.js job-update <id> <file.json>   set fields on a job
//   node tools/jh.js ats <id>                      the posting's keywords read by script, and which the master resume has and lacks
//   node tools/jh.js app-dir <id>                  the folder for that job's resume and cover letter (made if missing)
//   node tools/jh.js profile-save <file.json>      save the profile sections the file gives; the others stay as they are
//   node tools/jh.js doc-save <name> <file>        preferences | clarifications | original
//   node tools/jh.js setting-save <key> <file.json> vocabulary | categories | customSources
const fs = require('node:fs')
const path = require('node:path')
const store = require('../store')

const DOCS = ['preferences', 'clarifications', 'original']
class Problem extends Error {}
// The settings an agent may save, each with a check that returns the cleaned value or says what is wrong.
// The dashboard, the fetch and the scorer all read these, so a wrong shape must never get in.
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const rows = (v, what) => { if (!Array.isArray(v) || !v.every((x) => x && typeof x === 'object' && !Array.isArray(x))) throw new Problem(what); return v }
const SETTINGS = {
  vocabulary(v) {
    if (!Array.isArray(v) || !v.every((x) => typeof x === 'string')) throw new Problem('vocabulary must be a list of words, for example ["Triage", "ICU"]')
    return [...new Map(v.map((x) => x.trim().slice(0, 80)).filter(Boolean).map((x) => [x.toLowerCase(), x])).values()].slice(0, 400)
  },
  categories(v) {
    return rows(v, 'categories must be a list of { "key", "label", "pattern" }').slice(0, 12).map((c) => {
      const key = str(c.key, 30), label = str(c.label, 60), pattern = str(c.pattern, 300)
      if (!/^[a-z0-9-]+$/.test(key) || !label) throw new Problem('Each category needs a "key" of lower-case letters, digits or hyphens, and a "label"')
      try { new RegExp(pattern, 'i') } catch { throw new Problem(`The pattern of category "${key}" is not a valid rule. Use lower-case words joined with |`) }
      return { key, label, pattern }
    })
  },
  customSources(v) {
    return rows(v, 'customSources must be a list of { "name", "about", "cost", "costNote" }').slice(0, 12).map((c) => {
      const name = str(c.name, 60), cost = c.cost === undefined ? 'free' : c.cost
      if (!name) throw new Problem('Each job site needs a "name"')
      if (!['free', 'extras', 'paid'].includes(cost)) throw new Problem(`The cost of "${name}" must be "free", "extras" or "paid"`)
      return { name, about: str(c.about, 300), cost, costNote: str(c.costNote, 300) }
    })
  },
}
const text = (file) => { try { return fs.readFileSync(file, 'utf8') } catch { throw new Problem(`Cannot read ${file}`) } }
const json = (file) => { const t = text(file); try { return JSON.parse(t) } catch { throw new Problem(`${file} is not valid JSON`) } }
const need = (v, what) => { if (!v) throw new Problem(`Missing ${what}. Run node tools/jh.js with no arguments to see the commands.`); return v }

const commands = {
  context() {
    const profile = store.profile.read(), g = store.snapshots.get('github')
    const scratch = path.join(store.dataDir(), 'tmp')
    fs.mkdirSync(scratch, { recursive: true })
    return {
      name: (profile.fields.find((f) => /name/i.test(f.label || ''))?.value || '').trim(),
      today: new Date().toISOString().slice(0, 10),
      scratch, // write the JSON files you pass to job-add, job-update and the save commands here
      profile,
      docs: Object.fromEntries([...DOCS, 'linkedin'].map((d) => [d, store.docs.get(d, '')])), // linkedin: text of the profile PDF given during onboarding
      // the snapshot can be large: totals, languages and the 30 repos with the most of the person's commits are enough to cite
      github: g && { syncedAt: store.snapshots.at('github'), login: g.login, totals: g.totals, languages: g.languages, npm: g.npm,
        repos: [...(g.repos || [])].sort((a, b) => (b.myCommits || 0) - (a.myCommits || 0)).slice(0, 30) },
      search: profile.search[0] || {},
      sourcesOff: store.settings.list('sourcesOff'),
      customSources: store.settings.list('customSources'),
      masterResume: path.join(store.masterDir(), 'resume.md'),
    }
  },
  jobs(args) { const i = args.indexOf('--status'); return store.jobs.list(i >= 0 ? { status: need(args[i + 1], 'a status after --status') } : {}) },
  job([id]) { const j = store.jobs.get(need(id, 'a job id'), { full: true }); if (!j) throw new Problem(`No job with id ${id}`); return j },
  'job-add'(args) { return store.jobs.add(json(need(args.find((a) => !a.startsWith('--')), 'a JSON file')), { asked: args.includes('--asked') }) },
  'job-update'([id, file]) { return store.jobs.update(need(id, 'a job id'), json(need(file, 'a JSON file'))) },
  // The ATS check done before any writing: free, so a tailoring run starts from what is missing instead of finding it out.
  ats([id]) {
    const job = commands.job([id]), { atsKeywords, atsMatch } = require('./ats.js')
    const keywords = atsKeywords(job.description, job), master = path.join(store.masterDir(), 'resume.md')
    if (!keywords.length) return { keywords: [], note: job.description ? 'The script found no keywords in this posting. List them yourself.' : 'This job has no saved description yet. Save it first, then run this again.' }
    return { keywords, masterResume: atsMatch(fs.existsSync(master) ? fs.readFileSync(master, 'utf8') : '', keywords),
      note: 'Read by script from the posting, no AI. Add any hard keyword it missed and drop any that is not a skill, tool, method or qualification.' }
  },
  'app-dir'([id]) {
    const dir = store.appDir(need(id, 'a job id'))
    if (!dir || id === 'master' || !store.jobs.get(id)) throw new Problem(`No job with id ${id}`)
    fs.mkdirSync(dir, { recursive: true })
    const master = path.join(store.masterDir(), 'resume.md'), mine = path.join(dir, 'resume.md')
    if (!fs.existsSync(mine) && fs.existsSync(master)) fs.copyFileSync(master, mine)
    return dir
  },
  'profile-save'([file]) { store.profile.write(json(need(file, 'a JSON file'))); return { ok: true } },
  'doc-save'([name, file]) {
    if (!DOCS.includes(name)) throw new Problem(`doc-save takes one of: ${DOCS.join(', ')}`)
    store.docs.set(name, text(need(file, 'a file'))); return { ok: true }
  },
  'setting-save'([key, file]) {
    if (!Object.hasOwn(SETTINGS, key)) throw new Problem(`setting-save takes one of: ${Object.keys(SETTINGS).join(', ')}`)
    store.settings.set(key, SETTINGS[key](json(need(file, 'a JSON file')))); return { ok: true }
  },
}

function main([name, ...args]) {
  if (!name) { console.log(fs.readFileSync(__filename, 'utf8').split('\n').filter((l) => /^\/\/ {3}node/.test(l)).map((l) => l.slice(5)).join('\n')); return }
  if (!commands[name]) throw new Problem(`Unknown command "${name}". Run node tools/jh.js with no arguments to see the commands.`)
  console.log(JSON.stringify(commands[name](args), null, 2))
}

try { main(process.argv.slice(2)) } catch (e) {
  if (!(e instanceof Problem) && !(e instanceof store.StoreError)) throw e
  console.error(e.message)
  process.exitCode = 1
} finally { store.close() }
