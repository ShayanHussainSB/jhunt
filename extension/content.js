// The Jhunt button on a job page. It sits in the corner of a page that shows one job, saves that job to Jhunt when
// you press it, and then shows where the job stands: its fit score, its status, and a way to tailor a resume for it.
// It reads the page only when you press the button, and talks only to the extension's own background.js.
(() => {
  if (window.__jhunt) return // put in twice (by the toolbar button on a page it was already on)
  const DASH = 'http://127.0.0.1:4747'
  const LABEL = { recommended: 'Recommended', ready: 'Ready to send', applied: 'Applied', interview: 'Interview', offer: 'Offer', rejected: 'Rejected', skipped: 'Skipped' }
  const MARK = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="13" r="7.5"/><circle cx="11" cy="13" r="2.4" fill="currentColor" stroke="none"/><path d="M21 3 12.6 11.4m0 0h3.8m-3.8 0V7.6"/></svg>'
  const CSS = `
    :host { all: initial; position: fixed; right: 20px; bottom: 20px; z-index: 2147483647; font: 14px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; color: #141B2D; }
    .box { background: #fff; border: 1px solid #D5DBE8; border-radius: 16px; box-shadow: 0 10px 34px rgba(20, 27, 45, .22); max-width: 300px; }
    button, a.b { font: inherit; font-weight: 600; cursor: pointer; border-radius: 11px; border: 1px solid #D5DBE8; background: #fff; color: #141B2D; padding: 8px 12px; text-decoration: none; display: inline-flex; align-items: center; gap: 7px; }
    button:hover, a.b:hover { border-color: #2447F9; } button:focus-visible, a.b:focus-visible { outline: 2px solid #2447F9; outline-offset: 2px; }
    button:disabled { opacity: .6; cursor: default; }
    .main { background: #2447F9; border-color: #2447F9; color: #fff; }
    .pill { border-radius: 999px; padding: 10px 16px; box-shadow: 0 10px 34px rgba(20, 27, 45, .22); }
    .panel { padding: 14px; display: grid; gap: 10px; }
    .head { display: flex; align-items: center; gap: 8px; font-weight: 700; color: #2447F9; } .head span { flex: 1; color: #141B2D; }
    .x { border: 0; padding: 2px 6px; color: #5B6577; font-size: 18px; line-height: 1; }
    .t { font-weight: 600; } .m { color: #5B6577; font-size: 13px; } .err { color: #A32A45; }
    .row { display: flex; flex-wrap: wrap; gap: 8px; }
    .fit { display: inline-block; font-weight: 700; padding: 2px 8px; border-radius: 8px; background: #EEF2FF; color: #2447F9; margin-right: 6px; }
    @media (prefers-reduced-motion: no-preference) { .box, .pill { animation: in .18s ease-out; } @keyframes in { from { opacity: 0; transform: translateY(6px); } } }`

  const host = document.createElement('div'), root = host.attachShadow({ mode: 'closed' }), sheet = new CSSStyleSheet()
  sheet.replaceSync(CSS); root.adoptedStyleSheets = [sheet] // a sheet made this way is not stopped by the page's own content rules
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const ask = (msg) => new Promise((done) => { try { chrome.runtime.sendMessage(msg, (r) => done(chrome.runtime.lastError || !r ? { ok: false, error: 'The Jhunt extension was updated. Reload this page.' } : r)) } catch { done({ ok: false, error: 'The Jhunt extension was updated. Reload this page.' }) } })

  let st = { view: 'none' }, seenUrl = '', forced = false, closedFor = ''
  // A page shows one job when it says so in its structured data, or its address is a job's and it has a title and a real text.
  const looksLikeJob = (j) => !!j.title && !!j.company && j.description.length > 200
  const jobUrl = () => { try { return jhuntGrab().url } catch { return location.href } }

  function draw() {
    const j = st.job
    const fit = j && typeof j.fit === 'number' ? `<span class="fit">${j.fit}/10</span>${j.scoredBy === 'keywords' ? 'keyword match, being checked' : j.scoredBy === 'ai' ? 'read by AI' : 'script check'}` : ''
    const body = {
      none: '',
      pill: `<button class="main pill" data-do="save">${MARK}Save to Jhunt</button>`,
      busy: `<div class="box panel"><div class="head">${MARK}<span>Jhunt</span></div><div class="m" role="status">${esc(st.text)}</div></div>`,
      error: `<div class="box panel"><div class="head">${MARK}<span>Jhunt</span><button class="x" data-do="close" aria-label="Close">×</button></div><div class="err" role="alert">${esc(st.text)}</div><div class="row"><button data-do="save">Try again</button></div></div>`,
      saved: j ? `<div class="box panel"><div class="head">${MARK}<span>${st.note || 'In your Jhunt list'}</span><button class="x" data-do="close" aria-label="Close">×</button></div>
        <div><div class="t">${esc(j.title)}</div><div class="m">${esc(j.company)} · ${LABEL[j.status] || esc(j.status)}</div></div>
        ${fit ? `<div class="m">${fit}</div>` : ''}${j.notFit ? `<div class="m err">Set aside: ${esc(j.notFit)}</div>` : ''}
        <div class="row">${j.resume ? `<a class="b main" target="_blank" rel="noopener" href="${DASH}/#apply/${esc(j.id)}">Review and apply</a>`
          : st.tailoring ? '<button class="main" disabled>Tailoring started</button>' : '<button class="main" data-do="tailor">Tailor resume</button>'}
          <a class="b" target="_blank" rel="noopener" href="${DASH}/#apply/${esc(j.id)}">Open in Jhunt</a></div>
        ${st.text ? `<div class="m" role="status">${esc(st.text)}</div>` : ''}</div>` : '',
    }[st.view]
    root.innerHTML = body
    if (!host.isConnected && body) document.documentElement.append(host)
  }
  const set = (patch) => { st = { ...st, ...patch }; draw() }

  async function lookup() {
    const r = await ask({ type: 'lookup', url: jobUrl() })
    if (r.ok && r.job) return set({ view: 'saved', job: r.job, text: '' })
    return false
  }
  // After a save the free script check reads the posting: wait for its score instead of showing the first guess.
  async function settle(tries = 6) {
    for (let i = 0; i < tries; i++) {
      await new Promise((r) => setTimeout(r, 2000))
      const r = await ask({ type: 'lookup', url: st.job?.url || jobUrl() })
      if (r.ok && r.job) { set({ job: { ...r.job, url: st.job?.url } }); if (r.job.scoredBy !== 'keywords') return }
    }
  }
  async function save() {
    let job
    try { job = jhuntGrab() } catch { return set({ view: 'error', text: 'This page could not be read. Select the job text and try again.' }) }
    if (!job.title || !job.company) return set({ view: 'error', text: 'Jhunt could not find a job title and company on this page. Open the job itself, not a list, and try again.' })
    set({ view: 'busy', text: 'Saving this job…' })
    const r = await ask({ type: 'save', job })
    if (!r.ok) return set({ view: 'error', text: r.error })
    set({ view: 'saved', note: r.existed ? 'Already in your Jhunt list' : 'Saved to Jhunt', text: '', tailoring: false, job: { id: r.id, title: job.title, company: job.company, status: 'recommended', url: job.url } })
    await lookup(); settle()
  }
  async function tailor() {
    set({ tailoring: true, text: 'Starting…' })
    const r = await ask({ type: 'tailor', id: st.job.id })
    set(r.ok ? { text: 'Your resume is being tailored in Jhunt. It moves to Ready to send when it is done.' } : { tailoring: false, text: r.error })
  }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-do]'); if (!b) return
    if (b.dataset.do === 'save') save()
    if (b.dataset.do === 'tailor') tailor()
    if (b.dataset.do === 'close') { closedFor = location.href; set({ view: 'none' }) }
  })

  // Job sites change the job without loading a new page, so the address is watched: a new one is a new job.
  async function check() {
    if (location.href === seenUrl || document.hidden) return
    seenUrl = location.href
    if (closedFor === seenUrl && !forced) return
    set({ view: 'none', job: null, text: '', note: '' })
    for (let i = 0; i < 6 && location.href === seenUrl; i++) { // the job's text often arrives a moment after the address
      let j = null
      try { j = jhuntGrab() } catch {}
      if (forced || (j && looksLikeJob(j))) { if (!(await lookup()) && location.href === seenUrl) set({ view: 'pill' }); return }
      await new Promise((r) => setTimeout(r, 1200))
    }
  }
  chrome.runtime.onMessage.addListener((m) => { if (m?.type === 'show') { forced = true; closedFor = ''; seenUrl = ''; check() } })
  window.__jhunt = true
  check(); setInterval(check, 1500)
})()
