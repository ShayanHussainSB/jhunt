// Reads the job on the page you are looking at: its title, company, place and full text. The page's own structured
// data is used where there is any; LinkedIn and Indeed are read from the parts of the page that hold each field.
// The body of this function is the same as grabJob in dashboard/index.html (the Save to Jhunt bookmark);
// test/page.test.js keeps the two the same.
function jhuntGrab() {
  // html: keep the list marks of a posting ("- TypeScript"), which the plain text of a page drops; the script check reads requirements by them
  const q = (sel, html) => { for (const s of sel.split('|')) { const e = document.querySelector(s); if (e && e.innerText.trim()) return html ? tx(e.innerHTML) : e.innerText.trim() } return '' }
  const tx = (h) => String(h || '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<li[^>]*>/gi, '\n- ').replace(/<\/(p|div|li|h\d|ul|ol)>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\n{3,}/g, '\n\n').trim()
  let ld = null
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try { const d = JSON.parse(s.textContent); ld = [d].flat().flatMap((x) => (x && x['@graph']) || [x]).find((x) => x && /JobPosting/.test(x['@type'])) || ld } catch (e) {}
  }
  // The posting's text when no part of the page is recognised by name. First the block under a heading such as
  // "About the job"; failing that, the block of the page that is most plain reading text and least links and buttons.
  const prose = () => {
    const head = [...document.querySelectorAll('h1, h2, h3, h4, strong')].find((e) => /^(about the (job|role|position)|job description|full job description|about this (job|role)|the role|description|what you.ll do|responsibilities)$/i.test(e.textContent.trim()))
    const busy = (e) => e.querySelectorAll('a, button, input, img, svg, nav, header, footer, form').length // links and controls: what a posting's own text has few of
    for (let e = head && head.parentElement, i = 0; e && i < 5 && busy(e) * 60 < e.textContent.length; e = e.parentElement, i++) if (e.textContent.length > 300 && e.textContent.length < 30000) return tx(e.innerHTML)
    // Each paragraph and list item adds its length to the few blocks around it; the block with the most reading
    // text for its links and buttons is the posting. Only paragraphs are walked, so this stays quick on a heavy page.
    const sum = new Map()
    for (const m of new Set([...document.querySelectorAll('p, li'), ...[...document.querySelectorAll('br')].map((x) => x.parentElement)])) {
      const n = m ? m.textContent.length : 0
      if (n < 20) continue
      for (let e = m.parentElement, i = 0; e && i < 4 && e !== document.body && e !== document.documentElement; e = e.parentElement, i++) sum.set(e, (sum.get(e) || 0) + n)
    }
    let best = null, top = 0
    for (const [e, n] of sum) { const score = n < 300 || e.textContent.length > 30000 ? 0 : n / (1 + busy(e) * 60); if (score > top) { top = score; best = e } }
    return best ? tx(best.innerHTML) : ''
  }
  const sel = String(getSelection()).trim(), h = location.hostname, sp = new URLSearchParams(location.search)
  // Job sites rename the parts of their pages often. What a page calls itself changes far less: "Title | Company | LinkedIn",
  // "Company hiring Title in Place", "Title at Company". That is the fallback when no part of the page is recognised.
  const named = (() => {
    for (const raw of [(document.querySelector('meta[property="og:title"]') || {}).content, document.title]) {
      const t = String(raw || '').replace(/^\(\d+\+?\)\s*/, '').trim(), parts = t.split(' | ').map((x) => x.trim())
      let m
      if (parts.length >= 3 && /linkedin/i.test(parts[parts.length - 1])) return [parts[0], parts[1]]
      if ((m = t.match(/^(.+?) hiring (.+?)(?: in .+?)?(?: [|\-\u2013] .+)?$/))) return [m[2], m[1]]
      if ((m = t.match(/^(.+?) (?:at|@) (.+?)(?: [|\-\u2013\u00b7] .+)?$/))) return [m[1], m[2]]
    }
    return ['', '']
  })()
  const job = {
    title: q('.job-details-jobs-unified-top-card__job-title|.jobs-unified-top-card__job-title|.top-card-layout__title|[data-testid="jobsearch-JobInfoHeader-title"]|.jobsearch-JobInfoHeader-title') || (ld && ld.title) || named[0] || q('h1') || document.title,
    company: q('.job-details-jobs-unified-top-card__company-name|.jobs-unified-top-card__company-name|.topcard__org-name-link|[data-testid="inlineHeader-companyName"]|[data-company-name]') || (ld && ld.hiringOrganization && ld.hiringOrganization.name) || named[1]
      || q('[class*="top-card"] a[href*="/company/"]|[class*="jobs-details"] a[href*="/company/"]|main a[href*="/company/"]|[itemprop="hiringOrganization"]|[data-testid*="company" i]|[class*="company-name" i]|[class*="companyName"]|[class*="company_name" i]|[class*="employer-name" i]'),
    location: q('.job-details-jobs-unified-top-card__primary-description-container .tvm__text|.job-details-jobs-unified-top-card__bullet|.topcard__flavor--bullet|[data-testid="inlineHeader-companyLocation"]|[data-testid="job-location"]')
      || (ld ? [ld.jobLocationType === 'TELECOMMUTE' ? 'Remote' : ld.jobLocationType, ...[ld.applicantLocationRequirements].flat().map((x) => x && (x.name || x)),
        ...[ld.jobLocation].flat().map((l) => l && l.address && l.address.addressCountry && (l.address.addressCountry.name || l.address.addressCountry))].filter((x) => typeof x === 'string' && x).join(', ') : ''),
    description: sel.length > 200 ? sel : q('#job-details|.jobs-description__content|.jobs-box__html-content|.show-more-less-html__markup|#jobDescriptionText|.description__text', 1) || tx(ld && ld.description)
      || q('[class*="jobs-description" i]|[class*="job-description" i]|[class*="jobDescription"]|[id*="job-description" i]|[data-testid*="description" i]', 1) || prose(),
    posted: (ld && ld.datePosted) || '', url: location.href,
  }
  const li = location.href.match(/currentJobId=(\d+)|\/jobs\/view\/(\d+)/)
  if (/linkedin\./.test(h) && li) job.url = 'https://www.linkedin.com/jobs/view/' + (li[1] || li[2]) + '/'
  if (/indeed\./.test(h) && (sp.get('vjk') || sp.get('jk'))) job.url = 'https://' + h + '/viewjob?jk=' + (sp.get('vjk') || sp.get('jk'))
  return job
}
