// Changes to one job made from the page: its status, your notes, the claims you confirmed, and blocking its site.
const express = require('express')
const store = require('../../store')
const { SHARED_HOSTS, json, jobName, today, remember } = require('../lib.js')

const CONTACT = { name: 120, role: 120, email: 200, link: 300, note: 600 } // a contact's fields and how long each may be
const router = express.Router()

router.post('/api/job', json, (req, res) => {
  const b = req.body, job = store.jobs.get(b.id)
  if (!job) return res.status(404).json({ error: 'No such job.' })
  const patch = {}
  if (b.status !== undefined && b.status !== job.status) {
    if (!store.jobs.STATUSES.includes(b.status)) return res.status(400).json({ error: 'Unknown status.' })
    patch.status = b.status
    if (b.status === 'applied') patch.appliedAt = today()
    if (b.status === 'interview' && !job.interviewAt) patch.interviewAt = today() // kept after a later rejection, for the outcome counts
  }
  if (b.notes !== undefined) patch.notes = String(b.notes).slice(0, 2000)
  // The people at this company you are in touch with, and the day you last followed up (the reminder then waits a week more).
  if (Array.isArray(b.contacts)) patch.contacts = b.contacts.slice(0, 20).map((c) => Object.fromEntries(Object.entries(CONTACT).map(([k, n]) => [k, String(c?.[k] ?? '').replace(/\s+/g, ' ').trim().slice(0, n)])))
    .filter((c) => c.name || c.email || c.link).map((c) => ({ ...c, email: /^[^\s@]+@[^\s@]+$/.test(c.email) ? c.email : '', link: /^https?:\/\//.test(c.link) ? c.link : '' }))
  if (b.followedUp === true) patch.followedUpAt = today()
  if (Array.isArray(b.claims)) patch.claims = b.claims.slice(0, 40).map((c) => ({ text: String(c?.text ?? '').slice(0, 600), ok: c?.ok === true })).filter((c) => c.text.trim())
  store.jobs.update(job.id, patch)
  if (patch.status) remember(`${jobName(job)} marked ${patch.status}`, job.id)
  if (patch.followedUpAt) remember(`Followed up with ${job.company}`, job.id)
  res.json({ ok: true })
})

// The job's site refuses sign-in from your country: skip its open jobs and never fetch from it again.
router.post('/api/blocksite', json, (req, res) => {
  const jobs = store.jobs.list(), job = jobs.find((j) => j.id === req.body.id)
  if (!job) return res.status(404).json({ error: 'No such job.' })
  const hostOf = (j) => { try { return new URL(j.url).hostname.replace(/^www\./, '').toLowerCase() } catch { return '' } }
  const host = hostOf(job)
  if (!host) return res.status(400).json({ error: 'This job has no link to block.' })
  // A job board or a hiring system many companies share must never be blocked whole: then the company is blocked instead.
  const site = SHARED_HOSTS.test(host) ? '' : host.split('.').slice(-2).join('.') // ponytail: last two labels, wrong for co.uk-style names; edit it on Profile > Search if so
  const what = site || job.company
  const n = store.tx(() => {
    const p = store.profile.read(), s = (p.search[0] ||= {})
    if (site) s.blockedSites = [...new Set([...(s.blockedSites || []), site])]
    else if (!(s.companiesExclude || []).some((c) => c.toLowerCase() === job.company.toLowerCase())) s.companiesExclude = [...(s.companiesExclude || []), job.company]
    store.profile.write(p)
    let skipped = 0
    for (const j of jobs) {
      const h = hostOf(j), hit = j.id === job.id || (site ? h === site || h.endsWith(`.${site}`) : j.company.toLowerCase() === job.company.toLowerCase())
      if (!hit || !['recommended', 'ready'].includes(j.status)) continue
      store.jobs.update(j.id, { status: 'skipped', notes: [j.notes, `Skipped: ${what} blocks sign-in from your country.`].filter(Boolean).join('\n') })
      skipped++
    }
    return skipped
  })
  remember(`${what} blocks sign-in from your country: ${n} job${n === 1 ? '' : 's'} skipped, and the fetch leaves ${site ? 'that site' : 'that company'} out from now on`)
  res.json({ blocked: what, kind: site ? 'site' : 'company', skipped: n })
})

module.exports = { router }
