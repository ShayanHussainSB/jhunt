// Small helpers the routes and services share.
const fs = require('node:fs')
const path = require('node:path')
const express = require('express')
const store = require('../store')

const ROOT = path.resolve(__dirname, '..')
// Job boards and hiring systems shared by many companies: "Site blocks my country" blocks the company there, never the host.
const SHARED_HOSTS = /(^|\.)(himalayas\.app|remotive\.com|remoteok\.com|jobicy\.com|workingnomads\.com|weworkremotely\.com|cryptocurrencyjobs\.co|cryptojobslist\.com|jobspresso\.co|ycombinator\.com|linkedin\.com|indeed\.com|glassdoor\.com|wellfound\.com|greenhouse\.io|lever\.co|ashbyhq\.com|workable\.com|smartrecruiters\.com|myworkdayjobs\.com|bamboohr\.com|breezy\.hr|recruitee\.com|teamtailor\.com|rippling\.com|jobvite\.com|web3\.career|google\.com)$/i

const json = express.json({ limit: '2mb', type: () => true }) // the page always sends JSON; a body is read as JSON whatever its label
const readText = (file) => { try { return fs.readFileSync(file, 'utf8') } catch { return '' } }
const listDir = (dir, re) => { try { return fs.readdirSync(dir).filter((f) => re.test(f)) } catch { return [] } }
const jobName = (j) => `${j.company}, ${j.title}`
const today = () => new Date().toISOString().slice(0, 10)
const remember = (text, jobId) => store.history.add(text, jobId) // one line on the History page
const hasResume = (id) => !!store.appDir(id) && fs.existsSync(path.join(store.appDir(id), 'resume.md'))

module.exports = { ROOT, SHARED_HOSTS, json, readText, listDir, jobName, today, remember, hasResume }
