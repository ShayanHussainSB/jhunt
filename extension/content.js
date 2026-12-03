// Jhunt on a job page: a panel at the right edge, half way down, drawn in the dashboard's own style. On a page that
// shows one job it reads the posting, asks Jhunt on your computer what it makes of it, and shows that before you save
// anything: the fit, what you have, the gaps, and how many of the posting's keywords your resume already holds. Then
// one press saves the job or starts a tailored resume. It folds away to a small tab. It talks only to background.js.
//
// It is made to be there at once: the panel's frame is drawn the moment the address looks like a job, the title is
// filled in as soon as the page has it, and what Jhunt said about a job is kept for the visit, so going back to one
// shows it without asking again.
(() => {
  if (window.__jhunt) return // put in twice (by the toolbar button on a page it was already on)
  const DASH = 'http://127.0.0.1:4747'
  const LABEL = { recommended: 'Recommended', ready: 'Ready to send', applied: 'Applied', interview: 'Interview', offer: 'Offer', rejected: 'Rejected', skipped: 'Skipped' }
  const svg = (d, n = 18) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
  const P = { mark: '<circle cx="11" cy="13" r="7.5"/><circle cx="11" cy="13" r="2.4" fill="currentColor" stroke="none"/><path d="M21 3 12.6 11.4m0 0h3.8m-3.8 0V7.6"/>',
    wand: '<path d="m5 19 9.5-9.5M14.5 5.5l.6 1.9 1.9.6-1.9.6-.6 1.9-.6-1.9-1.9-.6 1.9-.6zM18.5 12.5l.4 1.1 1.1.4-1.1.4-.4 1.1-.4-1.1-1.1-.4 1.1-.4z"/>',
    open: '<path d="M13.5 5H19v5.5M19 5l-8 8M10 6.5H6.5A1.5 1.5 0 0 0 5 8v9.5A1.5 1.5 0 0 0 6.5 19H16a1.5 1.5 0 0 0 1.5-1.5V14"/>',
    send: '<path d="M20.5 3.5 3.5 10.5l6.5 2.5m10.5-9.5L13 20.5 10 13m10.5-9.5L10 13"/>',
    chev: '<path d="m9.5 6 6 6-6 6"/>', ok: '<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.3 2.4 2.4 4.6-5"/>', warn: '<path d="M12 4 21 19.5H3z"/><path d="M12 10v4.5M12 17v.3"/>' }
  // The dashboard's own colours, shadows and shapes (dashboard/index.html, :root), so the two read as one product.
  const CSS = `
    :host { all: initial; position: fixed; right: 0; top: 50%; transform: translateY(-50%); z-index: 2147483647; color-scheme: light;
      --ground: #E9EDF4; --ink: #14213D; --muted: #4F5B75; --accent: #2447F9; --line: rgba(20, 33, 61, .1); --strong: #07674F; --try: #815304; --weak: #B8324E; --track: #9AA6BC;
      --sd: #C9D1DE; --sl: #FFFFFF; --raised-sm: 3px 3px 7px var(--sd), -3px -3px 7px var(--sl); --inset: inset 2px 2px 5px var(--sd), inset -2px -2px 5px var(--sl);
      --display: "Avenir Next", "Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif;
      font: 14px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; color: var(--ink); }
    * { box-sizing: border-box; } button, a, input { font: inherit; color: inherit; }
    .btn { background: #F1F4F9; border: 1px solid rgba(255, 255, 255, .9); border-radius: 11px; padding: 8px 14px; min-height: 38px; cursor: pointer; text-decoration: none; color: var(--ink); display: inline-flex; align-items: center; justify-content: center; gap: 7px; white-space: nowrap; box-shadow: var(--raised-sm); font-weight: 500; transition: box-shadow .15s, transform .12s, color .15s, background-color .15s; }
    .btn:hover { color: var(--accent); } .btn:active { box-shadow: var(--inset); transform: translateY(1px); } .btn:disabled { opacity: .6; cursor: default; }
    .btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; font-weight: 600; } .btn.primary:hover { background: #1836D4; color: #fff; }
    .btn.quiet { background: none; border-color: transparent; box-shadow: none; color: var(--muted); padding: 6px; min-height: 0; } .btn.wide { width: 100%; min-height: 44px; font-size: 15px; }
    .btn:focus-visible, input:focus-visible, summary:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .card { width: 356px; max-width: calc(100vw - 16px); max-height: min(86vh, 660px); margin-right: 14px; display: flex; flex-direction: column; background: var(--ground); border: 1px solid rgba(255, 255, 255, .9); border-radius: 22px; box-shadow: 0 22px 60px rgba(20, 33, 61, .32), 0 2px 8px rgba(20, 33, 61, .12); overflow: hidden; }
    .head { display: flex; align-items: center; gap: 10px; padding: 14px 12px 12px 16px; }
    .logo { width: 34px; height: 34px; border-radius: 11px; display: grid; place-items: center; box-shadow: var(--raised-sm); color: var(--accent); background: #F1F4F9; flex: none; }
    .head b { font: 700 17px/1 var(--display); letter-spacing: -.01em; flex: 1; }
    .chip { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px; font-size: 12.5px; font-weight: 600; white-space: nowrap; }
    .chip.in { color: var(--strong); background: rgba(7, 103, 79, .11); } .chip.new { color: var(--accent); background: rgba(36, 71, 249, .1); }
    .body { padding: 2px 16px 16px; display: grid; gap: 14px; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }
    .job b { display: block; font: 600 16px/1.3 var(--display); letter-spacing: -.01em; } .m { color: var(--muted); font-size: 13px; }
    .score { display: grid; grid-template-columns: 68px 1fr; gap: 14px; align-items: center; padding: 14px; border-radius: 16px; background: var(--ground); box-shadow: var(--raised-sm); }
    .ring { display: block; } .ring text { font: 700 24px var(--display); }
    .strong { color: var(--strong); } .try { color: var(--try); } .weak { color: var(--weak); }
    .score b { display: block; font: 600 16px/1.2 var(--display); } .score .m { color: var(--muted); display: block; margin-top: 3px; line-height: 1.4; }
    .well { border-radius: 14px; padding: 12px 14px; box-shadow: var(--inset); display: grid; gap: 7px; }
    .well h4 { margin: 0; display: flex; justify-content: space-between; align-items: baseline; font: 600 13.5px/1.2 var(--display); color: var(--ink); } .well h4 span { font-variant-numeric: tabular-nums; }
    .bar { height: 7px; border-radius: 4px; background: rgba(154, 166, 188, .35); overflow: hidden; } .bar i { display: block; height: 100%; border-radius: 4px; background: currentColor; }
    .kw { display: flex; flex-wrap: wrap; gap: 6px; } .kw span { padding: 2px 9px; border-radius: 9px; font-size: 12.5px; font-weight: 500; color: var(--weak); background: rgba(184, 50, 78, .09); }
    details { border-radius: 14px; box-shadow: var(--raised-sm); background: var(--ground); } summary { list-style: none; cursor: pointer; display: flex; align-items: center; gap: 8px; padding: 11px 14px; font: 600 14px/1.2 var(--display); border-radius: 14px; }
    summary::-webkit-details-marker { display: none; } summary svg { color: var(--muted); transition: transform .2s; margin-left: auto; } details[open] summary svg { transform: rotate(90deg); }
    summary .n { color: var(--muted); font-weight: 500; font-size: 13px; } .lists { padding: 0 14px 12px; display: grid; gap: 10px; }
    .lists h5 { margin: 0 0 4px; font-size: 12px; font-weight: 600; color: var(--muted); } ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 5px; }
    li { display: grid; grid-template-columns: 14px 1fr; gap: 7px; font-size: 13px; line-height: 1.4; } li::before { content: "+"; font-weight: 700; color: var(--strong); } .gaps li::before { content: "\\2013"; color: var(--weak); }
    .note { display: grid; grid-template-columns: 18px 1fr; gap: 9px; padding: 11px 13px; border-radius: 14px; font-size: 13px; line-height: 1.45; }
    .note.bad { color: var(--weak); background: rgba(184, 50, 78, .09); } .note.good { color: var(--strong); background: rgba(7, 103, 79, .1); } .note b { display: block; }
    .row { display: flex; gap: 9px; } .row > * { flex: 1 1 0; }
    label { display: grid; gap: 5px; font-size: 13px; font-weight: 600; } input { background: var(--ground); border: 0; border-radius: 11px; padding: 9px 13px; box-shadow: var(--inset); width: 100%; font-weight: 400; }
    .spin { width: 16px; height: 16px; border-radius: 50%; border: 2px solid rgba(154, 166, 188, .5); border-top-color: var(--accent); display: inline-block; flex: none; }
    .sk { border-radius: 10px; background: linear-gradient(100deg, rgba(154, 166, 188, .22) 40%, rgba(255, 255, 255, .7) 50%, rgba(154, 166, 188, .22) 60%) 0 0 / 220% 100%; }
    .tab { margin: 0; border-radius: 16px 0 0 16px; border: 1px solid rgba(255, 255, 255, .9); border-right: 0; padding: 12px 10px 10px; display: grid; justify-items: center; gap: 5px; cursor: pointer; background: var(--ground); color: var(--accent); box-shadow: -8px 10px 30px rgba(20, 33, 61, .3); transition: padding .15s; }
    .tab:hover { padding-right: 16px; } .tab b { font: 700 17px/1 var(--display); } .tab small { font: 600 10.5px/1 var(--display); letter-spacing: .05em; text-transform: uppercase; color: var(--muted); }
    @media (prefers-reduced-motion: no-preference) {
      .spin { animation: sp .8s linear infinite; } .sk { animation: sh 1.2s linear infinite; } .card.fresh, .tab.fresh { animation: in .22s cubic-bezier(.2, .8, .2, 1); }
      .ring .arc { animation: arc .7s cubic-bezier(.2, .8, .2, 1); } .bar i { animation: grow .7s cubic-bezier(.2, .8, .2, 1); }
      @keyframes sp { to { transform: rotate(360deg); } } @keyframes sh { to { background-position: -220% 0; } } @keyframes in { from { opacity: 0; transform: translateX(18px); } }
      @keyframes arc { from { stroke-dasharray: 0 170; } } @keyframes grow { from { width: 0; } } }
    @media (prefers-reduced-motion: reduce) { .btn, summary svg, .tab { transition: none; } }`

  const host = document.createElement('div'), root = host.attachShadow({ mode: 'closed' }), frame = document.createElement('div')
  // A sheet made this way is not stopped by the page's own content rules. Firefox does not let an extension's script
  // hand one over, so there it is a plain style element inside the panel.
  try { const sheet = new CSSStyleSheet(); sheet.replaceSync(CSS); root.adoptedStyleSheets = [sheet] } catch { const s = document.createElement('style'); s.textContent = CSS; root.append(s) }
  root.append(frame)

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const STALE = { ok: false, error: 'The Jhunt extension was updated. Reload this page.' }
  const ask = (msg) => new Promise((done) => { try { chrome.runtime.sendMessage(msg, (r) => done(chrome.runtime.lastError || !r ? STALE : r)) } catch { done(STALE) } })
  const mem = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v) } catch { return null } }
  const cls = (f) => f >= 7 ? 'strong' : f >= 5 ? 'try' : 'weak', word = (f) => f >= 7 ? 'Strong fit' : f >= 5 ? 'Worth a try' : 'Weak fit'
  // What Jhunt said about a job, kept for this visit: going back to it shows it at once.
  const kept = (url, ins) => { if (ins === undefined) { try { const c = JSON.parse(mem(`jhunt:${url}`) || 'null'); return c && Date.now() - c.at < 10 * 60e3 ? c.ins : null } catch { return null } } mem(`jhunt:${url}`, JSON.stringify({ at: Date.now(), ins })) }

  // st: { on, open, busy, job (what the page says), ins (what Jhunt makes of it), listed, error, note, form, tailoring }
  let st = { on: false }, seenUrl = '', forced = false, drawn = '', shape = ''
  let last = { title: '', desc: '' }, turn = 0 // the job last read from this page; and a count that lets a newer job overtake an answer still on its way
  const looksLikeJob = (j) => !!j.title && j.description.length > 200
  // An address that is one job's: the panel's frame is drawn for it before the page has finished filling in.
  const jobAddress = () => /\/jobs?\/view\/|currentJobId=|\/viewjob|[?&]v?jk=|\/jobs?\/\d|\/job\/|\/positions?\/|\/remote-jobs\/.+|\/companies\/[^/]+\/jobs\/.+|\/postings\/|\/o\/|\/j\/|gh_jid=/i.test(location.pathname + location.search)
    || (/(^|\.)(lever\.co|ashbyhq\.com|greenhouse\.io)$/.test(location.hostname) && location.pathname.split('/').filter(Boolean).length >= 2)

  function ring(fit, c) {
    const r = 27, len = 2 * Math.PI * r
    return `<svg class="ring ${c}" width="68" height="68" viewBox="0 0 68 68" role="img" aria-label="Fit ${fit} out of 10"><circle cx="34" cy="34" r="${r}" fill="none" stroke="var(--track)" stroke-width="6" opacity=".5"/>
      <circle class="arc" cx="34" cy="34" r="${r}" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-dasharray="${len * fit / 10} ${len}" transform="rotate(-90 34 34)"/><text x="34" y="42" text-anchor="middle" fill="currentColor">${fit}</text></svg>`
  }
  const skeleton = () => `<div class="score"><div class="sk" style="width:68px;height:68px;border-radius:50%"></div><div><div class="sk" style="height:16px;width:60%"></div><div class="sk" style="height:12px;width:92%;margin-top:9px"></div><div class="sk" style="height:12px;width:70%;margin-top:6px"></div></div></div>
    <div class="sk" style="height:74px;border-radius:14px"></div><div class="sk" style="height:44px;border-radius:11px"></div>`

  function body() {
    const { job, ins, listed: L } = st
    const head = job?.title ? `<div class="job"><b>${esc(job.title)}</b><span class="m">${esc(job.company || 'Company not found on the page')}</span></div>` : `<div class="job"><div class="sk" style="height:17px;width:78%"></div><div class="sk" style="height:12px;width:44%;margin-top:7px"></div></div>`
    if (st.error) return `${head}<div class="note bad" role="alert">${svg(P.warn)}<div><b>Jhunt did not answer</b>${esc(st.error)}</div></div><button class="btn wide" data-do="retry">Try again</button>`
    if (st.form) return `<div class="m">Jhunt could not read the job's title or company from this page. Type them, and the job is saved with the text it did find.</div>
      <label>Job title<input data-f="title" value="${esc(job.title)}" maxlength="200"></label><label>Company<input data-f="company" value="${esc(job.company)}" maxlength="120"></label>
      ${st.note ? `<div class="m weak" role="alert">${esc(st.note)}</div>` : ''}<button class="btn primary wide" data-do="formsave">${svg(P.mark)}Save to Jhunt</button>`
    if (!ins) return `${head}${skeleton()}<div class="m" role="status" style="display:flex;gap:8px;align-items:center"><span class="spin"></span>${esc(st.busy || 'Reading this job…')}</div>`
    const fit = L && typeof L.fit === 'number' && L.scoredBy !== 'keywords' ? L.fit : ins.fit, fc = typeof fit === 'number' ? cls(fit) : ''
    const why = L?.notFit || ins.notFit, has = ins.matches || [], gaps = ins.gaps || [], a = ins.ats
    return `${head}
      ${typeof fit === 'number' ? `<div class="score">${ring(fit, fc)}<div><b class="${fc}">${word(fit)}</b><span class="m">${esc(ins.verdict || 'Scored in Jhunt.')}</span></div></div>`
        : `<div class="note bad">${svg(P.warn)}<div><b>Not enough to score</b>Jhunt found ${(job?.description || '').length ? `only ${job.description.length} characters` : 'none'} of the posting's text on this page. Select the job's text with your mouse and press <b style="display:inline">Read my selection</b>, or open the job on its own page.</div></div><button class="btn wide" data-do="selection">Read my selection</button>`}
      ${why ? `<div class="note bad">${svg(P.warn)}<div><b>Check before you apply</b>${esc(why)}</div></div>` : ''}
      ${a ? `<div class="well ${cls(a.pct / 10)}"><h4>ATS keywords<span>${a.pct}%</span></h4><div class="bar"><i style="width:${a.pct}%"></i></div>
        <div class="m">Your resume has ${a.have} of the ${a.of} keywords this posting asks for.${a.missing.length ? ' Missing:' : ''}</div>${a.missing.length ? `<div class="kw">${a.missing.map((k) => `<span>${esc(k)}</span>`).join('')}</div>` : ''}</div>` : ''}
      ${has.length || gaps.length ? `<details ${mem('jhuntWhy') === '0' ? '' : 'open'}><summary>Why this score<span class="n">${has.length} for, ${gaps.length} against</span>${svg(P.chev, 16)}</summary><div class="lists">
        ${has.length ? `<div><h5>You have</h5><ul>${has.slice(0, 3).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}${gaps.length ? `<div><h5>Gaps</h5><ul class="gaps">${gaps.slice(0, 3).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}</div></details>` : ''}
      ${st.note ? `<div class="note good" role="status">${svg(P.ok)}<div>${esc(st.note)}</div></div>` : ''}
      ${L ? `<div class="row">${L.resume ? `<a class="btn primary" target="_blank" rel="noopener" href="${DASH}/#apply/${esc(L.id)}">${svg(P.send, 16)}Review and apply</a>`
            : st.tailoring ? `<button class="btn primary" disabled>${svg(P.wand, 16)}Tailoring…</button>` : `<button class="btn primary" data-do="tailor">${svg(P.wand, 16)}Tailor resume</button>`}
          <a class="btn" target="_blank" rel="noopener" href="${DASH}/#apply/${esc(L.id)}">${svg(P.open, 16)}Open</a></div>`
        : `<button class="btn primary wide" data-do="save" ${st.busy ? 'disabled' : ''}>${st.busy ? `<span class="spin"></span>${esc(st.busy)}` : `${svg(P.mark)}Save to Jhunt`}</button>`}`
  }
  function draw() {
    const L = st.listed, fit = L?.fit ?? st.ins?.fit, now = !st.on ? '' : st.open ? 'card' : 'tab', fresh = now !== shape ? ' fresh' : '' // it slides in when it appears, not on every change inside it
    const html = !st.on ? '' : st.open
      ? `<div class="card${fresh}" role="complementary" aria-label="Jhunt"><div class="head"><span class="logo">${svg(P.mark, 20)}</span><b>Jhunt</b>${L ? `<span class="chip in">${svg(P.ok, 14)}${LABEL[L.status] || esc(L.status)}</span>` : st.ins && !st.form && !st.error ? '<span class="chip new">Not saved yet</span>' : ''}
          <button class="btn quiet" data-do="fold" aria-label="Fold Jhunt away" title="Fold away (Esc)">${svg(P.chev)}</button></div><div class="body">${body()}</div></div>`
      : `<button class="tab${fresh}" data-do="unfold" aria-label="Open Jhunt${typeof fit === 'number' ? `: fit ${fit} out of 10` : ''}">${svg(P.mark, 22)}${typeof fit === 'number' ? `<b class="${cls(fit)}">${fit}</b>` : st.ins ? '' : '<span class="spin"></span>'}<small>Jhunt</small></button>`
    if (html.replace(' fresh', '') === drawn) return // nothing changed: leave the page alone
    drawn = html.replace(' fresh', ''); shape = now; frame.innerHTML = html
    if (html && !host.isConnected) document.documentElement.append(host)
  }
  const set = (patch) => { st = { ...st, ...patch }; draw() }
  const grab = () => { try { return jhuntGrab() } catch { return null } }

  async function read(job) {
    const mine = ++turn, had = kept(job.url)
    last = { title: job.title, desc: job.description }
    set({ on: true, open: forced || mem('jhuntFolded') !== '1', job, ins: had, listed: had?.listed || null, error: '', note: '', form: false, tailoring: false, busy: '' })
    const r = await ask({ type: 'insight', job })
    if (mine !== turn) return // another job was opened while Jhunt was answering: this answer is for a job no longer on screen
    if (!r.ok) return had ? null : set({ error: r.error })
    kept(job.url, { ...r, job: { title: job.title, company: job.company, url: job.url } })
    set({ ins: r, listed: r.listed || null })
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
    const listed = { id: r.id, title: job.title, company: job.company, status: 'recommended', fit: null, scoredBy: 'keywords', resume: false }
    if (st.ins) kept(job.url, { ...st.ins, listed })
    set({ busy: '', note: r.existed ? 'This job was already in your Jhunt list.' : 'Saved. It is in Recommended in Jhunt.', listed })
    refresh()
  }
  async function tailor() {
    set({ tailoring: true, note: 'Starting…' })
    const r = await ask({ type: 'tailor', id: st.listed.id })
    set(r.ok ? { note: 'Your resume is being tailored in Jhunt. It moves to Ready to send when it is done.' } : { tailoring: false, note: '', error: r.error })
  }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-do]'); if (!b) return
    const d = b.dataset.do
    if (d === 'fold') { mem('jhuntFolded', '1'); set({ open: false }) }
    if (d === 'unfold') { mem('jhuntFolded', ''); set({ open: true }) }
    if (d === 'save') save()
    if (d === 'formsave') { const v = (k) => root.querySelector(`[data-f=${k}]`).value.trim(); if (!v('title') || !v('company')) return set({ note: 'Both are needed.' }); save({ ...st.job, title: v('title'), company: v('company') }) }
    if (d === 'tailor') tailor()
    if (d === 'retry') { seenUrl = ''; set({ error: '' }); check() }
    if (d === 'selection') { const j = grab(); if (!j || String(getSelection()).trim().length <= 200) return set({ note: 'Select more of the posting first: at least a few lines.' }); read(j) }
  })
  root.addEventListener('toggle', (e) => { if (e.target.tagName === 'DETAILS') mem('jhuntWhy', e.target.open ? '1' : '0') }, true) // the choice is kept from job to job
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && st.open && !st.form) { mem('jhuntFolded', '1'); set({ open: false }) } })

  // Job sites change the job without loading a new page, so the address is watched: a new one is a new job.
  // A job site swaps one job for another in two steps: first the address, then, a moment later, the page. Read in
  // between, the page still holds the job you left. So a new address is not read until the page has let go of the last
  // job's text and has stopped changing.
  async function check() {
    if (location.href === seenUrl || document.hidden) return
    const url = seenUrl = location.href, likely = forced || jobAddress(), mine = ++turn
    const had = likely ? kept(grab()?.url) : null // a job seen before in this visit is shown at once, from what Jhunt said then
    // the frame goes up at once on a job's address; elsewhere nothing shows until the page proves to hold a job
    set(likely ? { on: true, open: forced || mem('jhuntFolded') !== '1', job: had?.job || null, ins: had, listed: had?.listed || null, error: '', note: '', form: false, busy: '', tailoring: false } : { on: false })
    let before = ''
    looking = true
    try { return await look() } finally { if (mine === turn) looking = false }
    async function look() {
    for (let i = 0; i < 40 && mine === turn; i++) { // look often, for ten seconds
      const j = grab(), now = j ? `${j.title}\n${j.description}` : ''
      const moved = !!j && (!last.desc || j.description !== last.desc), settled = !!now && now === before
      if (j && likely && !had && j.title && !st.job?.title && (moved || j.title !== last.title)) set({ job: { ...j } }) // the new title, as soon as the page has it
      // text that is still the last job's after three seconds is taken as it is: two addresses can hold one posting
      if (j && settled && (looksLikeJob(j) ? moved || i >= 12 : forced && i >= 8)) return read(j)
      before = now
      await new Promise((r) => setTimeout(r, 250))
    }
    if (mine !== turn) return
    if (forced) set({ on: true, open: true, job: grab() || { title: '', company: '', description: '', url }, ins: { thin: true }, listed: null, busy: '', error: '', form: false })
    else if (!had) set({ on: false }) // the address looked like a job, the page was not one
    }
  }
  // Some pages change the job and keep the address, and a tab left in the background can change while it is not
  // looked at. So the page is compared with what was last read, now and then and whenever the tab is shown again: text
  // that has changed, and stayed changed for two looks, is read afresh.
  let looking = false, seenText = ''
  function heal() {
    if (document.hidden || looking || location.href !== seenUrl || !st.on || st.form || st.busy) return
    const j = grab(), now = j ? `${j.title}\n${j.description}` : ''
    if (j && looksLikeJob(j) && j.description !== last.desc && now === seenText) { seenUrl = ''; check() }
    seenText = now
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { check(); setTimeout(heal, 300); setTimeout(heal, 900) } })
  chrome.runtime.onMessage.addListener((m) => { if (m?.type === 'show') { forced = true; mem('jhuntFolded', ''); seenUrl = ''; check() } })
  window.__jhunt = true
  // The address is the first thing to change when another job is opened: the panel clears the moment it does.
  check(); setInterval(check, 100); setInterval(heal, 1500)
  try { window.navigation.addEventListener('currententrychange', () => check()) } catch {} // told at once, where the browser can tell
  window.addEventListener('popstate', () => check())
})()
