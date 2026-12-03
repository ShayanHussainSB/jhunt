// LinkedIn: what your data export says your profile holds now.
const fs = require('node:fs')
const path = require('node:path')
const store = require('../../store')
const { listDir, readText } = require('../lib.js')

function csv(text) { // quoted fields may hold commas, quotes and line breaks
  const rows = [[]]; let f = '', q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) { if (c === '"' && text[i + 1] === '"') { f += '"'; i++ } else if (c === '"') q = false; else f += c }
    else if (c === '"') q = true
    else if (c === ',') { rows.at(-1).push(f); f = '' }
    else if (c === '\n') { rows.at(-1).push(f.replace(/\r$/, '')); rows.push([]); f = '' }
    else f += c
  }
  rows.at(-1).push(f.replace(/\r$/, ''))
  const [head = [], ...body] = rows.filter((r) => r.some((x) => x.trim()))
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] || '').trim()])))
}

// Read from the CSV files of your LinkedIn data export (Settings > Data privacy > Get a copy of your data).
function now() {
  const dir = store.linkedinDir(), files = listDir(dir, /\.csv$/i)
  if (!files.length) return null
  const get = (name) => { const f = files.find((x) => x.toLowerCase() === name); return f ? csv(readText(path.join(dir, f)).replace(/^﻿/, '')) : [] }
  const p = get('profile.csv')[0] || {}
  return {
    readAt: new Date(Math.max(...files.map((f) => fs.statSync(path.join(dir, f)).mtimeMs))).toISOString(),
    headline: p.Headline || '', summary: p.Summary || '',
    positions: get('positions.csv').map((x) => ({ company: x['Company Name'] || '', title: x.Title || '', description: x.Description || '', from: x['Started On'] || '', to: x['Finished On'] || '' })),
    skills: get('skills.csv').map((x) => x.Name).filter(Boolean),
    projects: get('projects.csv').map((x) => ({ name: x.Title || '', description: x.Description || '', url: x.Url || '' })),
    education: get('education.csv').length,
  }
}

module.exports = { csv, now }
