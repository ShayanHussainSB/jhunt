// Reads one job page you pasted the link of. Many job pages carry the posting as structured data (schema.org
// JobPosting), which says the title, the company, the place and the full text without guessing. A page that has none,
// or a site that will not answer a program (LinkedIn and Indeed often will not), gives {}: the page then asks you
// for the title and company, or you use the Save to Jhunt bookmark on the job page itself.
const { lines } = require('../../tools/score_jobs.js')

const one = (v) => String(v ?? '').replace(/\s+/g, ' ').trim()
function place(p) {
  const at = [p.jobLocation].flat().filter(Boolean).map((l) => [l.address?.addressLocality, l.address?.addressRegion, l.address?.addressCountry?.name || l.address?.addressCountry].map(one).filter(Boolean).join(', ')).filter(Boolean)
  const open = [p.applicantLocationRequirements].flat().filter(Boolean).map((c) => one(c.name || c)).filter(Boolean)
  return /TELECOMMUTE/i.test(p.jobLocationType || '') ? ['Remote', ...open].join(', ') : [...new Set(at)].slice(0, 4).join('; ')
}
function fromHtml(html) {
  for (const m of String(html).matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let d; try { d = JSON.parse(m[1].replace(/[\u0000-\u001f]+/g, ' ')) } catch { continue }
    const p = [d].flat().flatMap((x) => x?.['@graph'] || [x]).find((x) => /JobPosting/.test(x?.['@type']))
    if (!p) continue
    return { title: one(p.title), company: one(p.hiringOrganization?.name || p.hiringOrganization), location: place(p), description: lines(p.description || '').join('\n'), posted: /^\d{4}-\d{2}-\d{2}/.test(p.datePosted || '') ? p.datePosted.slice(0, 10) : '' }
  }
  return {}
}
async function readLink(url, get = fetch) {
  try {
    const r = await get(url, { headers: { 'User-Agent': 'jhunt (personal use)' }, signal: AbortSignal.timeout(15000) })
    return r.ok ? fromHtml((await r.text()).slice(0, 3e6)) : {}
  } catch { return {} }
}

module.exports = { fromHtml, readLink }
