// Jhunt on a job page and on an application form: a panel at the bottom right, drawn in the dashboard's own style.
// On a job's page it reads the posting and shows what Jhunt makes of it (the fit, the gaps, the ATS keywords), with one
// press to save the job or tailor a resume. On an application form it says which of your jobs the form is for, lets
// you pick another from all of them, and fills the whole form with one press: your details, the resume, the cover
// letter and the form's own questions. It never sends a form. It folds away to a small tab and talks only to
// background.js.
(() => {
  // A reloaded extension leaves its old script on the page, cut off from the extension. That copy is let go here, so
  // this one runs: otherwise the panel would stay dead until the page is reloaded.
  const prev = window.__jhunt
  if (prev && typeof prev.alive === 'function' && prev.alive()) return
  try { prev?.stop?.() } catch {}
  const rt = chrome.runtime
  const alive = () => { try { return !!rt.id } catch { return false } }

  const DASH = 'http://127.0.0.1:4747'
  const LABEL = { recommended: 'Recommended', ready: 'Ready to apply', applied: 'Applied', interview: 'Interview', offer: 'Offer', rejected: 'Rejected', skipped: 'Skipped' }
  const svg = (d, n = 18) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
  const P = { mark: '<circle cx="11" cy="13" r="7.5"/><circle cx="11" cy="13" r="2.4" fill="currentColor" stroke="none"/><path d="M21 3 12.6 11.4m0 0h3.8m-3.8 0V7.6"/>',
    wand: '<path d="m5 19 9.5-9.5M14.5 5.5l.6 1.9 1.9.6-1.9.6-.6 1.9-.6-1.9-1.9-.6 1.9-.6zM18.5 12.5l.4 1.1 1.1.4-1.1.4-.4 1.1-.4-1.1-1.1-.4 1.1-.4z"/>',
    open: '<path d="M13.5 5H19v5.5M19 5l-8 8M10 6.5H6.5A1.5 1.5 0 0 0 5 8v9.5A1.5 1.5 0 0 0 6.5 19H16a1.5 1.5 0 0 0 1.5-1.5V14"/>',
    send: '<path d="M20.5 3.5 3.5 10.5l6.5 2.5m10.5-9.5L13 20.5 10 13m10.5-9.5L10 13"/>',
    file: '<path d="M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-10.5A.5.5 0 0 1 6.5 20V4a.5.5 0 0 1 .5-.5z"/><path d="M14 3.5V8h4M9.5 13h5M9.5 16.5h5"/>',
    user: '<circle cx="12" cy="8.500" r="3.500"/><path d="M5 19.5a7 7 0 0 1 14 0"/>', chat: '<path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5h-9l-4.5 3.5v-3.5H5A1.5 1.5 0 0 1 3.5 15V7A1.5 1.5 0 0 1 5 5.5z"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
    chev: '<path d="m9.5 6 6 6-6 6"/>', ok: '<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.3 2.4 2.4 4.6-5"/>', warn: '<path d="M12 4 21 19.5H3z"/><path d="M12 10v4.5M12 17v.3"/>' }
  // The dashboard's own colours, shadows and shapes (dashboard/index.html, :root), so the two read as one product.
  // Type has five sizes, one per role: 11.5px labels, 13px supporting text, 14px body and section heads (heads in
  // semibold), 16px titles, 24px the score. The panel sits at the bottom right and grows upwards, so a change inside it
  // never moves its bottom edge, and nothing in it plays an animation again when it is drawn again.
  const CSS = `
    :host { all: initial; position: fixed; right: 0; bottom: 20px; z-index: 2147483647; color-scheme: light;
      --ground: #E9EDF4; --ink: #14213D; --muted: #4F5B75; --accent: #2447F9; --line: rgba(20, 33, 61, .1); --strong: #07674F; --try: #815304; --weak: #B8324E; --track: #9AA6BC;
      --sd: #C9D1DE; --sl: #FFFFFF; --raised-sm: 3px 3px 7px var(--sd), -3px -3px 7px var(--sl); --inset: inset 2px 2px 5px var(--sd), inset -2px -2px 5px var(--sl);
      --display: "Jhunt Inter", "Avenir Next", "Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif;
      font: 14px/1.5 "Jhunt Inter", system-ui, -apple-system, "Segoe UI", sans-serif; font-feature-settings: "cv11", "ss03"; letter-spacing: -0.006em; -webkit-font-smoothing: antialiased; color: var(--ink); }
    * { box-sizing: border-box; } button, a, input { font: inherit; color: inherit; } [hidden] { display: none !important; }
    .btn { background: #F1F4F9; border: 1px solid rgba(255, 255, 255, .9); border-radius: 11px; padding: 8px 14px; min-height: 38px; cursor: pointer; text-decoration: none; color: var(--ink); display: inline-flex; align-items: center; justify-content: center; gap: 7px; white-space: nowrap; box-shadow: var(--raised-sm); font-weight: 500; transition: box-shadow .15s, color .15s, background-color .15s; }
    .btn:hover { color: var(--accent); } .btn:active { box-shadow: var(--inset); } .btn:disabled { opacity: .6; cursor: default; }
    .btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; font-weight: 600; } .btn.primary:hover { background: #1836D4; color: #fff; }
    .btn.quiet { background: none; border-color: transparent; box-shadow: none; color: var(--muted); padding: 6px; min-height: 0; } .btn.wide { width: 100%; min-height: 46px; } .btn.sm { min-height: 32px; padding: 5px 11px; font-size: 13px; }
    .btn:focus-visible, input:focus-visible, textarea:focus-visible, summary:focus-visible, .pick button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .card { width: 364px; max-width: calc(100vw - 24px); max-height: calc(100vh - 40px); margin-right: 16px; display: flex; flex-direction: column; background: var(--ground); border: 1px solid rgba(255, 255, 255, .9); border-radius: 22px; box-shadow: 0 22px 60px rgba(20, 33, 61, .32), 0 2px 8px rgba(20, 33, 61, .12); overflow: hidden; }
    .head { display: flex; align-items: center; gap: 10px; padding: 12px 10px 12px 14px; flex: none; }
    .logo { width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; box-shadow: var(--raised-sm); color: var(--accent); background: #F1F4F9; flex: none; }
    .head b { font: 700 16px/1 var(--display); letter-spacing: -.011em; } .head .grow { flex: 1; }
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
    .filled li { grid-template-columns: 14px 1fr; } .filled li span { color: var(--muted); display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .note { display: grid; grid-template-columns: 18px 1fr; gap: 9px; padding: 11px 13px; border-radius: 14px; font-size: 13px; line-height: 1.45; }
    .note.bad { color: var(--weak); background: rgba(184, 50, 78, .09); } .note.good { color: var(--strong); background: rgba(7, 103, 79, .1); } .note b { display: block; }
    .row { display: flex; gap: 9px; } .row > * { flex: 1 1 0; }
    label { display: grid; gap: 5px; font-size: 13px; font-weight: 600; } input { background: var(--ground); border: 0; border-radius: 11px; padding: 9px 13px; box-shadow: var(--inset); width: 100%; font-weight: 400; }
    .spin { width: 16px; height: 16px; border-radius: 50%; border: 2px solid rgba(154, 166, 188, .5); border-top-color: var(--accent); display: inline-block; flex: none; } .primary .spin { border-color: rgba(255, 255, 255, .4); border-top-color: #fff; }
    .sk { border-radius: 10px; background: rgba(154, 166, 188, .22); }
    .seg { display: flex; gap: 3px; padding: 3px; border-radius: 12px; box-shadow: var(--inset); } .seg button { border: 0; background: none; padding: 5px 11px; border-radius: 9px; cursor: pointer; color: var(--muted); font-weight: 500; font-size: 13px; }
    .seg button[aria-pressed=true] { background: var(--ground); box-shadow: var(--raised-sm); color: var(--ink); font-weight: 600; }
    .link { background: none; border: 0; padding: 0; color: var(--accent); cursor: pointer; text-decoration: underline; font-size: 13px; text-align: left; }
    .sec { display: grid; gap: 8px; } .sec > h4 { margin: 0; font: 600 14px/1.2 var(--display); display: flex; align-items: center; gap: 7px; } .sec > h4 svg { color: var(--accent); }
    .for { display: grid; gap: 4px; padding: 12px 14px; border-radius: 16px; box-shadow: var(--raised-sm); } .for small { font-size: 11.5px; font-weight: 600; color: var(--muted); letter-spacing: .04em; text-transform: uppercase; }
    .for .top { display: flex; gap: 10px; align-items: flex-start; } .for .top > div { flex: 1; min-width: 0; } .for b { display: block; font: 600 15px/1.3 var(--display); }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; } .chipb { border: 1px solid rgba(255, 255, 255, .9); background: #F1F4F9; border-radius: 10px; padding: 5px 10px; cursor: pointer; box-shadow: var(--raised-sm); max-width: 100%; text-align: left; display: grid; }
    .chipb small { font-size: 11.5px; letter-spacing: 0; color: var(--muted); line-height: 1.2; } .chipb span { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .chipb:hover span { color: var(--accent); } .chipb:active { box-shadow: var(--inset); }
    textarea { font: inherit; font-size: 13px; line-height: 1.5; background: var(--ground); border: 0; border-radius: 11px; padding: 9px 12px; box-shadow: var(--inset); width: 100%; resize: vertical; min-height: 84px; color: var(--ink); }
    .q { font-size: 13px; padding: 8px 11px; border-radius: 11px; box-shadow: var(--inset); color: var(--ink); min-height: 36px; } .q small { display: block; color: var(--muted); font-size: 11.5px; letter-spacing: 0; }
    .find { position: relative; } .find svg { position: absolute; left: 11px; top: 50%; transform: translateY(-50%); color: var(--muted); pointer-events: none; } .find input { padding-left: 34px; }
    .pick { display: grid; gap: 6px; max-height: 300px; overflow-y: auto; padding: 3px; overscroll-behavior: contain; } .pick button { text-align: left; border: 1px solid rgba(255, 255, 255, .9); background: #F1F4F9; border-radius: 11px; padding: 8px 11px; cursor: pointer; box-shadow: var(--raised-sm); display: grid; }
    .pick button:hover b { color: var(--accent); } .pick button[aria-current=true] { border-color: var(--accent); } .pick b { font: 600 14px/1.3 var(--display); } .pick span { font-size: 13px; color: var(--muted); }
    .qs { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; max-height: 320px; overflow-y: auto; padding: 3px; overscroll-behavior: contain; } .qrow { display: flex; gap: 10px; align-items: center; padding: 8px 10px; border-radius: 11px; box-shadow: var(--inset); }
    .qrow > div { flex: 1; min-width: 0; } .qrow .btn { flex: none; } .qrow b { display: block; font-size: 13px; font-weight: 600; line-height: 1.35; } .qrow span { display: block; font-size: 12.5px; line-height: 1.35; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .guess { color: var(--try); }
    .left { display: grid; gap: 4px; } .left button { text-align: left; background: none; border: 0; border-radius: 9px; padding: 6px 9px; cursor: pointer; font-size: 13px; color: var(--ink); box-shadow: var(--inset); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .left button:hover { color: var(--accent); }
    .tab { margin: 0; border-radius: 16px 0 0 16px; border: 1px solid rgba(255, 255, 255, .9); border-right: 0; padding: 12px 10px 10px; display: grid; justify-items: center; gap: 5px; cursor: pointer; background: var(--ground); color: var(--accent); box-shadow: -8px 10px 30px rgba(20, 33, 61, .3); }
    .tab b { font: 700 16px/1 var(--display); letter-spacing: -.011em; font-variant-numeric: tabular-nums; } .tab small { font: 600 11.5px/1 var(--display); letter-spacing: .06em; text-transform: uppercase; color: var(--muted); }
    @media (prefers-reduced-motion: no-preference) {
      .spin { animation: sp .8s linear infinite; } .card.fresh, .tab.fresh { animation: in .2s cubic-bezier(.2, .8, .2, 1); }
      @keyframes sp { to { transform: rotate(360deg); } } @keyframes in { from { opacity: 0; transform: translateX(18px); } } }
    @media (prefers-reduced-motion: reduce) { .btn, summary svg { transition: none; } }`

  const host = document.createElement('div'), root = host.attachShadow({ mode: 'closed' }), frame = document.createElement('div')
  // A sheet made this way is not stopped by the page's own content rules. Firefox does not let an extension's script
  // hand one over, so there it is a plain style element inside the panel.
  try { const sheet = new CSSStyleSheet(); sheet.replaceSync(CSS); root.adoptedStyleSheets = [sheet] } catch { const s = document.createElement('style'); s.textContent = CSS; root.append(s) }
  root.append(frame)
  // The dashboard's font, carried in the extension, given to the page under a name no site uses. The panel waits for
  // it (600ms at most) so its text does not jump; where a site refuses it, the computer's own font is used.
  let typed = false
  const place = () => { if (typed && frame.firstChild && !host.isConnected && document.documentElement) document.documentElement.append(host) }
  const show = () => { typed = true; place() }
  setTimeout(show, 600)
  try { const inter = new FontFace('Jhunt Inter', `url(${rt.getURL('fonts/InterVariable.woff2')})`, { weight: '100 900' }); inter.load().then(() => { document.fonts.add(inter); show() }, show) } catch { show() }

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const STALE = { ok: false, error: 'The Jhunt extension was updated. Reload this page.' }
  const ask = (msg) => new Promise((done) => { if (!alive()) return done(STALE); try { rt.sendMessage(msg, (r) => done(rt.lastError || !r ? STALE : r)) } catch { done(STALE) } })
  const mem = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v) } catch { return null } }
  const cls = (f) => f >= 7 ? 'strong' : f >= 5 ? 'try' : 'weak', word = (f) => f >= 7 ? 'Strong fit' : f >= 5 ? 'Worth a try' : 'Weak fit'
  // What Jhunt said about a job, kept for this visit: going back to it shows it at once.
  const kept = (url, ins) => { if (ins === undefined) { try { const c = JSON.parse(mem(`jhunt:${url}`) || 'null'); return c && Date.now() - c.at < 10 * 60e3 ? c.ins : null } catch { return null } } mem(`jhunt:${url}`, JSON.stringify({ at: Date.now(), ins })) }
  const openNow = () => forced || mem('jhuntFolded') !== '1'

  // st: on, open, view ('job' the posting, 'apply' the form, 'done' sent), stale,
  //   on a posting: job (what the page says), ins (what Jhunt makes of it), listed (the job in your list), form (type the title), busy, tailoring,
  //   on a form: isForm, target (the job the form is for), how (how Jhunt knows), picking, jobs (all yours, to pick from), kit, filling, result, answer
  //   both: error, note, did
  let st = { on: false, view: 'job' }, seenUrl = '', forced = false, drawn = '', shape = ''
  let last = { title: '', desc: '' }, turn = 0 // the job last read from this page; and a count that lets a newer job overtake an answer still on its way
  let page = '', pending = '', userView = false, lastField = null, doneLooks = 0, kitTurn = 0, refs = [], q = '', looking = false, seenText = ''
  const looksLikeJob = (j) => !!j.title && j.description.length > 200
  // An address that is one job's: the panel's frame is drawn for it before the page has finished filling in.
  const jobAddress = () => /\/jobs?\/view\/|currentJobId=|\/viewjob|[?&]v?jk=|\/jobs?\/\d|\/job\/|\/positions?\/|\/remote-jobs\/.+|\/companies\/[^/]+\/jobs\/.+|\/postings\/|\/o\/|\/j\/|gh_jid=/i.test(location.pathname + location.search)
    || (/(^|\.)(lever\.co|ashbyhq\.com|greenhouse\.io)$/.test(location.hostname) && location.pathname.split('/').filter(Boolean).length >= 2)

  function ring(fit, c) {
    const r = 27, len = 2 * Math.PI * r
    return `<svg class="ring ${c}" width="68" height="68" viewBox="0 0 68 68" role="img" aria-label="Fit ${fit} out of 10"><circle cx="34" cy="34" r="${r}" fill="none" stroke="var(--track)" stroke-width="6" opacity=".5"/>
      <circle cx="34" cy="34" r="${r}" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-dasharray="${len * fit / 10} ${len}" transform="rotate(-90 34 34)"/><text x="34" y="42" text-anchor="middle" fill="currentColor">${fit}</text></svg>`
  }
  const skeleton = () => `<div class="score"><div class="sk" style="width:68px;height:68px;border-radius:50%"></div><div><div class="sk" style="height:16px;width:60%"></div><div class="sk" style="height:12px;width:92%;margin-top:9px"></div><div class="sk" style="height:12px;width:70%;margin-top:6px"></div></div></div>
    <div class="sk" style="height:74px;border-radius:14px"></div><div class="sk" style="height:44px;border-radius:11px"></div>`
  const errorNote = (e, retry) => `<div class="note bad" role="alert">${svg(P.warn)}<div><b>Jhunt did not answer</b>${esc(e)}</div></div><button class="btn wide" data-do="${retry}">Try again</button>`
  const goodNote = (n) => n ? `<div class="note good" role="status">${svg(P.ok)}<div>${esc(n)}</div></div>` : ''

  // ---- The panel on an application form.
  // How Jhunt knows which job the form is for. A guess says so, in the colour for "check this".
  const HOW = { picked: ['You picked it.', 0], address: ['You filled this form for it before.', 0], page: 'It is the job on this page.', earlier: ['You picked it on this site a moment ago.', 0],
    followed: ['A guess: you came here from its posting.', 1], title: ['A guess: its title and company match.', 1] }
  const how = (h) => { const x = Array.isArray(HOW[h]) ? HOW[h] : [HOW[h] || '', 0]; return `<span class="m${x[1] ? ' guess' : ''}">${esc(x[0])}</span>` }
  function picker() {
    if (st.error && !st.jobs) return errorNote(st.error, 'repick')
    if (!st.jobs) return `<div class="sec"><h4>Which job is this form for?</h4><div class="sk" style="height:40px;border-radius:11px"></div><div class="sk" style="height:110px;border-radius:11px"></div></div>`
    const cur = st.target?.id
    return `<div class="sec"><h4>Which job is this form for?</h4>
      <div class="find">${svg(P.search, 16)}<input type="search" data-f="q" placeholder="Search ${st.jobs.length} jobs by title or company" aria-label="Search your jobs" autocomplete="off"></div>
      <div class="pick" role="list">${st.jobs.map((j) => `<button data-do="pick" data-id="${esc(j.id)}" data-hay="${esc(`${j.title} ${j.company}`.toLowerCase())}" ${j.id === cur ? 'aria-current="true"' : ''}><b>${esc(j.title)}</b><span>${esc(j.company)} · ${LABEL[j.status] || esc(j.status)}${j.resume ? ' · resume ready' : ''}</span></button>`).join('')}</div>
      <div class="m" data-none hidden>No job matches. Clear the search, or save this job first.</div>
      <div class="row" style="align-items:center">${st.target ? `<button class="btn sm" data-do="unpick">Keep ${esc(st.target.company)}</button>` : ''}<button class="link" data-do="newjob">It is a job I have not saved</button></div></div>`
  }
  function applyBody() {
    const T = st.target, K = st.kit
    if (st.picking || !T) return picker()
    const head = `<div class="for"><small>Filling for</small><div class="top"><div><b>${esc(T.title)}</b><span class="m">${esc(T.company)}</span></div><button class="btn sm" data-do="change">Change</button></div>${how(st.how)}</div>`
    if (st.error && !K) return head + errorNote(st.error, 'rekit')
    if (!K) return head + '<div class="sk" style="height:46px;border-radius:11px"></div><div class="sk" style="height:60px;border-radius:14px"></div>'
    const R = st.result, done = T.status === 'applied' || st.did === 'applied'
    return `${head}
      ${st.filling ? `<button class="btn primary wide" disabled><span class="spin"></span>${esc(st.filling)}</button>`
        : `<button class="btn primary wide" data-do="fillall">${svg(P.wand)}${R ? 'Fill again' : 'Fill this form'}</button>${R ? '' : '<div class="m">Fills your details, attaches the resume, and answers the form\'s questions from your saved answers and your AI. Boxes you have filled are left alone. Nothing is sent: you read it and press Submit yourself.</div>'}`}
      ${R ? `<div class="note ${R.filled.length ? 'good' : 'bad'}" role="status">${svg(R.filled.length ? P.ok : P.warn)}<div><b>Filled ${R.filled.length} of ${R.filled.length + R.left.length} boxes${R.attached ? ', resume attached' : ''}</b>${R.filled.length ? 'Read each one before you send the form.' : 'Nothing on this step could be filled.'}${R.aiError ? ` The AI could not answer: ${esc(R.aiError)}` : ''}</div></div>
        ${R.left.length ? `<div class="sec"><h4>${svg(P.warn, 16)}Left for you (${R.left.length})</h4><div class="left">${R.left.map((x, i) => `<button data-do="goto" data-i="${i}" title="Show it on the form">${esc(x)}</button>`).join('')}</div></div>` : ''}
        ${R.filled.length ? `<details><summary>What Jhunt filled<span class="n">${R.filled.length}</span>${svg(P.chev, 16)}</summary><div class="lists"><ul class="filled">${R.filled.map((x) => `<li><div>${esc(x.label)}<span>${esc(x.value)}</span></div></li>`).join('')}</ul></div></details>` : ''}` : ''}
      ${st.error ? `<div class="note bad" role="alert">${svg(P.warn)}<div>${esc(st.error)}</div></div>` : ''}
      ${goodNote(st.note)}
      ${qsBody()}
      <div class="sec"><h4>${svg(P.file, 16)}Resume</h4>${K.pdf ? `<div class="m">${esc(K.pdfName)}</div><div class="row"><button class="btn sm" data-do="attach" ${fileInput() ? '' : 'disabled title="This page has no upload box"'}>${st.did === 'attach' ? 'Attached' : 'Attach to form'}</button><button class="btn sm" data-do="download">Download</button></div>`
        : `<div class="m">No tailored resume for this job yet.</div>${st.tailoring ? '<button class="btn sm" disabled>Tailoring…</button>' : `<button class="btn sm" data-do="tailor">${svg(P.wand, 16)}Tailor resume</button>`}`}</div>
      <details data-keep="jhuntOne" ${mem('jhuntOne') === '1' ? 'open' : ''}><summary>One box at a time${svg(P.chev, 16)}</summary><div class="lists">
        <div class="q" role="status"><small data-target-hint></small><span data-target></span></div>
        ${K.details.length ? `<div class="chips">${K.details.map((d, i) => `<button class="chipb" data-do="detail" data-i="${i}" title="${esc(d.full)}"><small>${esc(d.label)}</small><span>${esc(d.value)}</span></button>`).join('')}</div>` : ''}
        ${K.cover ? `<textarea data-f="cover" rows="6" aria-label="Cover letter">${esc(st.cover ?? K.cover)}</textarea><button class="btn sm" data-do="usecover">Cover letter into the box</button>` : ''}
        ${st.answer !== undefined ? `<textarea data-f="answer" rows="4" aria-label="Answer">${esc(st.answer)}</textarea><div class="m">${esc(st.answerFrom || '')}</div><div class="row"><button class="btn sm primary" data-do="useanswer">Answer into the box</button><button class="btn sm" data-do="answer">Write another</button></div>`
          : `<button class="btn sm" data-do="answer" ${st.busy ? 'disabled' : ''}>${st.busy ? `<span class="spin"></span>${esc(st.busy)}` : `${svg(P.chat, 16)}Answer the question I clicked`}</button>`}
      </div></details>
      ${done ? '<div class="m">Marked applied in Jhunt.</div>' : `<button class="btn wide" data-do="applied">${svg(P.ok)}I sent it: mark applied</button>`}`
  }
  function qsBody() {
    const Q = st.qs || [], empty = Q.filter((x) => !x.value).length
    if (!Q.length) return ''
    return `<div class="sec"><h4>${svg(P.chat, 16)}Questions on this form<span class="m" style="font-weight:500">${Q.length}</span></h4>
      <button class="btn sm" data-do="askempty" ${empty && !st.filling && st.asking == null ? '' : 'disabled'}>${svg(P.wand, 16)}${empty ? `Answer the ${empty} empty with AI` : 'All answered'}</button>
      <div class="qs">${Q.map((x, i) => `<div class="qrow"><div><b>${esc(x.label)}</b><span class="${x.value ? 'm' : 'm guess'}">${x.value ? esc(x.value.slice(0, 110)) : 'Empty'}</span></div>
        <button class="btn sm" data-do="askone" data-i="${i}" ${st.asking != null || st.filling ? 'disabled' : ''} title="${x.value && !x.pick ? 'Have your AI write a different answer' : 'Have your AI answer it'}">${st.asking === i ? '<span class="spin"></span>' : x.value && !x.pick ? 'Rewrite' : 'Answer'}</button></div>`).join('')}</div></div>`
  }
  function doneBody() {
    const L = st.target || st.listed
    return `<div class="note good">${svg(P.ok)}<div><b>It looks like your application went through</b>${L ? `${esc(L.title)}, ${esc(L.company)}` : 'Jhunt could not tell which job this was for.'}</div></div>
      ${L ? (L.status === 'applied' || st.did === 'applied' ? '<div class="m">Marked applied in Jhunt.</div>' : `<button class="btn primary wide" data-do="applied">${svg(P.ok)}Mark applied in Jhunt</button>`) : ''}`
  }
  // A newer extension is on this computer: one press reloads it, and this page with it.
  const updateBar = () => st.stale === 'manual' ? `<div class="note bad">${svg(P.warn)}<div><b>Add the Jhunt extension again</b>This browser's copy was added from another folder or a download, so reloading cannot update it. Remove it on your extensions page and add the extension folder of the Jhunt you are running. The Extension card in Jhunt shows how.</div></div>`
    : st.stale ? `<div class="note good">${svg(P.ok)}<div><b>Reload the Jhunt extension</b>A newer version is in your Jhunt folder. Reloading also reloads this page, so finish what you are typing first.<br><button class="link" data-do="update">Reload extension</button></div></div>` : ''

  // ---- The panel on a job's posting.
  function jobBody() {
    const { job, ins, listed: L } = st
    const head = job?.title ? `<div class="job"><b>${esc(job.title)}</b><span class="m">${esc(job.company || 'Company not found on the page')}</span></div>` : `<div class="job"><div class="sk" style="height:17px;width:78%"></div><div class="sk" style="height:12px;width:44%;margin-top:7px"></div></div>`
    const toForm = st.isForm ? `<button class="btn primary wide" data-do="view" data-v="apply">${svg(P.wand)}Fill the application on this page</button>` : ''
    if (st.error) return head + errorNote(st.error, 'retry')
    if (st.form) return `<div class="m">Jhunt could not read the job's title or company from this page. Type them, and the job is saved with the text it did find.</div>
      <label>Job title<input data-f="title" value="${esc(job.title)}" maxlength="200"></label><label>Company<input data-f="company" value="${esc(job.company)}" maxlength="120"></label>
      ${st.note ? `<div class="m weak" role="alert">${esc(st.note)}</div>` : ''}<button class="btn primary wide" data-do="formsave">${svg(P.mark)}Save to Jhunt</button>`
    if (!ins) return `${head}${skeleton()}<div class="m" role="status" style="display:flex;gap:8px;align-items:center"><span class="spin"></span>${esc(st.busy || 'Reading this job…')}</div>`
    const fit = L && typeof L.fit === 'number' && L.scoredBy !== 'keywords' ? L.fit : ins.fit, fc = typeof fit === 'number' ? cls(fit) : ''
    const why = L?.notFit || ins.notFit, has = ins.matches || [], gaps = ins.gaps || [], a = ins.ats
    return `${head}${toForm}
      ${typeof fit === 'number' ? `<div class="score">${ring(fit, fc)}<div><b class="${fc}">${word(fit)}</b><span class="m">${esc(ins.verdict || 'Scored in Jhunt.')}</span></div></div>`
        : `<div class="note bad">${svg(P.warn)}<div><b>Not enough to score</b>Jhunt found ${(job?.description || '').length ? `only ${job.description.length} characters` : 'none'} of the posting's text on this page. Select the job's text with your mouse and press <b style="display:inline">Read my selection</b>, or open the job on its own page.</div></div><button class="btn wide" data-do="selection">Read my selection</button>`}
      ${why ? `<div class="note bad">${svg(P.warn)}<div><b>Check before you apply</b>${esc(why)}</div></div>` : ''}
      ${a ? `<div class="well ${cls(a.pct / 10)}"><h4>ATS keywords<span>${a.pct}%</span></h4><div class="bar"><i style="width:${a.pct}%"></i></div>
        <div class="m">Your resume has ${a.have} of the ${a.of} keywords this posting asks for.${a.missing.length ? ' Missing:' : ''}</div>${a.missing.length ? `<div class="kw">${a.missing.map((k) => `<span>${esc(k)}</span>`).join('')}</div>` : ''}</div>` : ''}
      ${has.length || gaps.length ? `<details data-keep="jhuntWhy" ${mem('jhuntWhy') === '0' ? '' : 'open'}><summary>Why this score<span class="n">${has.length} for, ${gaps.length} against</span>${svg(P.chev, 16)}</summary><div class="lists">
        ${has.length ? `<div><h5>You have</h5><ul>${has.slice(0, 3).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}${gaps.length ? `<div><h5>Gaps</h5><ul class="gaps">${gaps.slice(0, 3).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}</div></details>` : ''}
      ${goodNote(st.note)}
      ${L ? `<div class="row">${L.resume ? `<a class="btn ${toForm ? '' : 'primary'}" target="_blank" rel="noopener" href="${DASH}/#apply/${esc(L.id)}">${svg(P.send, 16)}Review and apply</a>`
            : st.tailoring ? `<button class="btn primary" disabled>${svg(P.wand, 16)}Tailoring…</button>` : `<button class="btn ${toForm ? '' : 'primary'}" data-do="tailor">${svg(P.wand, 16)}Tailor resume</button>`}
          <a class="btn" target="_blank" rel="noopener" href="${DASH}/#apply/${esc(L.id)}">${svg(P.open, 16)}Open</a></div>`
        : `<button class="btn ${toForm ? '' : 'primary'} wide" data-do="save" ${st.busy ? 'disabled' : ''}>${st.busy ? `<span class="spin"></span>${esc(st.busy)}` : `${svg(P.mark)}Save to Jhunt`}</button>`}`
  }

  function card(fresh) {
    const L = st.listed, both = st.isForm && st.ins && !st.ins.thin && st.view !== 'done'
    const chip = st.view === 'done' ? '<span class="chip in">Sent</span>' : st.view === 'apply' ? '<span class="chip new">Application</span>'
      : L ? `<span class="chip in">${svg(P.ok, 14)}${LABEL[L.status] || esc(L.status)}</span>` : st.ins && !st.form && !st.error ? '<span class="chip new">Not saved yet</span>' : ''
    return `<div class="card${fresh}" role="complementary" aria-label="Jhunt"><div class="head"><span class="logo">${svg(P.mark, 18)}</span><b>Jhunt</b><span class="grow"></span>
        ${both ? `<div class="seg" role="group" aria-label="What to show"><button data-do="view" data-v="job" aria-pressed="${st.view === 'job'}">Job</button><button data-do="view" data-v="apply" aria-pressed="${st.view === 'apply'}">Apply</button></div>` : chip}
        <button class="btn quiet" data-do="fold" aria-label="Fold Jhunt away" title="Fold away (Esc)">${svg(P.chev)}</button></div>
      <div class="body">${updateBar()}${st.view === 'done' ? doneBody() : st.view === 'apply' ? applyBody() : jobBody()}</div></div>`
  }
  function tab(fresh) {
    const fit = st.listed?.fit ?? st.ins?.fit
    return `<button class="tab${fresh}" data-do="unfold" aria-label="Open Jhunt${typeof fit === 'number' ? `: fit ${fit} out of 10` : ''}">${svg(P.mark, 22)}${st.view === 'apply' ? '<small>Fill</small>' : typeof fit === 'number' ? `<b class="${cls(fit)}">${fit}</b>` : st.ins ? '' : '<span class="spin"></span>'}<small>Jhunt</small></button>`
  }
  // Drawn again only when what it shows has changed. Where you had scrolled to and the box you were typing in are kept.
  function draw() {
    const now = !st.on ? '' : st.open ? 'card' : 'tab', make = (f) => !st.on ? '' : st.open ? card(f) : tab(f)
    const plain = make('')
    if (plain === drawn) return
    const scroll = now === shape ? root.querySelector('.body, .pick, .qs') && [...root.querySelectorAll('.body, .pick, .qs')].map((e) => e.scrollTop) : null
    const act = root.activeElement, f = act?.dataset?.f, at = f && act.selectionStart != null ? [act.selectionStart, act.selectionEnd] : null
    const html = now !== shape ? make(' fresh') : plain // it slides in when it appears, not on every change inside it
    drawn = plain; shape = now
    // Parsed into nodes rather than set as innerHTML: every value in it went through esc() already, and this is the
    // way Mozilla's add-on checks accept. A parsed page runs no script.
    frame.replaceChildren(...new DOMParser().parseFromString(html, 'text/html').body.childNodes)
    if (scroll) root.querySelectorAll('.body, .pick, .qs').forEach((e, i) => { e.scrollTop = scroll[i] || 0 })
    const back = f && root.querySelector(`[data-f="${f}"]`)
    if (back) { back.focus({ preventScroll: true }); if (at) try { back.setSelectionRange(...at) } catch {} }
    after()
    place()
  }
  // The parts that change without anything else changing: the box you clicked on the form, and the search of your jobs.
  function after() {
    const t = root.querySelector('[data-target]'), hint = root.querySelector('[data-target-hint]'), name = fieldName(lastField)
    if (t) { hint.textContent = name ? 'A press below fills the box you clicked:' : 'Click a box on the form first. Until then, a press copies.'; t.textContent = name }
    const s = root.querySelector('[data-f=q]')
    if (s) { if (s.value !== q) s.value = q; const words = q.toLowerCase().split(/\s+/).filter(Boolean); let n = 0
      for (const b of root.querySelectorAll('.pick button')) { const hit = words.every((w) => b.dataset.hay.includes(w)); b.hidden = !hit; n += hit }
      root.querySelector('[data-none]').hidden = n > 0 }
  }
  const set = (patch) => { st = { ...st, ...patch }; draw() }
  const grab = () => { try { return jhuntGrab() } catch { return null } }

  // ---- Reading a posting
  async function read(job) {
    const mine = ++turn, had = kept(job.url)
    last = { title: job.title, desc: job.description }
    set({ on: true, open: openNow(), job, ins: had, listed: had?.listed || null, error: st.view === 'job' ? '' : st.error, note: '', form: false, tailoring: false, busy: '' })
    const r = await ask({ type: 'insight', job })
    if (mine !== turn) return // another job was opened while Jhunt was answering: this answer is for a job no longer on screen
    if (!r.ok) return had ? null : set({ error: r.error })
    kept(job.url, { ...r, job: { title: job.title, company: job.company, url: job.url } })
    set({ ins: r, listed: r.listed || null })
    ask({ type: 'seen', job: r.listed || null }) // the page this one sends you to will know which job it is for, or that it is for none of yours
    // the form on this page is for this posting's job, better than a guess made before the posting was read
    if (st.isForm && r.listed && (!st.target || (['followed', 'title', 'earlier'].includes(st.how) && st.target.id !== r.listed.id))) useJob(r.listed, 'page')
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
    if (st.isForm && !st.target) useJob(listed, 'page')
    refresh()
  }
  async function tailor(id) {
    set({ tailoring: true, note: 'Starting…' })
    const r = await ask({ type: 'tailor', id })
    set(r.ok ? { note: 'Your resume is being tailored in Jhunt. It moves to Ready to apply when it is done.' } : { tailoring: false, note: '', error: r.error })
  }

  // ---- What kind of page this is. A form is known by its boxes: an upload beside a name or an email, or three such boxes.
  const boxes = (scope = document) => [...scope.querySelectorAll('input, textarea, select')].filter((e) => !host.contains(e) && e.type !== 'hidden'
    && (e.type === 'file' || e.offsetParent || (/radio|checkbox/.test(e.type) && e.closest('label, [role=radio], [role=radiogroup]')?.offsetParent)))
  const words = (e) => `${e.name || ''} ${e.id || ''} ${e.autocomplete || ''} ${e.getAttribute('aria-label') || ''} ${e.placeholder || ''}`
  const fileInput = () => { const all = boxes().filter((e) => e.type === 'file'); return all.find((e) => /resume|cv|curriculum/i.test(`${words(e)} ${fieldName(e)}`)) || all.find((e) => !/cover|photo|avatar|image|picture/i.test(`${words(e)} ${fieldName(e)} ${e.accept || ''}`)) || null }
  // The form on the page: the form or dialog holding the most of its boxes, so a search box elsewhere on the page is never filled.
  function scope() {
    let best = document, n = 1
    for (const f of document.querySelectorAll('form, [role=dialog], [aria-modal=true]')) { if (host.contains(f)) continue; const k = boxes(f).length; if (k > n) { best = f; n = k } }
    return best
  }
  function pageKind() {
    // by the words in its code and the label you see: many forms name their boxes with made-up codes ("input-23")
    const all = boxes(), named = all.slice(0, 40).filter((e) => e.type !== 'hidden' && /name|e-?mail|phone|resume|\bcv\b|cover|linkedin/i.test(`${words(e)} ${e.type === 'file' || /text|email|tel|url|^$/.test(e.type) ? fieldName(e).slice(0, 60) : ''}`)).length
    if ((all.some((e) => e.type === 'file') && named >= 1) || named >= 3 || (named >= 2 && all.some((e) => e.tagName === 'TEXTAREA'))) return 'form'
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
    return (by || lab || e.getAttribute('aria-label') || near || e.placeholder || e.name || '').replace(/\s+/g, ' ').replace(/\s*\*\s*$/, '').trim().slice(0, 300)
  }
  const isBox = (e) => !!e && !host.contains(e) && (e.isContentEditable || e.matches?.('textarea, input:not([type=hidden]):not([type=file]):not([type=checkbox]):not([type=radio]):not([type=submit]):not([type=button]):not([type=search]):not([type=password])'))
  // Puts text in a box the way typing would, so a form built with React or the like sees it too.
  function fill(e, text) {
    e.focus()
    if (e.isContentEditable) return document.execCommand('insertText', false, text)
    const proto = e instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : e instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(e, text)
    for (const type of ['input', 'change']) e.dispatchEvent(new Event(type, { bubbles: true }))
    e.dispatchEvent(new Event('blur', { bubbles: false }))
  }
  // Fill the box you clicked, or copy when you have clicked none (or it is gone).
  async function putOne(text, what) {
    if (lastField?.isConnected && isBox(lastField)) { fill(lastField, text); return set({ note: `${what} put in "${fieldName(lastField).slice(0, 60) || 'the box you clicked'}".` }) }
    try { await navigator.clipboard.writeText(text); set({ note: `${what} copied.` }) } catch { set({ note: 'Could not copy. Select the text and copy it by hand.' }) }
  }
  const pdfFile = async () => { const r = await ask({ type: 'file', path: st.kit.pdf }); if (!r.ok) { set({ error: r.error }); return null } return new File([Uint8Array.from(atob(r.b64), (ch) => ch.charCodeAt(0))], st.kit.pdfName, { type: 'application/pdf' }) }
  async function attach(input = fileInput()) {
    const f = input && await pdfFile(); if (!f) return false
    const dt = new DataTransfer(); dt.items.add(f); input.files = dt.files
    for (const type of ['input', 'change']) input.dispatchEvent(new Event(type, { bubbles: true }))
    return true
  }
  async function download() {
    const f = await pdfFile(); if (!f) return
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(f), download: f.name }); document.documentElement.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }

  // ---- Filling the whole form in one press
  // The words that say what a box is about; small words that every question has are left out.
  const sig = (s) => new Set((String(s).toLowerCase().match(/[a-z0-9]{3,}/g) || []).filter((w) => !/^(what|your|you|the|and|are|with|this|that|have|please|about|tell|would|does|from|will|their|them|describe|for|any|our|why|how|can|did|its)$/.test(w)))
  const overlap = (a, b) => { const x = sig(a), y = sig(b); return [...x].filter((w) => y.has(w)).length / Math.max(1, Math.min(x.size, y.size)) }
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  // The option an answer means: the same words, then one that starts the other ("Yes" for "Yes, I am"), then the most words in common.
  function option(opts, ans) {
    const a = norm(ans); if (!a) return null
    return opts.find((o) => norm(o.text) === a) || opts.find((o) => { const t = norm(o.text); return t.length > 1 && (a.startsWith(t + ' ') || t.startsWith(a + ' ')) })
      || opts.map((o) => [o, overlap(o.text, ans)]).filter(([, n]) => n >= 0.5).sort((x, y) => y[1] - x[1])[0]?.[0] || null
  }
  const PLACEHOLDER = /^(select|choose|please|pick|--|—|-$|none selected)/i
  // Every box on the form that is still empty (with all, the filled ones too), as { kind, el, label, options }. A row
  // of radio buttons is one box.
  function scan(all) {
    const out = [], done = new Set(), where = scope(), resume = fileInput()
    for (const e of boxes(where)) {
      if (done.has(e) || e.disabled) continue
      const t = (e.type || '').toLowerCase()
      if (t === 'file') { out.push({ kind: 'file', el: e, label: fieldName(e) || 'A file upload', resume: e === resume }); continue }
      if (t === 'radio') {
        const g = boxes(where).filter((r) => r.type === 'radio' && (e.name ? r.name === e.name : r === e)); g.forEach((r) => done.add(r))
        if (!all && g.some((r) => r.checked)) continue
        let common = e.parentElement; while (common && !g.every((r) => common.contains(r))) common = common.parentElement
        const label = (common?.closest('fieldset')?.querySelector('legend')?.innerText || fieldName(common) || '').replace(/\s+/g, ' ').trim()
        out.push({ kind: 'radio', el: e, label, options: g.map((r) => ({ el: r, text: fieldName(r) || r.value })) }); continue
      }
      if (t === 'checkbox') continue // a box to tick (terms, consent) is yours to tick
      if (e.tagName === 'SELECT') {
        const opts = [...e.options].filter((o) => o.value && !o.disabled && !PLACEHOLDER.test(o.text.trim()))
        if (!all && valueOf({ kind: 'select', el: e })) continue
        out.push({ kind: 'select', el: e, label: fieldName(e), options: opts.map((o) => ({ el: o, text: o.text.trim() })) }); continue
      }
      if (!isBox(e) || e.readOnly || (!all && valueOf({ kind: 'text', el: e })) || /date|time|month|week|color|range/.test(t)) continue
      out.push({ kind: 'text', el: e, label: fieldName(e) })
    }
    return out.filter((f) => f.label)
  }
  // Your details for the boxes that ask for one. Each is [what, the form's words, the words of your detail's name].
  const ABOUT = [['first', /first.?name|given.?name|forename|\bfname\b/i], ['last', /last.?name|surname|family.?name|\blname\b/i], ['skip', /middle.?name|preferred.?name|nick.?name/i],
    ['email', /e-?mail/i, /mail/i], ['phone', /phone|mobile|\btel\b|cell/i, /phone|mobile|tel|cell/i], ['linkedin', /linked.?in/i, /linked.?in/i], ['github', /git.?hub/i, /git.?hub/i],
    ['website', /website|portfolio|personal (site|url|page)|\bblog\b/i, /website|portfolio|site|blog/i], ['location', /^(current )?(location|city)\b|where are you (located|based)|^city|^address/i, /location|city|address|based/i],
    ['name', /^(your |full |legal |candidate.?s? )?name$|^full.?name/i, /^(full |legal |your )?name$/i]]
  const AUTO = { 'given-name': 'first', 'family-name': 'last', name: 'name', email: 'email', tel: 'phone', url: 'website', 'address-level2': 'location' }
  const detailOf = (f) => f.kind !== 'text' || f.label.length > 140 ? '' : AUTO[f.el.autocomplete] || ABOUT.find(([, re]) => re.test(f.label))?.[0] || (f.el.type === 'email' ? 'email' : f.el.type === 'tel' ? 'phone' : '')
  // What is in a box now, as text: '' when it is empty or a drop-down still shows its "Select…".
  function valueOf(f) {
    if (f.kind === 'radio') return f.options.find((o) => o.el.checked)?.text || ''
    if (f.kind === 'select') { const o = f.el.selectedOptions[0]; return o && o.value && !PLACEHOLDER.test(o.text.trim()) ? o.text.trim() : '' }
    return (f.el.value ?? f.el.textContent ?? '').trim()
  }
  const COVER = /cover.?letter|covering letter|motivation(al)? letter/i
  function fromDetails(f, K) {
    if (f.kind !== 'text' || f.label.length > 140) return ''
    const what = detailOf(f)
    const get = (k) => { const re = ABOUT.find(([w]) => w === k)[2]; return K.details.find((d) => re.test(d.label)) }
    const name = (get('name') || K.details.find((d) => /name/i.test(d.label) && !/user|company|employer/i.test(d.label)))?.value.trim().split(/\s+/) || []
    if (what === 'skip') return ''
    if (what === 'first') return name[0] || ''
    if (what === 'last') return name.slice(1).join(' ')
    if (what === 'name') return name.join(' ')
    const d = what && get(what), url = f.el.type === 'url' || /link|url|website|profile/i.test(f.label)
    if (d) return url || /linkedin|github|website/.test(what) ? d.full : d.value
    // any other detail you keep (notice period, languages) when the box names it
    const other = K.details.find((x) => x.label.trim().length > 3 && new RegExp(`\\b${x.label.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(f.label))
    return other ? (url ? other.full : other.value) : ''
  }
  // Puts one answer in one box. Returns false when the box has no option that answer means.
  function put(f, v) {
    if (f.kind === 'text') { fill(f.el, v); return true }
    const o = option(f.options, v); if (!o) return false
    if (f.kind === 'select') fill(f.el, o.el.value); else o.el.click()
    return true
  }
  async function fillAll() {
    const K = st.kit, T = st.target
    if (!K || !T || st.filling) return
    remember(T) // filling for this job says it is the right one: the form is known next time
    set({ filling: 'Reading the form…', result: null, error: '', note: '' })
    const fields = scan(), filled = [], left = [], asks = []
    const mark = (f, v) => (v && put(f, v) ? filled.push({ label: f.label, value: String(v).replace(/\s+/g, ' ').slice(0, 120) }) : left.push(f))
    let attached = false
    for (const f of fields) {
      if (f.kind === 'file') { if (f.resume && K.pdf && !attached && (attached = await attach(f.el))) continue; left.push(f); continue }
      if (COVER.test(f.label) && f.el.tagName === 'TEXTAREA' && K.cover) { mark(f, st.cover ?? K.cover); continue }
      const d = fromDetails(f, K)
      if (d) { mark(f, d); continue }
      const saved = K.answers.map((a) => [a, overlap(f.label, a.question)]).sort((x, y) => y[1] - x[1])[0]
      if (saved && saved[1] >= 0.6 && put(f, saved[0].answer)) { filled.push({ label: f.label, value: saved[0].answer.slice(0, 120) }); continue }
      asks.push(f)
    }
    const aiError = await withAi(asks, mark)
    refs = left.map((f) => f.el)
    set({ filling: '', result: { filled, left: left.map((f) => f.label), attached, aiError }, did: attached ? 'attach' : st.did })
    questions()
  }
  // The form's questions answered by your AI in one call, each put in its box by mark(box, answer). Returns what went wrong, or ''.
  async function withAi(asks, mark) {
    if (!asks.length) return ''
    set({ filling: `Writing ${asks.length} answer${asks.length === 1 ? '' : 's'} with your AI…` })
    const r = await ask({ type: 'formAnswers', id: st.target.id, questions: asks.map((f) => ({ q: f.label, ...(f.options && { options: f.options.map((o) => o.text) }) })) })
    asks.forEach((f, i) => (f.el.isConnected ? mark(f, r.ok ? r.answers[i] : '') : null))
    return r.ok ? '' : r.error
  }

  // ---- The form's questions, one by one: every question it asks (not your details, the cover letter or an upload),
  // what its box holds now, and a press that has your AI answer it, or write it again. Looked at again each second,
  // and drawn only when a question or an answer changed.
  let qrefs = [], qsig = ''
  function questions() {
    if (!st.kit || st.view !== 'apply' || st.picking || st.filling) return
    const list = scan(true).filter((f) => f.kind !== 'file' && !detailOf(f) && !COVER.test(f.label))
    const now = list.map((f) => `${f.label}\u0001${valueOf(f)}`).join('\u0002')
    if (now === qsig) return
    qsig = now; qrefs = list
    set({ qs: list.map((f) => ({ label: f.label, value: valueOf(f), pick: f.kind !== 'text' })) })
  }
  async function answerQ(i) {
    const f = qrefs[i]
    if (!f?.el.isConnected) return questions()
    remember(st.target)
    set({ asking: i, error: '', note: '' })
    const was = valueOf(f)
    let r
    if (f.kind === 'text') r = await ask({ type: 'answer', id: st.target.id, question: f.label, ...(was && { previous: was }) })
    else { r = await ask({ type: 'formAnswers', id: st.target.id, questions: [{ q: f.label, options: f.options.map((o) => o.text) }] }); if (r.ok) r.text = r.answers[0] }
    if (r.ok && r.text && f.el.isConnected && put(f, r.text)) set({ asking: null, ...(/\[add:/i.test(r.text) && { error: `The answer to "${f.label.slice(0, 80)}" has an [add: …] in it, for a detail your profile does not have. Fill it in before you send the form.` }) })
    else set({ asking: null, error: r.ok ? `Your AI could not answer "${f.label.slice(0, 80)}" from your profile. Fill it in yourself.` : r.error })
    questions()
  }
  async function answerEmpty() {
    if (st.filling) return
    remember(st.target)
    const asks = qrefs.filter((f) => f.el.isConnected && !valueOf(f)), missed = []
    set({ error: '', note: '' })
    const aiError = await withAi(asks, (f, v) => (v && put(f, v) ? null : missed.push(f.label)))
    set({ filling: '', error: aiError, note: aiError ? '' : missed.length ? `${asks.length - missed.length} answered. Your AI had no answer for ${missed.length}: those are yours to fill.` : `${asks.length} answered. Read each before you send the form.` })
    questions()
  }

  // ---- Which job a form is for
  // Your pick is kept for this site (and its first folder, which on the hiring systems is the company) for half an
  // hour, so the next step of a form that spans several pages knows it without asking.
  const siteKey = () => `${location.hostname}/${location.pathname.split('/')[1] || ''}`
  const chosen = () => { try { const c = JSON.parse(mem('jhuntChosen') || 'null'); return c && c.at > Date.now() - 30 * 60e3 && c.site === siteKey() ? c.job : null } catch { return null } }
  function remember(job) {
    mem('jhuntChosen', JSON.stringify({ job, site: siteKey(), at: Date.now() }))
    if (st.how !== 'address') ask({ type: 'link', id: job.id, url: location.href })
    ask({ type: 'seen', job })
  }
  async function useJob(job, h) {
    const mine = ++kitTurn
    set({ target: job, how: h, picking: false, kit: null, result: null, error: '', note: '', answer: undefined, cover: undefined, did: '' })
    if (h === 'picked') remember(job)
    const r = await ask({ type: 'kit', id: job.id })
    if (mine !== kitTurn) return
    set(r.ok ? { kit: r, target: r.job } : { error: r.error })
    qsig = ''; questions()
  }
  async function pickJob() {
    q = ''
    set({ picking: true, error: '' })
    const r = await ask({ type: 'jobs' })
    set(r.ok ? { jobs: r.jobs } : { jobs: null, error: r.error })
    root.querySelector('[data-f=q]')?.focus({ preventScroll: true })
  }
  // Which job is this form for? Its own address if you filled it for a job before, then the posting on this page, then
  // the job you picked on this site a moment ago, then the job you came here from, then its title and company. A guess
  // says it is one, and Change is always there. With nothing to go on, it asks.
  async function whichJob() {
    const mine = ++kitTurn, j = grab() || {}
    const at = await ask({ type: 'lookup', url: location.href, title: j.title, company: j.company })
    if (mine !== kitTurn) return
    if (at.ok && at.job && at.how === 'address') return useJob(at.job, 'address')
    if (st.listed) return useJob(st.listed, 'page')
    // a page that shows a posting of its own is that job's: neither the job you picked on the last page nor the one you
    // came from is carried onto it (the next job at the same company would otherwise get the last one's answers)
    const posting = looksLikeJob({ title: j.title || '', description: j.description || '' })
    const c = !posting && chosen(); if (c) return useJob(c, 'earlier')
    const from = posting ? null : await ask({ type: 'carried' })
    if (mine !== kitTurn) return
    if (from?.ok && from.job) return useJob(from.job, 'followed')
    if (at.ok && at.job) return useJob(at.job, 'title')
    pickJob()
  }

  async function watchPage() {
    if (document.hidden || location.href !== seenUrl) return
    const kind = pageKind()
    if (kind !== pending) { pending = kind; return } // seen the same twice in a row before it counts, so a page that is still building does not make the panel jump
    if (kind === page) return
    page = kind
    if (kind === 'form') {
      // a form in a window over a posting (LinkedIn's Easy Apply) is the one you opened to fill; a posting with its form below it shows the job first
      const dialog = scope() !== document && scope().matches('[role=dialog], [aria-modal=true]')
      set({ on: true, open: st.on ? st.open : openNow(), isForm: true, ...(userView ? {} : { view: st.ins && !st.ins.thin && !dialog ? 'job' : 'apply' }) })
      if (!st.target && !st.picking) whichJob()
      return
    }
    if (kind === 'done') { const c = st.target ? { job: st.target } : await ask({ type: 'carried' }); return set({ on: true, open: true, view: 'done', target: c.job || null, isForm: false }) }
    set({ isForm: false, ...(st.view !== 'job' ? { view: 'job', on: !!st.ins || forced } : {}) })
  }
  // The box you click on the form is the one a press under "One box at a time" fills. Nothing else is drawn again.
  function chose(e) {
    if (!isBox(e.target) || e.target === lastField) return
    lastField = e.target
    after()
  }
  for (const type of ['focusin', 'pointerdown']) document.addEventListener(type, chose, true) // a click counts even where the page keeps the focus to itself

  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-do]'); if (!b) return
    const d = b.dataset.do, T = st.target
    if (d === 'view') { userView = true; set({ view: b.dataset.v, note: '' }); if (b.dataset.v === 'apply' && !st.target && !st.picking) whichJob() }
    if (d === 'fillall') fillAll()
    if (d === 'askone') answerQ(+b.dataset.i)
    if (d === 'askempty') answerEmpty()
    if (d === 'goto') { const el = refs[b.dataset.i]; if (el?.isConnected) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(() => el.focus({ preventScroll: true }), 300) } }
    if (d === 'change') pickJob()
    if (d === 'unpick') set({ picking: false })
    if (d === 'repick') pickJob()
    if (d === 'pick') useJob(st.jobs.find((j) => j.id === b.dataset.id), 'picked')
    if (d === 'detail') { const x = st.kit.details[b.dataset.i]; putOne(lastField?.type === 'url' || /link|url|website|github|linkedin|portfolio/i.test(fieldName(lastField)) ? x.full : x.value, x.label) }
    if (d === 'usecover') putOne(root.querySelector('[data-f=cover]').value, 'Cover letter')
    if (d === 'useanswer') putOne(root.querySelector('[data-f=answer]').value, 'Answer')
    if (d === 'answer') answerOne()
    if (d === 'attach') attach().then((ok) => ok && set({ did: 'attach', note: `${st.kit.pdfName} attached. Check the form shows it.` }))
    if (d === 'download') download()
    if (d === 'applied') ask({ type: 'applied', id: T?.id || st.listed?.id }).then((r) => set(r.ok ? { did: 'applied', note: 'Marked applied in Jhunt.' } : { error: r.error }))
    if (d === 'newjob') { forced = true; userView = true; set({ view: 'job', picking: false }); seenUrl = ''; check() }
    if (d === 'rekit') { set({ error: '' }); T ? useJob(T, st.how) : whichJob() }
    if (d === 'fold') { mem('jhuntFolded', '1'); set({ open: false }) }
    if (d === 'unfold') { mem('jhuntFolded', ''); set({ open: true }) }
    if (d === 'save') save()
    if (d === 'formsave') { const v = (k) => root.querySelector(`[data-f=${k}]`).value.trim(); if (!v('title') || !v('company')) return set({ note: 'Both are needed.' }); save({ ...st.job, title: v('title'), company: v('company') }) }
    if (d === 'tailor') tailor(st.view === 'apply' ? T.id : st.listed.id)
    if (d === 'retry') { seenUrl = ''; set({ error: '' }); check() }
    if (d === 'update') { set({ stale: '', note: 'Reloading…' }); ask({ type: 'reload' }).then(() => setTimeout(() => location.reload(), 900)) }
    if (d === 'selection') { const j = grab(); if (!j || String(getSelection()).trim().length <= 200) return set({ note: 'Select more of the posting first: at least a few lines.' }); read(j) }
  })
  // What you type in the panel is kept as you type, with nothing drawn again.
  root.addEventListener('input', (e) => {
    const f = e.target.dataset?.f
    if (f === 'q') { q = e.target.value; after() }
    if (f === 'cover') st.cover = e.target.value
    if (f === 'answer') st.answer = e.target.value
  })
  root.addEventListener('toggle', (e) => { if (e.target.tagName === 'DETAILS' && e.target.dataset.keep) mem(e.target.dataset.keep, e.target.open ? '1' : '0') }, true) // the choice is kept from job to job
  root.addEventListener('keydown', (e) => {
    e.stopPropagation() // the page's own shortcuts do not see what you type in the panel
    if (e.key === 'Enter' && e.target.dataset?.f === 'q') { e.preventDefault(); root.querySelector('.pick button:not([hidden])')?.click() }
    if (e.key === 'Escape' && st.open && !st.form) { mem('jhuntFolded', '1'); set({ open: false }) }
  })
  async function answerOne() {
    const question = fieldName(lastField); if (!question) return set({ note: 'Click the question\'s box on the form first.' })
    const saved = st.answer === undefined && st.kit.answers.map((a) => [a, overlap(question, a.question)]).sort((x, y) => y[1] - x[1])[0]
    if (saved && saved[1] >= 0.6) return set({ answer: saved[0].answer, answerFrom: 'From your saved answers. Read it against this question before you use it.' })
    set({ busy: 'Writing…' })
    const r = await ask({ type: 'answer', id: st.target.id, question })
    set(r.ok ? { busy: '', answer: r.text, answerFrom: 'Written by your AI from your profile. Read it before you use it.' } : { busy: '', error: r.error })
  }

  // ---- Following the page
  // Job sites change the job without loading a new page, so the address is watched: a new one is a new job.
  // A job site swaps one job for another in two steps: first the address, then, a moment later, the page. Read in
  // between, the page still holds the job you left. So a new address is not read until the page has let go of the last
  // job's text and has stopped changing.
  async function check() {
    if (location.href === seenUrl || document.hidden) return
    ask({ type: 'fresh' }).then((r) => { const stale = r.manual ? 'manual' : r.stale ? 'yes' : ''; if (stale !== (st.stale || '')) set({ stale }) }) // asked at each new address; the answer is kept a while
    const from = (() => { try { return new URL(seenUrl).hostname } catch { return '' } })()
    const url = seenUrl = location.href, likely = forced || jobAddress(), mine = ++turn
    const had = likely ? kept(grab()?.url) : null // a job seen before in this visit is shown at once, from what Jhunt said then
    // The next step of the same form (a form that spans several pages, on the same site): the panel stays as it is,
    // for the same job. Anything else is a new page: what kind it is, and which job a form on it is for, are looked at afresh.
    const stay = st.isForm && st.target && st.on && from === location.hostname
    lastField = null; doneLooks = 0
    const reset = { job: had?.job || null, ins: had, listed: had?.listed || null, error: '', note: '', form: false, busy: '', tailoring: false, result: null, answer: undefined, did: '' }
    if (stay) { page = pending = 'form'; set(reset); if (!st.kit) useJob(st.target, st.how) }
    else {
      page = ''; pending = ''; kitTurn++; qsig = ''; qrefs = []
      // the frame goes up at once on a job's address; elsewhere nothing shows until the page proves to hold a job or a form
      set({ ...reset, isForm: false, target: null, how: '', picking: false, kit: null, qs: null, asking: null, cover: undefined, view: 'job', ...(likely ? { on: true, open: openNow() } : { on: false }) })
      if (!forced) userView = false
    }
    setTimeout(watchPage, 300); setTimeout(watchPage, 650)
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
      if (mine !== turn || st.isForm || st.view !== 'job') return // it is a form, and the panel is already helping with it
      if (forced) set({ on: true, open: true, job: grab() || { title: '', company: '', description: '', url }, ins: { thin: true }, listed: null, busy: '', error: '', form: false })
      else if (!had) set({ on: false }) // the address looked like a job, the page was not one
    }
  }
  // Some pages change the job and keep the address, and a tab left in the background can change while it is not
  // looked at. So the page is compared with what was last read, now and then and whenever the tab is shown again: text
  // that has changed, and stayed changed for two looks, is read afresh.
  function heal() {
    if (document.hidden || looking || location.href !== seenUrl || !st.on || st.form || st.busy || st.isForm || st.view !== 'job') return
    const j = grab(), now = j ? `${j.title}\n${j.description}` : ''
    if (j && looksLikeJob(j) && j.description !== last.desc && now === seenText) { seenUrl = ''; check() }
    seenText = now
  }

  const timers = [], every = (fn, ms) => timers.push(setInterval(() => (alive() ? fn() : stop()), ms))
  const onVisible = () => { if (!document.hidden) { check(); setTimeout(heal, 300); setTimeout(heal, 900) } }
  const onShow = (m) => { if (m?.type === 'show') { forced = true; mem('jhuntFolded', ''); seenUrl = ''; check() } }
  const onNav = () => check()
  // Cut off from the extension (it was reloaded or removed): take the panel away and stop watching the page.
  function stop() {
    timers.forEach(clearInterval); host.remove()
    for (const type of ['focusin', 'pointerdown']) document.removeEventListener(type, chose, true)
    document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('popstate', onNav)
    try { window.navigation.removeEventListener('currententrychange', onNav) } catch {}
    if (window.__jhunt === me) delete window.__jhunt
  }
  const me = { alive, stop }
  window.__jhunt = me
  document.addEventListener('visibilitychange', onVisible)
  rt.onMessage.addListener(onShow)
  // The address is the first thing to change when another job is opened: the panel clears the moment it does. A page
  // that takes the panel off (some rebuild the whole document) gets it back.
  check(); every(() => { check(); if (st.on) place() }, 100); every(heal, 1500); every(() => { watchPage(); questions() }, 1000)
  try { window.navigation.addEventListener('currententrychange', onNav) } catch {} // told at once, where the browser can tell
  window.addEventListener('popstate', onNav)
})()
