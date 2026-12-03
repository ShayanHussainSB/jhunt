// Jhunt on a job page: a panel at the right edge, half way down. On a page that shows one job it reads the posting,
// asks Jhunt on your computer what it makes of it, and shows that before you save anything: the fit, what you have,
// the gaps, and how many of the posting's keywords your resume already holds. Then one press saves the job or starts
// a tailored resume. It folds away to a small tab. It talks only to the extension's own background.js.
(() => {
  if (window.__jhunt) return // put in twice (by the toolbar button on a page it was already on)
  const DASH = 'http://127.0.0.1:4747'
  const LABEL = { recommended: 'Recommended', ready: 'Ready to send', applied: 'Applied', interview: 'Interview', offer: 'Offer', rejected: 'Rejected', skipped: 'Skipped' }
  const svg = (d, n = 18) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
  const MARK = '<circle cx="11" cy="13" r="7.5"/><circle cx="11" cy="13" r="2.4" fill="currentColor" stroke="none"/><path d="M21 3 12.6 11.4m0 0h3.8m-3.8 0V7.6"/>'
  const CSS = `
    :host { all: initial; position: fixed; right: 0; top: 50%; transform: translateY(-50%); z-index: 2147483647; font: 14px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; color: #141B2D; }
    * { box-sizing: border-box; }
    button, a.b, input { font: inherit; }
    button, a.b { font-weight: 600; cursor: pointer; border-radius: 11px; border: 1px solid #D5DBE8; background: #fff; color: #141B2D; padding: 9px 13px; text-decoration: none; display: inline-flex; align-items: center; justify-content: center; gap: 7px; }
    button:hover, a.b:hover { border-color: #2447F9; } button:focus-visible, a.b:focus-visible, input:focus-visible { outline: 2px solid #2447F9; outline-offset: 2px; }
    button:disabled { opacity: .6; cursor: default; }
    .main { background: #2447F9; border-color: #2447F9; color: #fff; } .main:hover { background: #1B38D6; }
    .wide { width: 100%; padding: 11px 13px; }
    .tab { border-radius: 14px 0 0 14px; border-right: 0; padding: 12px 10px; flex-direction: column; gap: 6px; background: #2447F9; border-color: #2447F9; color: #fff; box-shadow: -6px 8px 26px rgba(20, 27, 45, .28); }
    .tab b { font-size: 15px; line-height: 1; } .tab small { font-size: 10.5px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; opacity: .9; }
    .card { width: 348px; max-width: calc(100vw - 16px); max-height: min(84vh, 640px); margin-right: 12px; display: flex; flex-direction: column; background: #fff; border: 1px solid #D5DBE8; border-radius: 18px; box-shadow: 0 18px 50px rgba(20, 27, 45, .28); overflow: hidden; }
    .head { display: flex; align-items: center; gap: 9px; padding: 12px 12px 12px 16px; background: #2447F9; color: #fff; font-weight: 700; } .head span { flex: 1; }
    .head button { background: rgba(255, 255, 255, .16); border: 0; color: #fff; padding: 5px 8px; font-size: 16px; line-height: 1; }
    .body { padding: 16px; display: grid; gap: 14px; overflow-y: auto; }
    .job b { display: block; font-size: 15px; line-height: 1.3; } .m { color: #5B6577; font-size: 13px; } .err { color: #A32A45; }
    .score { display: flex; align-items: center; gap: 14px; }
    .ring { width: 62px; height: 62px; border-radius: 50%; display: grid; place-items: center; flex: none; background: conic-gradient(var(--c) calc(var(--p) * 1%), #E6EAF2 0); }
    .ring i { width: 48px; height: 48px; border-radius: 50%; background: #fff; display: grid; place-items: center; font: 700 19px/1 system-ui, sans-serif; font-style: normal; color: var(--c); }
    .score b { display: block; font-size: 16px; color: var(--c); } .strong { --c: #07674F; } .try { --c: #81530A; } .weak { --c: #A32A45; }
    .box { border: 1px solid #E3E8F1; border-radius: 13px; padding: 11px 13px; display: grid; gap: 6px; }
    .box h4 { margin: 0; font-size: 12px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: #5B6577; display: flex; justify-content: space-between; }
    .bar { height: 7px; border-radius: 4px; background: #E6EAF2; overflow: hidden; } .bar i { display: block; height: 100%; border-radius: 4px; background: var(--c); width: calc(var(--p) * 1%); }
    ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 5px; } li { display: grid; grid-template-columns: 14px 1fr; gap: 7px; font-size: 13px; line-height: 1.4; }
    li::before { content: "+"; font-weight: 700; color: #07674F; } .gaps li::before { content: "\\2013"; color: #A32A45; }
    .warn { border-color: #F0C9D2; background: #FDF3F5; color: #A32A45; font-size: 13px; }
    .row { display: flex; flex-wrap: wrap; gap: 8px; } .row > * { flex: 1 1 auto; }
    label { display: grid; gap: 4px; font-size: 13px; font-weight: 600; } input { border: 1px solid #C5CCDA; border-radius: 10px; padding: 8px 10px; width: 100%; font-weight: 400; }
    .spin { width: 16px; height: 16px; border-radius: 50%; border: 2px solid #D5DBE8; border-top-color: #2447F9; display: inline-block; vertical-align: -3px; margin-right: 8px; }
    @media (prefers-reduced-motion: no-preference) { .spin { animation: sp .8s linear infinite; } .card { animation: in .2s ease-out; } @keyframes sp { to { transform: rotate(360deg); } } @keyframes in { from { opacity: 0; transform: translateX(14px); } } }`

  const host = document.createElement('div'), root = host.attachShadow({ mode: 'closed' }), sheet = new CSSStyleSheet()
  // A sheet made this way is not stopped by the page's own content rules. Firefox does not let an extension's script
  // hand one over, so there it is a plain style element inside the panel.
  let styleTag = ''
  try { sheet.replaceSync(CSS); root.adoptedStyleSheets = [sheet] } catch { styleTag = `<style>${CSS}</style>` }
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const STALE = { ok: false, error: 'The Jhunt extension was updated. Reload this page.' }
  const ask = (msg) => new Promise((done) => { try { chrome.runtime.sendMessage(msg, (r) => done(chrome.runtime.lastError || !r ? STALE : r)) } catch { done(STALE) } })
  const folded = () => { try { return sessionStorage.getItem('jhuntFolded') === '1' } catch { return false } }
  const fold = (v) => { try { sessionStorage.setItem('jhuntFolded', v ? '1' : '') } catch {} }
  const cls = (f) => f >= 7 ? 'strong' : f >= 5 ? 'try' : 'weak', word = (f) => f >= 7 ? 'Strong fit' : f >= 5 ? 'Worth a try' : 'Weak fit'

  // st: { on, open, busy, job (what the page says), ins (what Jhunt makes of it), listed, error, note, form, tailoring }
  let st = { on: false }, seenUrl = '', forced = false
  const looksLikeJob = (j) => !!j.title && j.description.length > 200

  function body() {
    const { job, ins, listed: L } = st
    if (st.error) return `<div class="box warn" role="alert">${esc(st.error)}</div><button class="wide" data-do="retry">Try again</button>`
    if (st.form) return `<div class="m">Jhunt could not read the job's title or company from this page. Type them and it is saved with the text it did find.</div>
      <label>Job title<input data-f="title" value="${esc(job.title)}" maxlength="200"></label><label>Company<input data-f="company" value="${esc(job.company)}" maxlength="120"></label>
      ${st.note ? `<div class="m err" role="alert">${esc(st.note)}</div>` : ''}<button class="main wide" data-do="formsave">Save to Jhunt</button>`
    if (st.busy && !ins) return `<div class="m" role="status"><span class="spin"></span>${esc(st.busy)}</div>`
    const fit = L && typeof L.fit === 'number' && L.scoredBy !== 'keywords' ? L.fit : ins?.fit, fc = typeof fit === 'number' ? cls(fit) : ''
    const why = L?.notFit || ins?.notFit
    return `<div class="job"><b>${esc(job.title)}</b><span class="m">${esc(job.company || 'Company not found on the page')}${L ? ` · ${LABEL[L.status] || esc(L.status)} in Jhunt` : ''}</span></div>
      ${typeof fit === 'number' ? `<div class="score ${fc}"><div class="ring" style="--p:${fit * 10}"><i>${fit}</i></div><div><b>${word(fit)}</b><span class="m">${esc(ins?.verdict || 'Scored in Jhunt.')}</span></div></div>`
        : `<div class="m">${ins?.thin ? 'Not enough of the posting is on this page to score it. Open the job itself, or select its text and press the Jhunt icon.' : ''}</div>`}
      ${why ? `<div class="box warn"><b>Check before you apply</b>${esc(why)}</div>` : ''}
      ${ins?.ats ? `<div class="box ${cls(ins.ats.pct / 10)}"><h4><span>ATS keywords</span><span>${ins.ats.pct}%</span></h4><div class="bar" style="--p:${ins.ats.pct}"><i></i></div>
        <div class="m">Your resume has ${ins.ats.have} of the ${ins.ats.of} keywords this posting asks for.${ins.ats.missing.length ? ` Missing: ${esc(ins.ats.missing.join(', '))}. Tailoring works them in where they are true.` : ''}</div></div>` : ''}
      ${ins?.matches?.length ? `<div class="box"><h4>You have</h4><ul>${ins.matches.slice(0, 3).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      ${ins?.gaps?.length ? `<div class="box"><h4>Gaps</h4><ul class="gaps">${ins.gaps.slice(0, 3).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      ${st.note ? `<div class="m" role="status">${esc(st.note)}</div>` : ''}
      ${L ? `<div class="row">${L.resume ? `<a class="b main" target="_blank" rel="noopener" href="${DASH}/#apply/${esc(L.id)}">Review and apply</a>`
            : st.tailoring ? '<button class="main" disabled>Tailoring started</button>' : '<button class="main" data-do="tailor">Tailor resume</button>'}
          <a class="b" target="_blank" rel="noopener" href="${DASH}/#apply/${esc(L.id)}">Open in Jhunt</a></div>`
        : `<button class="main wide" data-do="save" ${st.busy ? 'disabled' : ''}>${st.busy ? `<span class="spin"></span>${esc(st.busy)}` : `${svg(MARK)}Save to Jhunt`}</button>`}`
  }
  function draw() {
    if (!st.on) { root.innerHTML = ''; return }
    const html = (h) => { root.innerHTML = styleTag + h }
    const fit = st.listed?.fit ?? st.ins?.fit
    html(st.open
      ? `<div class="card" role="complementary" aria-label="Jhunt"><div class="head">${svg(MARK, 20)}<span>Jhunt</span><button data-do="fold" aria-label="Fold Jhunt away">›</button></div><div class="body">${body()}</div></div>`
      : `<button class="tab" data-do="unfold" aria-label="Open Jhunt${typeof fit === 'number' ? `: fit ${fit} out of 10` : ''}">${svg(MARK, 22)}${typeof fit === 'number' ? `<b>${fit}</b>` : ''}<small>Jhunt</small></button>`)
    if (!host.isConnected) document.documentElement.append(host)
  }
  const set = (patch) => { st = { ...st, ...patch }; draw() }
  const grab = () => { try { return jhuntGrab() } catch { return null } }

  async function read(job) {
    set({ on: true, open: forced || !folded(), job, ins: null, listed: null, error: '', note: '', form: false, tailoring: false, busy: 'Reading this job…' })
    const r = await ask({ type: 'insight', job })
    if (location.href !== seenUrl) return
    if (!r.ok) return set({ busy: '', error: r.error })
    set({ busy: '', ins: r, listed: r.listed || null })
  }
  async function refresh() { // after a save the script check reads the posting in Jhunt: show its word once it has it
    for (let i = 0; i < 6 && st.listed; i++) {
      await new Promise((r) => setTimeout(r, 2000))
      const r = await ask({ type: 'lookup', url: st.job.url })
      if (r.ok && r.job) { set({ listed: r.job }); if (r.job.scoredBy !== 'keywords') return }
    }
  }
  async function save(job = st.job) {
    if (!job.title || !job.company) return set({ form: true, note: '' })
    set({ busy: 'Saving…', form: false, job })
    const r = await ask({ type: 'save', job })
    if (!r.ok) return set({ busy: '', error: r.error })
    set({ busy: '', note: r.existed ? 'This job was already in your Jhunt list.' : 'Saved. It is in Recommended in Jhunt.', listed: { id: r.id, title: job.title, company: job.company, status: 'recommended', fit: null, scoredBy: 'keywords', resume: false } })
    refresh()
  }
  async function tailor() {
    set({ tailoring: true, note: 'Starting…' })
    const r = await ask({ type: 'tailor', id: st.listed.id })
    set(r.ok ? { note: 'Your resume is being tailored in Jhunt. It moves to Ready to send when it is done.' } : { tailoring: false, note: r.error })
  }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-do]'); if (!b) return
    const d = b.dataset.do
    if (d === 'fold') { fold(true); set({ open: false }) }
    if (d === 'unfold') { fold(false); set({ open: true }) }
    if (d === 'save') save()
    if (d === 'formsave') { const v = (k) => root.querySelector(`[data-f=${k}]`).value.trim(); if (!v('title') || !v('company')) return set({ note: 'Both are needed.' }); save({ ...st.job, title: v('title'), company: v('company') }) }
    if (d === 'tailor') tailor()
    if (d === 'retry') { seenUrl = ''; check() }
  })

  // Job sites change the job without loading a new page, so the address is watched: a new one is a new job.
  async function check() {
    if (location.href === seenUrl || document.hidden) return
    seenUrl = location.href
    set({ on: false })
    for (let i = 0; i < 6 && location.href === seenUrl; i++) { // the job's text often arrives a moment after the address
      const j = grab()
      if (j && (looksLikeJob(j) || (forced && i >= 2))) return read(j)
      await new Promise((r) => setTimeout(r, 1200))
    }
    if (forced && location.href === seenUrl) set({ on: true, open: true, job: grab() || { title: '', company: '', description: '', url: location.href }, ins: { thin: true }, listed: null, busy: '', error: '', form: false })
  }
  chrome.runtime.onMessage.addListener((m) => { if (m?.type === 'show') { forced = true; fold(false); seenUrl = ''; check() } })
  window.__jhunt = true
  check(); setInterval(check, 1500)
})()
