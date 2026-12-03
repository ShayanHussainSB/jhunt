// Resume templates and PDFs. tools/resume_templates.json is shared with tools/resume_pdf.py and the page's live preview.
const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const store = require('../../store')
const { ROOT, listDir, readText } = require('../lib.js')

const TEMPLATE_INFO = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/resume_templates.json'), 'utf8'))
const TEMPLATES = Object.keys(TEMPLATE_INFO)

// Each resume can pick its own template; one without a choice follows the master's.
// The choice is a template.txt beside the resume, where the PDF builder also reads it.
const templateOf = (id) => [store.appDir(id), store.masterDir()].map((dir) => readText(path.join(dir || '', 'template.txt')).trim()).find((t) => TEMPLATES.includes(t)) || 'classic'
// Page count read from the PDF itself: the browser preview can only estimate it.
const pdfPages = (file) => { try { return (fs.readFileSync(file, 'latin1').match(/\/Type\s*\/Page[^s]/g) || []).length } catch { return 0 } }
const pdfOf = (id) => listDir(store.appDir(id), /\.pdf$/)[0] || ''

function rebuildPdf(id) {
  const dir = store.appDir(id), job = store.jobs.get(id)
  const name = store.profile.read().fields.find((f) => /name/i.test(f.label))?.value || 'Resume'
  const pdf = pdfOf(id) || `${name}_Resume${id === 'master' ? '' : `_${job?.company || id}`}.pdf`.replace(/[^A-Za-z0-9._-]+/g, '_')
  const r = spawnSync('python3', ['tools/resume_pdf.py', path.join(dir, 'resume.md'), path.join(dir, pdf)], { cwd: ROOT, env: { ...process.env, JOBHUNT_DATA: store.dataDir() }, encoding: 'utf8' })
  return { ok: r.status === 0, pages: pdfPages(path.join(dir, pdf)), message: ((r.stdout || '') + (r.stderr || '')).trim().split('\n').pop() || 'The PDF builder did not run. It needs python3 with reportlab.' }
}

module.exports = { TEMPLATE_INFO, TEMPLATES, templateOf, pdfPages, pdfOf, rebuildPdf }
