// Clean-up: which jobs and folders can go, and where deleted things are put.
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const store = require('../../store')
const { listDir, hasResume } = require('../lib.js')

const maxAge = () => Number(store.profile.read().search[0]?.maxAgeDays) || 30
const days = (date) => (Date.now() - new Date(date)) / 864e5

// Clean-up never touches a job you acted on: applied or further, or one with a tailored resume.
// The kinds of job a clean-up can remove. One job can be of several kinds; a clean-up of several kinds removes it once.
const KINDS = ['old', 'unreviewed', 'closed', 'notfit']
function cleanable(kind) {
  const kept = (j) => ['applied', 'interview', 'offer'].includes(j.status) || hasResume(j.id)
  const test = {
    old: (j) => j.posted && days(j.posted) > maxAge(),
    closed: (j) => ['skipped', 'rejected'].includes(j.status) && !j.notFit, // passed on by you, or by them
    notfit: (j) => !!j.notFit, // set aside automatically, with a reason
    unreviewed: (j) => j.scoredBy !== 'ai' && j.status === 'recommended' && !(j.notes || '').trim() && j.found && days(j.found) >= 7,
  }[kind]
  return test ? store.jobs.list().filter((j) => !kept(j) && test(j)).map((j) => j.id) : []
}

// Application folders that are only taking space: the job was skipped or rejected, or is no longer in the list.
// The job entries stay. Applied, interview and offer jobs keep their files.
function staleFolders() {
  const jobs = new Map(store.jobs.list().map((j) => [j.id, j])), apps = path.join(store.dataDir(), 'applications')
  return listDir(apps, /^[a-z0-9-]+$/).filter((id) => fs.statSync(path.join(apps, id)).isDirectory() && (!jobs.has(id) || ['skipped', 'rejected'].includes(jobs.get(id).status)))
}

// Deleting never destroys: on a Mac the file goes to the Trash, where Finder can put it back; elsewhere into data/trash/.
function trash(p) {
  const mac = path.join(os.homedir(), '.Trash')
  const own = process.env.JOBHUNT_TRASH // set this to choose another place
  if (own) fs.mkdirSync(own, { recursive: true })
  const bin = own || (process.platform === 'darwin' && fs.existsSync(mac) ? mac : store.trashDir()), name = path.basename(p)
  const to = fs.existsSync(path.join(bin, name)) ? path.join(bin, `${name} ${new Date().toISOString().slice(0, 19).replace(/:/g, '.')}`) : path.join(bin, name)
  try { fs.renameSync(p, to) } catch (e) { // another disk: copy, then remove
    if (e.code !== 'EXDEV') throw e
    fs.cpSync(p, to, { recursive: true }); fs.rmSync(p, { recursive: true, force: true })
  }
}

module.exports = { KINDS, maxAge, cleanable, staleFolders, trash }
