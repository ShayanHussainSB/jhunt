// Where documents live under the data folder. Resumes, cover letters and PDFs are files, because the editor,
// the PDF builder and the agents all work on files. Everything here refuses a path that would leave its folder.
const fs = require('node:fs')
const path = require('node:path')
const { dataDir } = require('./db.js')

const made = (dir) => { fs.mkdirSync(dir, { recursive: true }); return dir }
const masterDir = () => made(path.join(dataDir(), 'master'))       // the master resume
const linkedinDir = () => made(path.join(dataDir(), 'linkedin'))   // the LinkedIn data export's CSV files
const uploadsDir = () => made(path.join(dataDir(), 'uploads'))     // files given during onboarding
const trashDir = () => made(path.join(dataDir(), 'trash'))

// One job's folder (resume.md, cover-letter.md, the PDF, interview-prep.md). Not created here. 'master' is the master resume's folder.
const appDir = (id) => id === 'master' ? masterDir() : typeof id === 'string' && /^[a-z0-9-]+$/.test(id) ? path.join(dataDir(), 'applications', id) : null

// base/rel, or null when rel is empty or would land outside base.
function inside(base, rel) {
  if (typeof rel !== 'string' || !rel) return null
  const full = path.resolve(base, rel)
  return full.startsWith(path.resolve(base) + path.sep) ? full : null
}

module.exports = { appDir, masterDir, linkedinDir, uploadsDir, trashDir, inside }
