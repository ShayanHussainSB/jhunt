// GitHub and npm snapshot: your repos, languages, commit counts, contributions per year and package downloads,
// saved in the database so the dashboard and the agents can cite real numbers. No AI.
//   node tools/github_sync.js
// Reads the GitHub and npm links from the Details in your profile. With the GitHub CLI (`gh`) signed in as
// that account it also sees private repos and private contributions; without it, only public data.
const fs = require('node:fs')
const path = require('node:path')
const { execFile } = require('node:child_process')

const store = require('../store')

let login = '', npmUser = '' // read from the profile when main() runs
function readLinks() {
  const fields = store.profile.read().fields
  const link = (re) => fields.find((f) => re.test(f.label || ''))?.value || ''
  login = (link(/github/i).match(/github\.com\/([\w-]+)/i) || [])[1] || ''
  npmUser = (link(/npm/i).match(/~([\w.-]+)/) || link(/npm/i).match(/^([\w.-]+)$/) || [])[1] || ''
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms))
const gh = (args) => new Promise((ok, no) => execFile('gh', args, { maxBuffer: 64 << 20 }, (e, out) => e ? no(e) : ok(out)))
const ghJson = async (p) => JSON.parse(await gh(['api', p]) || 'null')
const ghLines = async (p, jq) => (await gh(['api', '--paginate', p, '--jq', jq])).split('\n').filter(Boolean).map((l) => JSON.parse(l))
const get = async (url, tries = 4) => {
  const r = await fetch(url, { headers: { 'User-Agent': 'jhunt (personal use)' }, signal: AbortSignal.timeout(25000) })
  if (r.status === 429 && tries > 1) { await pause(6000); return get(url, tries - 1) } // npm rate-limits bursts
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.json()
}
async function pool(items, n, fn) { // run fn over items, n at a time; a failure gives null, not a crash
  const out = []; let i = 0
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]).catch(() => null) } }))
  return out
}
const REPO = '{name: .full_name, url: .html_url, private, fork, description, language, topics, stars: .stargazers_count, forks: .forks_count, created: .created_at[:10], pushed: .pushed_at[:10], homepage, owner: .owner.login}'

async function github() {
  const signedIn = await gh(['api', 'user', '--jq', '.login']).then((s) => s.trim() === login, () => false)
  console.log(signedIn ? `GitHub: signed in as ${login}, private repos included` : `GitHub: public data only for ${login} (sign in with "gh auth login" to include private work)`)
  const api = signedIn ? ghJson : (p) => get('https://api.github.com/' + p)
  const user = await api(`users/${login}`)
  const repos = signedIn
    ? await ghLines('user/repos?per_page=100&affiliation=owner,collaborator,organization_member', `.[] | ${REPO}`)
    : (await get(`https://api.github.com/users/${login}/repos?per_page=100`)).map((r) => ({ name: r.full_name, url: r.html_url, private: r.private, fork: r.fork, description: r.description, language: r.language, topics: r.topics, stars: r.stargazers_count, forks: r.forks_count, created: r.created_at.slice(0, 10), pushed: r.pushed_at.slice(0, 10), homepage: r.homepage, owner: r.owner.login }))
  console.log(`${repos.length} repos; counting your commits in each`)
  // Your share of each repo's commits, from its contributor list. Forks are skipped: their history is someone else's.
  const counts = await pool(repos.filter((r) => !r.fork), signedIn ? 8 : 2, async (r) => {
    const list = await api(`repos/${r.name}/contributors?per_page=100`) || []
    return [r.name, list.find((c) => c.login?.toLowerCase() === login.toLowerCase())?.contributions || 0, list.reduce((n, c) => n + c.contributions, 0)]
  })
  const mine = Object.fromEntries(counts.filter(Boolean).map(([n, m, all]) => [n, { m, all }]))
  const kept = repos.filter((r) => mine[r.name]?.m || (r.owner === login && !r.fork))
    .map((r) => ({ ...r, myCommits: mine[r.name]?.m || 0, allCommits: mine[r.name]?.all || 0 }))
    .sort((a, b) => b.stars - a.stars || b.myCommits - a.myCommits)
  const years = []
  if (signedIn) {
    for (let y = Number(user.created_at.slice(0, 4)); y <= new Date().getFullYear(); y++) {
      const q = `query { viewer { contributionsCollection(from: "${y}-01-01T00:00:00Z", to: "${y}-12-31T23:59:59Z") { totalPullRequestContributions totalPullRequestReviewContributions contributionCalendar { totalContributions } } } }`
      const c = JSON.parse(await gh(['api', 'graphql', '-f', `query=${q}`])).data.viewer.contributionsCollection
      years.push({ year: y, contributions: c.contributionCalendar.totalContributions, prs: c.totalPullRequestContributions, reviews: c.totalPullRequestReviewContributions })
    }
  }
  const langs = {}
  for (const r of kept) if (r.language && r.myCommits) { const l = (langs[r.language] ||= { name: r.language, repos: 0, commits: 0 }); l.repos++; l.commits += r.myCommits }
  const orgs = {}
  for (const r of kept) if (r.owner !== login) { const o = (orgs[r.owner] ||= { name: r.owner, repos: 0, commits: 0 }); o.repos++; o.commits += r.myCommits }
  return {
    login, name: user.name, bio: user.bio, blog: user.blog, since: user.created_at.slice(0, 10), followers: user.followers, includesPrivate: signedIn,
    years, languages: Object.values(langs).sort((a, b) => b.commits - a.commits), orgs: Object.values(orgs).sort((a, b) => b.commits - a.commits), repos: kept,
  }
}

async function npm() {
  if (!npmUser) { console.log('npm: no npm link in your profile Details, skipped'); return [] }
  const found = (await get(`https://registry.npmjs.org/-/v1/search?text=maintainer:${npmUser}&size=250`)).objects.map((o) => o.package)
  console.log(`npm: ${found.length} packages maintained by ${npmUser}; reading downloads`)
  const dl = async (span, name) => { await pause(250); return (await get(`https://api.npmjs.org/downloads/point/${span}/${name.replace('/', '%2F')}`)).downloads }
  return (await pool(found, 1, async (p) => ({
    name: p.name, version: p.version, published: p.date?.slice(0, 10), repo: p.links?.repository || '', description: p.description || '',
    monthly: await dl('last-month', p.name).catch(() => null), yearly: await dl('last-year', p.name).catch(() => null),
  }))).filter(Boolean).sort((a, b) => (b.monthly ?? -1) - (a.monthly ?? -1))
}

async function main() {
  readLinks()
  if (!login) return console.log('No GitHub link in your profile. Add it (github.com/<you>) to the Details on the Profile page, then refresh.')
  const old = store.snapshots.get('github', {})
  const data = { fetchedAt: new Date().toISOString(), ...await github(), npm: await npm() }
  if (!data.npm.length && old.npm?.length) data.npm = old.npm // a failed npm read keeps the last good numbers
  const sum = (xs, k) => xs.reduce((n, x) => n + (x[k] || 0), 0)
  data.totals = {
    contributions: sum(data.years, 'contributions'), repos: data.repos.filter((r) => r.myCommits).length, commits: sum(data.repos, 'myCommits'),
    stars: sum(data.repos.filter((r) => r.myCommits && !r.fork), 'stars'), packages: data.npm.length, npmMonthly: sum(data.npm, 'monthly'), npmYearly: sum(data.npm, 'yearly'),
  }
  store.snapshots.set('github', data, data.fetchedAt)
  const t = data.totals
  console.log(`Saved: ${t.repos} repos with your commits (${t.commits.toLocaleString('en-US')} commits), ${t.contributions.toLocaleString('en-US')} contributions since ${data.since.slice(0, 4)}, ${t.packages} npm packages with ${t.npmMonthly.toLocaleString('en-US')} downloads last month.`)
}

if (require.main === module) main().catch((e) => { console.error(e.message); process.exitCode = 1 }).finally(() => store.close())
module.exports = { main }
