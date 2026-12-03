// Reads the job on the page you are looking at: its title, company, place and full text. The page's own structured
// data is used where there is any; LinkedIn and Indeed are read from the parts of the page that hold each field.
// The body of this function is the same as grabJob in dashboard/index.html (the Save to Jhunt bookmark);
// test/page.test.js keeps the two the same.
function jhuntGrab() {
  const q = (sel) => { for (const s of sel.split('|')) { const e = document.querySelector(s); if (e && e.innerText.trim()) return e.innerText.trim() } return '' }
  const tx = (h) => String(h || '').replace(/<li[^>]*>/gi, '\n- ').replace(/<\/(p|div|li|h\d|ul|ol)>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\n{3,}/g, '\n\n').trim()
  let ld = null
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try { const d = JSON.parse(s.textContent); ld = [d].flat().flatMap((x) => (x && x['@graph']) || [x]).find((x) => x && /JobPosting/.test(x['@type'])) || ld } catch (e) {}
  }
  const sel = String(getSelection()).trim(), h = location.hostname, sp = new URLSearchParams(location.search)
  const job = {
    title: q('.job-details-jobs-unified-top-card__job-title|.jobs-unified-top-card__job-title|.top-card-layout__title|[data-testid="jobsearch-JobInfoHeader-title"]|.jobsearch-JobInfoHeader-title') || (ld && ld.title) || q('h1') || document.title,
    company: q('.job-details-jobs-unified-top-card__company-name|.jobs-unified-top-card__company-name|.topcard__org-name-link|[data-testid="inlineHeader-companyName"]|[data-company-name]') || (ld && ld.hiringOrganization && ld.hiringOrganization.name) || '',
    location: q('.job-details-jobs-unified-top-card__primary-description-container .tvm__text|.job-details-jobs-unified-top-card__bullet|.topcard__flavor--bullet|[data-testid="inlineHeader-companyLocation"]|[data-testid="job-location"]')
      || (ld ? [ld.jobLocationType === 'TELECOMMUTE' ? 'Remote' : ld.jobLocationType, ...[ld.applicantLocationRequirements].flat().map((x) => x && (x.name || x)),
        ...[ld.jobLocation].flat().map((l) => l && l.address && l.address.addressCountry && (l.address.addressCountry.name || l.address.addressCountry))].filter((x) => typeof x === 'string' && x).join(', ') : ''),
    description: sel.length > 200 ? sel : q('#job-details|.jobs-description__content|.jobs-box__html-content|.show-more-less-html__markup|#jobDescriptionText|.description__text') || tx(ld && ld.description),
    posted: (ld && ld.datePosted) || '', url: location.href,
  }
  const li = location.href.match(/currentJobId=(\d+)|\/jobs\/view\/(\d+)/)
  if (/linkedin\./.test(h) && li) job.url = 'https://www.linkedin.com/jobs/view/' + (li[1] || li[2]) + '/'
  if (/indeed\./.test(h) && (sp.get('vjk') || sp.get('jk'))) job.url = 'https://' + h + '/viewjob?jk=' + (sp.get('vjk') || sp.get('jk'))
  return job
}
