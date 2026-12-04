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
  const LABEL = { recommended: 'Recommended', ready: 'Ready to apply', applied: 'Applied', interview: 'Interview', offer: 'Offer', rejected: 'Rejected', skipped: 'Skipped' }
  const svg = (d, n = 18) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
  const P = { mark: '<circle cx="11" cy="13" r="7.5"/><circle cx="11" cy="13" r="2.4" fill="currentColor" stroke="none"/><path d="M21 3 12.6 11.4m0 0h3.8m-3.8 0V7.6"/>',
    wand: '<path d="m5 19 9.5-9.5M14.5 5.5l.6 1.9 1.9.6-1.9.6-.6 1.9-.6-1.9-1.9-.6 1.9-.6zM18.5 12.5l.4 1.1 1.1.4-1.1.4-.4 1.1-.4-1.1-1.1-.4 1.1-.4z"/>',
    open: '<path d="M13.5 5H19v5.5M19 5l-8 8M10 6.5H6.5A1.5 1.5 0 0 0 5 8v9.5A1.5 1.5 0 0 0 6.5 19H16a1.5 1.5 0 0 0 1.5-1.5V14"/>',
    send: '<path d="M20.5 3.5 3.5 10.5l6.5 2.5m10.5-9.5L13 20.5 10 13m10.5-9.5L10 13"/>',
    copy: '<rect x="9" y="9" width="10.5" height="10.5" rx="2"/><path d="M15 9V6.5a2 2 0 0 0-2-2H6.5a2 2 0 0 0-2 2V13a2 2 0 0 0 2 2H9"/>', file: '<path d="M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-10.5A.5.5 0 0 1 6.5 20V4a.5.5 0 0 1 .5-.5z"/><path d="M14 3.5V8h4M9.5 13h5M9.5 16.5h5"/>',
    user: '<circle cx="12" cy="8.500" r="3.500"/><path d="M5 19.5a7 7 0 0 1 14 0"/>', chat: '<path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5h-9l-4.5 3.5v-3.5H5A1.5 1.5 0 0 1 3.5 15V7A1.5 1.5 0 0 1 5 5.5z"/>',
    chev: '<path d="m9.5 6 6 6-6 6"/>', ok: '<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.3 2.4 2.4 4.6-5"/>', warn: '<path d="M12 4 21 19.5H3z"/><path d="M12 10v4.5M12 17v.3"/>' }
  // The dashboard's own colours, shadows and shapes (dashboard/index.html, :root), so the two read as one product.
  // Type has five sizes, one per role: 11.5px labels, 13px supporting text, 14px body and section heads (heads in
  // semibold), 16px titles, 24px the score. Letter spacing follows Inter's own advice for each size.
  const CSS = `
    :host { all: initial; position: fixed; right: 0; top: 50%; transform: translateY(-50%); z-index: 2147483647; color-scheme: light;
      --ground: #E9EDF4; --ink: #14213D; --muted: #4F5B75; --accent: #2447F9; --line: rgba(20, 33, 61, .1); --strong: #07674F; --try: #815304; --weak: #B8324E; --track: #9AA6BC;
      --sd: #C9D1DE; --sl: #FFFFFF; --raised-sm: 3px 3px 7px var(--sd), -3px -3px 7px var(--sl); --inset: inset 2px 2px 5px var(--sd), inset -2px -2px 5px var(--sl);
      --display: "Jhunt Inter", "Avenir Next", "Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif;
      font: 14px/1.5 "Jhunt Inter", system-ui, -apple-system, "Segoe UI", sans-serif; font-feature-settings: "cv11", "ss03"; letter-spacing: -0.006em; -webkit-font-smoothing: antialiased; color: var(--ink); }
    * { box-sizing: border-box; } button, a, input { font: inherit; color: inherit; }
    .btn { background: #F1F4F9; border: 1px solid rgba(255, 255, 255, .9); border-radius: 11px; padding: 8px 14px; min-height: 38px; cursor: pointer; text-decoration: none; color: var(--ink); display: inline-flex; align-items: center; justify-content: center; gap: 7px; white-space: nowrap; box-shadow: var(--raised-sm); font-weight: 500; transition: box-shadow .15s, transform .12s, color .15s, background-color .15s; }
    .btn:hover { color: var(--accent); } .btn:active { box-shadow: var(--inset); transform: translateY(1px); } .btn:disabled { opacity: .6; cursor: default; }
    .btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; font-weight: 600; } .btn.primary:hover { background: #1836D4; color: #fff; }
    .btn.quiet { background: none; border-color: transparent; box-shadow: none; color: var(--muted); padding: 6px; min-height: 0; } .btn.wide { width: 100%; min-height: 44px; }
    .btn:focus-visible, input:focus-visible, summary:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .card { width: 356px; max-width: calc(100vw - 16px); max-height: min(86vh, 660px); margin-right: 14px; display: flex; flex-direction: column; background: var(--ground); border: 1px solid rgba(255, 255, 255, .9); border-radius: 22px; box-shadow: 0 22px 60px rgba(20, 33, 61, .32), 0 2px 8px rgba(20, 33, 61, .12); overflow: hidden; }
    .head { display: flex; align-items: center; gap: 10px; padding: 14px 12px 12px 16px; }
    .logo { width: 34px; height: 34px; border-radius: 11px; display: grid; place-items: center; box-shadow: var(--raised-sm); color: var(--accent); background: #F1F4F9; flex: none; }
    .head b { font: 700 16px/1 var(--display); letter-spacing: -.011em; flex: 1; }
    .chip { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px; font-size: 13px; font-weight: 600; white-space: nowrap; }
    .chip.in { color: var(--strong); background: rgba(7, 103, 79, .11); } .chip.new { color: var(--accent); background: rgba(36, 71, 249, .1); }
    .body { padding: 2px 16px 16px; display: grid; gap: 14px; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }
    .job b { display: block; font: 600 16px/1.3 var(--display); letter-spacing: -.011em; } .m { color: var(--muted); font-size: 13px; }
    .score { display: grid; grid-template-columns: 68px 1fr; gap: 14px; align-items: center; padding: 14px; border-radius: 16px; background: var(--ground); box-shadow: var(--raised-sm); }
    .ring { display: block; } .ring text { font: 700 24px var(--display); letter-spacing: -.02em; font-variant-numeric: tabular-nums; }
    .strong { color: var(--strong); } .try { color: var(--try); } .weak { color: var(--weak); }
    .score b { display: block; font: 600 16px/1.2 var(--display); letter-spacing: -.011em; } .score .m { color: var(--muted); display: block; margin-top: 3px; line-height: 1.4; }
    .well { border-radius: 14px; padding: 12px 14px; box-shadow: var(--inset); display: grid; gap: 7px; }
    .well h4 { margin: 0; display: flex; justify-content: space-between; align-items: baseline; font: 600 14px/1.2 var(--display); color: var(--ink); } .well h4 span { font-variant-numeric: tabular-nums; }
    .bar { height: 7px; border-radius: 4px; background: rgba(154, 166, 188, .35); overflow: hidden; } .bar i { display: block; height: 100%; border-radius: 4px; background: currentColor; }
    .kw { display: flex; flex-wrap: wrap; gap: 6px; } .kw span { padding: 2px 9px; border-radius: 9px; font-size: 13px; font-weight: 500; color: #A82B45; background: rgba(184, 50, 78, .09); } /* a shade darker than --weak: 5:1 on its tint */
    details { border-radius: 14px; box-shadow: var(--raised-sm); background: var(--ground); } summary { list-style: none; cursor: pointer; display: flex; align-items: center; gap: 8px; padding: 11px 14px; font: 600 14px/1.2 var(--display); border-radius: 14px; }
    summary::-webkit-details-marker { display: none; } summary svg { color: var(--muted); transition: transform .2s; margin-left: auto; } details[open] summary svg { transform: rotate(90deg); }
    summary .n { color: var(--muted); font-weight: 500; font-size: 13px; font-variant-numeric: tabular-nums; } .lists { padding: 0 14px 12px; display: grid; gap: 10px; }
    .lists h5 { margin: 0 0 4px; font-size: 11.5px; font-weight: 600; letter-spacing: 0; color: var(--muted); } ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 5px; }
    li { display: grid; grid-template-columns: 14px 1fr; gap: 7px; font-size: 13px; line-height: 1.4; } li::before { content: "+"; font-weight: 700; color: var(--strong); } .gaps li::before { content: "\\2013"; color: var(--weak); }
    .note { display: grid; grid-template-columns: 18px 1fr; gap: 9px; padding: 11px 13px; border-radius: 14px; font-size: 13px; line-height: 1.45; }
    .note.bad { color: var(--weak); background: rgba(184, 50, 78, .09); } .note.good { color: var(--strong); background: rgba(7, 103, 79, .1); } .note b { display: block; }
    .row { display: flex; gap: 9px; } .row > * { flex: 1 1 0; }
    label { display: grid; gap: 5px; font-size: 13px; font-weight: 600; } input { background: var(--ground); border: 0; border-radius: 11px; padding: 9px 13px; box-shadow: var(--inset); width: 100%; font-weight: 400; }
    .spin { width: 16px; height: 16px; border-radius: 50%; border: 2px solid rgba(154, 166, 188, .5); border-top-color: var(--accent); display: inline-block; flex: none; }
    .sk { border-radius: 10px; background: linear-gradient(100deg, rgba(154, 166, 188, .22) 40%, rgba(255, 255, 255, .7) 50%, rgba(154, 166, 188, .22) 60%) 0 0 / 220% 100%; }
    .seg { display: flex; gap: 4px; padding: 4px; border-radius: 13px; box-shadow: var(--inset); } .seg button { flex: 1; border: 0; background: none; padding: 6px 10px; border-radius: 10px; cursor: pointer; color: var(--muted); font-weight: 500; }
    .seg button[aria-pressed=true] { background: var(--ground); box-shadow: var(--raised-sm); color: var(--ink); font-weight: 600; }
    .how { display: flex; flex-wrap: wrap; gap: 4px 8px; align-items: baseline; } .link { background: none; border: 0; padding: 0; color: var(--accent); cursor: pointer; text-decoration: underline; font-size: 13px; }
    .sec { display: grid; gap: 8px; } .sec > h4 { margin: 0; font: 600 14px/1.2 var(--display); display: flex; align-items: center; gap: 7px; } .sec > h4 svg { color: var(--accent); }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; } .chipb { border: 1px solid rgba(255, 255, 255, .9); background: #F1F4F9; border-radius: 10px; padding: 5px 10px; cursor: pointer; box-shadow: var(--raised-sm); max-width: 100%; text-align: left; display: grid; }
    .chipb small { font-size: 11.5px; letter-spacing: 0; color: var(--muted); line-height: 1.2; } .chipb span { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .chipb:hover span { color: var(--accent); } .chipb:active { box-shadow: var(--inset); } .chipb.done { background: rgba(7, 103, 79, .1); }
    textarea { font: inherit; font-size: 13px; line-height: 1.5; background: var(--ground); border: 0; border-radius: 11px; padding: 9px 12px; box-shadow: var(--inset); width: 100%; resize: vertical; min-height: 84px; color: var(--ink); }
    .q { font-size: 13px; padding: 8px 11px; border-radius: 11px; box-shadow: var(--inset); color: var(--ink); } .q small { display: block; color: var(--muted); font-size: 11.5px; letter-spacing: 0; }
    .pick { display: grid; gap: 6px; max-height: 260px; overflow-y: auto; padding: 2px; } .pick button { text-align: left; border: 1px solid rgba(255, 255, 255, .9); background: #F1F4F9; border-radius: 11px; padding: 8px 11px; cursor: pointer; box-shadow: var(--raised-sm); display: grid; }
    .pick button:hover b { color: var(--accent); } .pick b { font: 600 14px/1.3 var(--display); } .pick span { font-size: 13px; color: var(--muted); }
    .tab { margin: 0; border-radius: 16px 0 0 16px; border: 1px solid rgba(255, 255, 255, .9); border-right: 0; padding: 12px 10px 10px; display: grid; justify-items: center; gap: 5px; cursor: pointer; background: var(--ground); color: var(--accent); box-shadow: -8px 10px 30px rgba(20, 33, 61, .3); transition: padding .15s; }
    .tab:hover { padding-right: 16px; } .tab b { font: 700 16px/1 var(--display); letter-spacing: -.011em; font-variant-numeric: tabular-nums; } .tab small { font: 600 11.5px/1 var(--display); letter-spacing: .06em; text-transform: uppercase; color: var(--muted); }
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
  // The dashboard's font, carried in the extension. A page's own fonts do not reach into the panel, and a font named
  // inside the panel is not looked up, so it is given to the page under a name no site uses. Where a site refuses it,
  // the panel falls back to the computer's own font. The panel waits for it (600ms at most) so its text does not jump.
  let typed = false
  const show = () => { typed = true; if (frame.firstChild && !host.isConnected) document.documentElement.append(host) }
  setTimeout(show, 600)
  try { const inter = new FontFace('Jhunt Inter', `url(${chrome.runtime.getURL('fonts/InterVariable.woff2')})`, { weight: '100 900' }); inter.load().then(() => { document.fonts.add(inter); show() }, show) } catch { show() }

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const STALE = { ok: false, error: 'The Jhunt extension was updated. Reload this page.' }
  const ask = (msg) => new Promise((done) => { try { chrome.runtime.sendMessage(msg, (r) => done(chrome.runtime.lastError || !r ? STALE : r)) } catch { done(STALE) } })
  const mem = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v) } catch { return null } }
  const cls = (f) => f >= 7 ? 'strong' : f >= 5 ? 'try' : 'weak', word = (f) => f >= 7 ? 'Strong fit' : f >= 5 ? 'Worth a try' : 'Weak fit'
  // What Jhunt said about a job, kept for this visit: going back to it shows it at once.
  const kept = (url, ins) => { if (ins === undefined) { try { const c = JSON.parse(mem(`jhunt:${url}`) || 'null'); return c && Date.now() - c.at < 10 * 60e3 ? c.ins : null } catch { return null } } mem(`jhunt:${url}`, JSON.stringify({ at: Date.now(), ins })) }

  // st: { on, open, busy, job (what the page says), ins (what Jhunt makes of it), listed, error, note, form, tailoring,
  //       mode ('fit' the job's score, 'kit' what you send, 'done'), kit, how, pick (jobs to choose from), q, answer, did }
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

  // ---- On an application form: what you send for this job, each a press away from the box you clicked on the form.
  const HOW = { page: 'It is the job on this page.', address: 'You applied from this address before.', followed: 'You came here from its posting.', title: 'Matched by its title and company.', picked: 'You picked it.' }
  function kitBody() {
    const { kit: K, listed: L } = st
    if (st.mode === 'done') return `<div class="note good">${svg(P.ok)}<div><b>It looks like your application went through</b>${L ? `${esc(L.title)}, ${esc(L.company)}` : 'Jhunt could not tell which job this was for.'}</div></div>
      ${L ? (L.status === 'applied' || st.did === 'applied' ? '<div class="m">Marked applied in Jhunt.</div>' : `<button class="btn primary wide" data-do="applied">${svg(P.ok)}Mark applied in Jhunt</button>`) : ''}`
    if (st.pick) return `<div class="m"><b style="color:var(--ink)">Which job is this form for?</b><br>Jhunt could not tell from the page. Pick it once and this address is remembered.</div>
      <div class="pick">${st.pick.map((j) => `<button data-do="pick" data-id="${esc(j.id)}"><b>${esc(j.title)}</b><span>${esc(j.company)} · ${LABEL[j.status] || esc(j.status)}${j.resume ? ' · resume ready' : ''}</span></button>`).join('') || '<div class="m">You have no open jobs in Jhunt yet.</div>'}</div>
      <button class="link" data-do="newjob">It is a job I have not saved</button>`
    if (st.error) return `<div class="note bad" role="alert">${svg(P.warn)}<div><b>Jhunt did not answer</b>${esc(st.error)}</div></div><button class="btn wide" data-do="rekit">Try again</button>`
    if (!K) return `<div class="job"><div class="sk" style="height:17px;width:78%"></div><div class="sk" style="height:12px;width:44%;margin-top:7px"></div></div><div class="sk" style="height:60px;border-radius:14px"></div><div class="sk" style="height:90px;border-radius:14px"></div>`
    const target = fieldName(lastField), hasFile = !!fileInput()
    return `<div class="job"><b>${esc(K.job.title)}</b><span class="m">${esc(K.job.company)}</span>
        <span class="how m">${HOW[st.how] || ''}<button class="link" data-do="notthis">Not this job?</button></span></div>
      <div class="q" role="status"><small>${target ? 'A press below fills the box you clicked:' : 'Click a box on the form, then press something below to fill it.'}</small>${target ? esc(target) : 'Until then, a press copies.'}</div>
      <div class="sec"><h4>${svg(P.file, 16)}Resume</h4>${K.pdf ? `<div class="row"><button class="btn primary" data-do="attach" ${hasFile ? '' : 'disabled title="This page has no upload box yet"'}>${st.did === 'attach' ? 'Attached' : 'Attach to this form'}</button><button class="btn" data-do="download">Download</button></div><div class="m">${esc(K.pdfName)}</div>`
        : `<div class="m">No tailored resume for this job yet.</div>${st.tailoring ? '<button class="btn" disabled>Tailoring…</button>' : `<button class="btn" data-do="tailor">${svg(P.wand, 16)}Tailor resume</button>`}`}</div>
      ${K.details.length ? `<div class="sec"><h4>${svg(P.user, 16)}Your details</h4><div class="chips">${K.details.map((d, i) => `<button class="chipb ${st.did === `d${i}` ? 'done' : ''}" data-do="detail" data-i="${i}" title="${esc(d.full)}"><small>${esc(d.label)}</small><span>${esc(d.value)}</span></button>`).join('')}</div></div>` : ''}
      ${K.cover ? `<details ${mem('jhuntCover') === '1' ? 'open' : ''} data-keep="jhuntCover"><summary>Cover letter<span class="n">${K.cover.trim().split(/\s+/).length} words</span>${svg(P.chev, 16)}</summary><div class="lists"><textarea data-f="cover" rows="7" aria-label="Cover letter">${esc(K.cover)}</textarea>
        <div class="row"><button class="btn" data-do="usecover">${target ? 'Fill the box' : 'Copy'}</button></div></div></details>` : ''}
      <div class="sec"><h4>${svg(P.chat, 16)}A question on the form</h4>
        ${st.answer !== undefined ? `<textarea data-f="answer" rows="5" aria-label="Answer">${esc(st.answer)}</textarea><div class="m">${esc(st.answerFrom || '')}</div><div class="row"><button class="btn primary" data-do="useanswer">${target ? 'Fill the box' : 'Copy'}</button><button class="btn" data-do="answer">Write another</button></div>`
          : `<div class="m">${target ? 'Answers the question of the box you clicked, from your saved answers first, then with your AI.' : 'Click the question\'s box on the form first.'}</div><button class="btn" data-do="answer" ${target && !st.busy ? '' : 'disabled'}>${st.busy ? `<span class="spin"></span>${esc(st.busy)}` : `${svg(P.wand, 16)}Answer it`}</button>`}</div>
      ${st.note ? `<div class="note good" role="status">${svg(P.ok)}<div>${esc(st.note)}</div></div>` : ''}
      ${K.job.status === 'applied' || st.did === 'applied' ? '<div class="m">Marked applied in Jhunt.</div>' : `<button class="btn wide" data-do="applied">${svg(P.ok)}I sent it: mark applied</button>`}
      <div class="m">Jhunt fills only what you press, and never sends the form.</div>`
  }
  // A newer extension is on this computer: one press reloads it, and this page with it.
  const updateBar = () => st.stale === 'manual' ? `<div class="note bad">${svg(P.warn)}<div><b>Add the Jhunt extension again</b>This copy was added from a download, so reloading cannot give it the new version. The Extension card in Jhunt shows how.</div></div>`
    : st.stale ? `<div class="note good">${svg(P.ok)}<div><b>Reload the Jhunt extension</b>A newer version is in your Jhunt folder, but this browser is still running the old one. Reloading also reloads this page, so finish what you are typing first.<br><button class="link" data-do="update">Reload extension</button></div></div>` : ''
  function body() {
    if (st.mode === 'kit' || st.mode === 'done') return updateBar() + kitBody()
    return updateBar() + fitBody()
  }
  function fitBody() {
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
      ? `<div class="card${fresh}" role="complementary" aria-label="Jhunt"><div class="head"><span class="logo">${svg(P.mark, 20)}</span><b>Jhunt</b>${st.mode === 'done' ? '<span class="chip in">Sent</span>' : st.mode === 'kit' ? '<span class="chip new">Application form</span>' : L ? `<span class="chip in">${svg(P.ok, 14)}${LABEL[L.status] || esc(L.status)}</span>` : st.ins && !st.form && !st.error ? '<span class="chip new">Not saved yet</span>' : ''}
          <button class="btn quiet" data-do="fold" aria-label="Fold Jhunt away" title="Fold away (Esc)">${svg(P.chev)}</button></div>
          ${st.ins && (st.kit || st.pick) && st.mode !== 'done' ? `<div style="padding:0 16px 12px"><div class="seg" role="group" aria-label="What to show"><button data-do="mode" data-m="fit" aria-pressed="${st.mode !== 'kit'}">The job</button><button data-do="mode" data-m="kit" aria-pressed="${st.mode === 'kit'}">Apply kit</button></div></div>` : ''}
          <div class="body">${body()}</div></div>`
      : `<button class="tab${fresh}" data-do="unfold" aria-label="Open Jhunt${typeof fit === 'number' ? `: fit ${fit} out of 10` : ''}">${svg(P.mark, 22)}${typeof fit === 'number' ? `<b class="${cls(fit)}">${fit}</b>` : st.ins ? '' : '<span class="spin"></span>'}<small>Jhunt</small></button>`
    if (html.replace(' fresh', '') === drawn) return // nothing changed: leave the page alone
    // Parsed into nodes rather than set as innerHTML: every value in it went through esc() already, and this is the
    // way Mozilla's add-on checks accept. A parsed page runs no script.
    drawn = html.replace(' fresh', ''); shape = now; frame.replaceChildren(...new DOMParser().parseFromString(html, 'text/html').body.childNodes)
    if (html && typed && !host.isConnected) document.documentElement.append(host)
  }
  const set = (patch) => { st = { ...st, ...patch }; draw() }
  const grab = () => { try { return jhuntGrab() } catch { return null } }

  async function read(job) {
    const mine = ++turn, had = kept(job.url)
    last = { title: job.title, desc: job.description }
    set({ on: true, open: forced || mem('jhuntFolded') !== '1', job, ins: had, listed: had?.listed || st.kit?.job || null, error: '', note: '', form: false, tailoring: false, busy: '', mode: st.mode === 'kit' && userMode ? 'kit' : 'fit' })
    const r = await ask({ type: 'insight', job })
    if (mine !== turn) return // another job was opened while Jhunt was answering: this answer is for a job no longer on screen
    if (!r.ok) return had ? null : set({ error: r.error })
    kept(job.url, { ...r, job: { title: job.title, company: job.company, url: job.url } })
    set({ ins: r, listed: r.listed || null })
    ask({ type: 'seen', job: r.listed || null }) // the page this one sends you to will know which job it is for, or that it is for none of yours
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
    ask({ type: 'seen', job: listed })
    refresh()
  }
  async function tailor() {
    set({ tailoring: true, note: 'Starting…' })
    const r = await ask({ type: 'tailor', id: st.listed.id })
    set(r.ok ? { note: 'Your resume is being tailored in Jhunt. It moves to Ready to apply when it is done.' } : { tailoring: false, note: '', error: r.error })
  }
  // ---- What kind of page this is. A form is known by its boxes: an upload beside a name or an email, or three such boxes.
  let page = '', lastField = null, userMode = false, kitTurn = 0
  let noKit = false, forcedTry = false, doneLooks = 0 // you said the form is for no job of yours; the toolbar button's one try; how often this address was read for "sent"
  const boxes = () => [...document.querySelectorAll('input, textarea, select')].filter((e) => !host.contains(e) && e.type !== 'hidden' && (e.type === 'file' || e.offsetParent))
  const words = (e) => `${e.name || ''} ${e.id || ''} ${e.autocomplete || ''} ${e.getAttribute('aria-label') || ''} ${e.placeholder || ''}`
  const fileInput = () => { const all = boxes().filter((e) => e.type === 'file'); return all.find((e) => /resume|cv|curriculum/i.test(`${words(e)} ${fieldName(e)}`)) || all.find((e) => !/cover|photo|avatar|image/i.test(`${words(e)} ${fieldName(e)} ${e.accept || ''}`)) || null }
  function pageKind() {
    const all = boxes(), named = all.filter((e) => /name|e-?mail|phone|resume|\bcv\b|cover|linkedin/i.test(words(e))).length
    if ((all.some((e) => e.type === 'file') && named >= 1) || named >= 3) return 'form'
    if (all.length < 2 && (page === 'form' || doneLooks++ < 5) && /thank(s| you) for applying|application (has been |was |is )?(submitted|received|sent|complete)|we(.ve| have) received your application|successfully applied/i.test((document.body?.innerText || '').slice(0, 5000))) return 'done'
    return ''
  }
  // What a box on the form asks for, in the form's own words: its label, or failing that the text just before it.
  function fieldName(e) {
    if (!e || !e.isConnected) return ''
    const by = (e.getAttribute('aria-labelledby') || '').split(/\s+/).map((id) => document.getElementById(id)?.innerText || '').join(' ').trim()
    const lab = (e.id && document.querySelector(`label[for="${window.CSS.escape(e.id)}"]`)?.innerText) || e.closest('label')?.innerText || ''
    let near = ''
    for (let p = e.parentElement, i = 0; p && i < 3 && !near; p = p.parentElement, i++) near = [...p.querySelectorAll('label, legend, h1, h2, h3, h4, p, span, div')].map((x) => (x.contains(e) ? '' : x.innerText || '').trim()).find((x) => x.length > 2 && x.length < 300) || ''
    return (by || lab || e.getAttribute('aria-label') || near || e.placeholder || e.name || '').replace(/\s+/g, ' ').replace(/\*\s*$/, '').trim().slice(0, 300)
  }
  const isBox = (e) => !!e && !host.contains(e) && (e.isContentEditable || e.matches?.('textarea, input:not([type=hidden]):not([type=file]):not([type=checkbox]):not([type=radio]):not([type=submit]):not([type=button]):not([type=search])'))
  // Puts text in a box the way typing would, so a form built with React or the like sees it too.
  function fill(e, text) {
    e.focus()
    if (e.isContentEditable) return document.execCommand('insertText', false, text)
    const proto = e instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(e, text)
    for (const type of ['input', 'change']) e.dispatchEvent(new Event(type, { bubbles: true }))
  }
  // Fill the box you clicked, or copy when you have clicked none (or it is gone).
  async function put(text, what, did) {
    if (lastField?.isConnected && isBox(lastField)) { fill(lastField, text); return set({ did, note: `${what} put in "${fieldName(lastField).slice(0, 60) || 'the box you clicked'}".` }) }
    try { await navigator.clipboard.writeText(text); set({ did, note: `${what} copied.` }) } catch { set({ note: 'Could not copy. Select the text and copy it by hand.' }) }
  }
  const pdfFile = async () => { const r = await ask({ type: 'file', path: st.kit.pdf }); if (!r.ok) { set({ note: '', error: r.error }); return null } return new File([Uint8Array.from(atob(r.b64), (ch) => ch.charCodeAt(0))], st.kit.pdfName, { type: 'application/pdf' }) }
  async function attach() {
    const input = fileInput(), f = input && await pdfFile(); if (!f) return
    const dt = new DataTransfer(); dt.items.add(f); input.files = dt.files
    for (const type of ['input', 'change']) input.dispatchEvent(new Event(type, { bubbles: true }))
    set({ did: 'attach', note: `${st.kit.pdfName} attached to the form. Check the form shows it.` })
  }
  async function download() {
    const f = await pdfFile(); if (!f) return
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(f), download: f.name }); document.documentElement.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
  // A saved answer to the same question, asked in other words: free and at once. Else your AI writes one.
  const sig = (s) => new Set((String(s).toLowerCase().match(/[a-z]{4,}/g) || []).filter((w) => !/^(what|your|with|this|that|have|please|about|tell|would|does|from|will|their|them|describe)$/.test(w)))
  async function answer() {
    const q = fieldName(lastField); if (!q) return
    const mine = sig(q), bank = st.answer === undefined && st.kit.answers.map((a) => { const o = sig(a.question); return [a, [...mine].filter((w) => o.has(w)).length / Math.max(1, Math.min(mine.size, o.size))] }).sort((x, y) => y[1] - x[1])[0]
    if (bank && bank[1] >= 0.6) return set({ answer: bank[0].answer, answerFrom: 'From your saved answers. Read it against this question before you use it.' })
    set({ busy: 'Writing…' })
    const r = await ask({ type: 'answer', id: st.kit.job.id, question: q })
    set(r.ok ? { busy: '', answer: r.text, answerFrom: 'Written by your AI from your profile. Read it before you use it.' } : { busy: '', note: '', error: r.error })
  }
  async function openKit(job, how, quiet) {
    const mine = ++kitTurn
    set({ on: true, open: st.open ?? (forced || mem('jhuntFolded') !== '1'), listed: job, how, pick: null, kit: null, error: '', note: '', answer: undefined, did: '', ...(quiet ? {} : { mode: 'kit' }) })
    if (how !== 'address' && how !== 'page') ask({ type: 'link', id: job.id, url: location.href }) // remembered, so the next visit needs no asking
    ask({ type: 'seen', job })
    const r = await ask({ type: 'kit', id: job.id })
    if (mine !== kitTurn) return
    set(r.ok ? { kit: r, listed: r.job } : { error: r.error })
  }
  async function pickJob() { const r = await ask({ type: 'jobs' }); set({ on: true, open: forced || mem('jhuntFolded') !== '1', mode: 'kit', kit: null, pick: r.ok ? r.jobs : [], error: r.ok ? '' : r.error }) }
  // Which job is this form for? Its own address if you have applied from it before, then the job you came here from,
  // then its title and company. Jhunt asks only when none of those says, and never makes up a new job.
  async function whichJob(quiet) {
    if (st.listed) return openKit(st.listed, 'page', quiet)
    const j = grab() || {}, at = await ask({ type: 'lookup', url: location.href, title: j.title, company: j.company })
    if (!at.ok) return quiet ? null : set({ on: true, open: true, mode: 'kit', error: at.error })
    if (at.job && at.how === 'address') return openKit(at.job, 'address', quiet)
    // A page that shows a posting of its own says which job it is: the job you came from is not carried onto another job's page.
    const c = looksLikeJob({ title: j.title, description: j.description || '' }) ? { ok: false } : await ask({ type: 'carried' })
    if (c.ok && c.job) return openKit(c.job, 'followed', quiet)
    if (at.job) return openKit(at.job, 'title', quiet)
    return quiet ? null : pickJob()
  }
  async function watchPage() {
    if (document.hidden || location.href !== seenUrl) return
    const kind = pageKind()
    if (kind === page) return
    page = kind
    if (kind === 'form') return noKit ? null : whichJob(!!st.ins || looksLikeJob(grab() || { description: '' })) // a page that is both a posting and a form shows the job first
    if (kind === 'done') { const c = st.listed ? { job: st.listed } : await ask({ type: 'carried' }); return set({ on: true, open: true, mode: 'done', listed: c.job || null, kit: null, pick: null, error: '', note: '' }) }
    if (st.mode === 'kit' || st.mode === 'done') set(st.ins ? { mode: 'fit' } : { on: false, mode: 'fit' })
  }
  // The box you click on the form is the one a press in the panel fills. On a page that is both a posting and a form,
  // clicking into the form is what brings the apply kit up.
  function chose(e) {
    if (!isBox(e.target) || e.target === lastField) return
    lastField = e.target
    if (st.kit && st.mode !== 'kit' && !userMode && page === 'form') return set({ mode: 'kit' })
    if (st.mode === 'kit') { drawn = ''; draw() }
  }
  for (const type of ['focusin', 'pointerdown']) document.addEventListener(type, chose, true) // a click counts even where the page keeps the focus to itself

  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-do]'); if (!b) return
    const d = b.dataset.do
    if (d === 'mode') { userMode = true; set({ mode: b.dataset.m, note: '' }) }
    if (d === 'detail') { const x = st.kit.details[b.dataset.i]; put(lastField?.type === 'url' || /link|url|website|github|linkedin|portfolio/i.test(fieldName(lastField)) ? x.full : x.value, x.label, `d${b.dataset.i}`) }
    if (d === 'usecover') put(root.querySelector('[data-f=cover]').value, 'Cover letter', 'cover')
    if (d === 'useanswer') put(root.querySelector('[data-f=answer]').value, 'Answer', 'answer')
    if (d === 'answer') answer()
    if (d === 'attach') attach()
    if (d === 'download') download()
    if (d === 'applied') ask({ type: 'applied', id: st.listed.id }).then((r) => set(r.ok ? { did: 'applied', note: 'Marked applied in Jhunt.' } : { error: r.error }))
    if (d === 'notthis') pickJob()
    if (d === 'pick') openKit(st.pick.find((j) => j.id === b.dataset.id), 'picked')
    if (d === 'newjob') { forced = true; set({ mode: 'fit', pick: null }); seenUrl = ''; check(); noKit = true } // said once, it stays said for this address
    if (d === 'rekit') { set({ error: '' }); page = ''; watchPage() }
    if (d === 'fold') { mem('jhuntFolded', '1'); set({ open: false }) }
    if (d === 'unfold') { mem('jhuntFolded', ''); set({ open: true }) }
    if (d === 'save') save()
    if (d === 'formsave') { const v = (k) => root.querySelector(`[data-f=${k}]`).value.trim(); if (!v('title') || !v('company')) return set({ note: 'Both are needed.' }); save({ ...st.job, title: v('title'), company: v('company') }) }
    if (d === 'tailor') tailor()
    if (d === 'retry') { seenUrl = ''; set({ error: '' }); check() }
    if (d === 'update') { set({ stale: '', note: 'Reloading…' }); ask({ type: 'reload' }).then(() => setTimeout(() => location.reload(), 900)) }
    if (d === 'selection') { const j = grab(); if (!j || String(getSelection()).trim().length <= 200) return set({ note: 'Select more of the posting first: at least a few lines.' }); read(j) }
  })
  root.addEventListener('toggle', (e) => { if (e.target.tagName === 'DETAILS') mem(e.target.dataset.keep || 'jhuntWhy', e.target.open ? '1' : '0') }, true) // the choice is kept from job to job
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && st.open && !st.form) { mem('jhuntFolded', '1'); set({ open: false }) } })

  // Job sites change the job without loading a new page, so the address is watched: a new one is a new job.
  // A job site swaps one job for another in two steps: first the address, then, a moment later, the page. Read in
  // between, the page still holds the job you left. So a new address is not read until the page has let go of the last
  // job's text and has stopped changing.
  async function check() {
    if (location.href === seenUrl || document.hidden) return
    ask({ type: 'fresh' }).then((r) => { const stale = r.manual ? 'manual' : r.stale ? 'yes' : ''; if (stale !== (st.stale || '')) set({ stale }) }) // asked at each new address; the answer is kept a while
    const url = seenUrl = location.href, likely = forced || jobAddress(), mine = ++turn
    const had = likely ? kept(grab()?.url) : null // a job seen before in this visit is shown at once, from what Jhunt said then
    // the frame goes up at once on a job's address; elsewhere nothing shows until the page proves to hold a job
    page = ''; lastField = null; userMode = false; noKit = false; doneLooks = 0 // a new address: what kind of page it is, is looked at afresh
    set(likely ? { on: true, open: forced || mem('jhuntFolded') !== '1', job: had?.job || null, ins: had, listed: had?.listed || null, error: '', note: '', form: false, busy: '', tailoring: false, mode: 'fit', kit: null, pick: null, how: '', answer: undefined, did: '' } : { on: false, mode: 'fit', kit: null, pick: null, ins: null, listed: null, answer: undefined, did: '' })
    setTimeout(watchPage, 350)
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
    if (st.mode === 'kit' || st.mode === 'done') return // it is a form, and the panel is already helping with it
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
  chrome.runtime.onMessage.addListener((m) => { if (m?.type === 'show') { forced = true; forcedTry = false; mem('jhuntFolded', ''); seenUrl = ''; check() } })
  // the toolbar button on a form: say which job it is for, even where the page gave no sign
  const onForce = () => { if (forced && !forcedTry && !noKit && pageKind() === 'form' && !st.kit && !st.pick) { forcedTry = true; page = 'form'; whichJob(false) } } // once for each press
  setInterval(onForce, 1200)
  window.__jhunt = true
  // The address is the first thing to change when another job is opened: the panel clears the moment it does.
  check(); setInterval(check, 100); setInterval(heal, 1500); setInterval(watchPage, 1000)
  try { window.navigation.addEventListener('currententrychange', () => check()) } catch {} // told at once, where the browser can tell
  window.addEventListener('popstate', () => check())
})()
