#!/usr/bin/env node
// Puts a full backup (the backup.tar.gz from Profile > Backup) back as your data folder.
//   node tools/restore.js <jhunt-YYYY-MM-DD.tar.gz>
// Stop the dashboard first. The data folder you have now is not deleted: it is moved aside, next to the new one,
// as data.before-restore-<time>, so a wrong restore can be undone by moving it back.
const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

function restore(file, data = path.resolve(process.env.JOBHUNT_DATA || path.join(__dirname, '..', 'data'))) {
  if (fs.existsSync(data)) data = fs.realpathSync(data) // a data folder that is a link: the restore goes where it points, and the link stays
  if (!file || !fs.existsSync(file)) throw new Error('Give the backup file: node tools/restore.js <jhunt-YYYY-MM-DD.tar.gz>')
  const list = spawnSync('tar', ['-tzf', file], { encoding: 'utf8' })
  if (list.status !== 0 || !/(^|\n)(\.\/)?jobhunt\.db(\n|$)/.test(list.stdout)) throw new Error('That file is not a Jhunt backup: it has no jobhunt.db in it.')
  if (list.stdout.split('\n').some((p) => p.startsWith('/') || p.split('/').includes('..'))) throw new Error('That backup holds a path outside the data folder, so it was not unpacked.')
  let aside = ''
  if (fs.existsSync(data) && fs.readdirSync(data).length) { aside = `${data}.before-restore-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}`; fs.renameSync(data, aside) }
  fs.mkdirSync(data, { recursive: true })
  const r = spawnSync('tar', ['-xzf', file, '-C', data], { encoding: 'utf8' })
  if (r.status !== 0) { fs.rmSync(data, { recursive: true, force: true }); if (aside) fs.renameSync(aside, data); throw new Error(`The backup could not be unpacked, and your data is as it was. ${r.stderr || ''}`.trim()) }
  return { data, aside }
}

if (require.main === module) {
  try {
    const { data, aside } = restore(process.argv[2])
    console.log(`Restored into ${data}.${aside ? ` What was there before is in ${aside}.` : ''} Saved API keys are not in a backup: add them again on the AI page.`)
  } catch (e) { console.error(e.message); process.exitCode = 1 }
}
module.exports = { restore }
