// What makes two postings "the same job": the company and title with spelling noise removed, or the same link.
const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ')
  .replace(/[^a-z0-9+#]+/g, ' ').replace(/\b(inc|llc|ltd|limited|gmbh|corp|corporation|co|plc|the)\b/g, ' ').replace(/\s+/g, ' ').trim()
const jobKey = (j) => norm(j.company) && norm(j.title) ? `job:${norm(j.company)}|${norm(j.title)}` : ''
const urlKey = (j) => {
  try {
    const u = new URL(j.url), p = u.pathname.replace(/\/+$/, '')
    return p.split('/').length > 2 ? `url:${u.hostname.replace(/^www\./, '')}${p}`.toLowerCase() : '' // a bare board page is not one job
  } catch { return '' }
}
const keysOf = (j) => [jobKey(j), urlKey(j)].filter(Boolean)
const slug = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80)

module.exports = { keysOf, slug }
