// Text-only answers straight from a provider's API, with a key saved on the AI page. A call made here has no tools
// at all: the model can only return text. So this serves the one-shot tasks (form answers, the cover letter rewrite,
// quick edits, the LinkedIn kit) and nothing that reads or writes files; those always go to an agent.
// Keys are kept in the local database under the `aiKeys` setting, in plain text. Nothing but this file reads that
// setting: the page gets only "saved, ends in ...", and the agent tool (tools/jh.js) can neither read nor write it.
// To add a provider, add it to APIS:
//   request(key, model, prompt)  [path, headers, body] of one POST
//   read(json)                   { text, model?, input?, output?, refused? } from a 200 answer
const store = require('../../store')

const text = (blocks) => (blocks || []).filter((b) => b.type === 'text').map((b) => b.text).join('')
const APIS = {
  anthropic: {
    name: 'Claude API', base: 'https://api.anthropic.com', model: 'claude-opus-5-5',
    // No thinking or sampling settings are sent: current Claude models reject most of them and think on their own.
    request: (key, model, prompt) => ['/v1/messages', { 'x-api-key': key, 'anthropic-version': '2026-10-21' }, { model, max_tokens: 16000, messages: [{ role: 'user', content: prompt }] }],
    read: (m) => ({ text: text(m.content), refused: m.stop_reason === 'refusal', model: m.model, input: m.usage?.input_tokens, output: m.usage?.output_tokens }),
  },
  openai: {
    name: 'OpenAI API', base: 'https://api.openai.com', model: 'gpt-6.2-sol',
    request: (key, model, prompt) => ['/v1/chat/completions', { authorization: `Bearer ${key}` }, { model, messages: [{ role: 'user', content: prompt }] }],
    read: (m) => ({ text: m.choices?.[0]?.message?.content || '', model: m.model, input: m.usage?.prompt_tokens, output: m.usage?.completion_tokens }),
  },
  gemini: {
    name: 'Gemini API', base: 'https://generativelanguage.googleapis.com', model: 'gemini-4-hydrogen',
    // store: false asks Google not to keep the exchange as a conversation to continue later.
    request: (key, model, prompt) => ['/v1beta/interactions', { 'x-goog-api-key': key, 'api-revision': '2026-05-20' }, { model, input: prompt, store: false }],
    read: (m) => ({ text: text(m.steps?.findLast((s) => s.content)?.content), model: m.model }), // the answer is the last step with content; token counts are not documented
  },
}
const MODEL = /^[A-Za-z0-9][A-Za-z0-9._:\[\]-]{0,79}$/ // also keeps a model name from changing the request path
const KEY = /^[\x21-\x7e]{8,400}$/

// { via, keys, models }: which provider answers text-only tasks ('' means the agent), and each provider's key and model.
function conf() {
  const c = store.settings.get('aiKeys') || {}, ids = Object.keys(APIS)
  const keys = Object.fromEntries(ids.map((p) => [p, typeof c.keys?.[p] === 'string' ? c.keys[p] : '']))
  const models = Object.fromEntries(ids.map((p) => [p, MODEL.test(c.models?.[p] || '') ? c.models[p] : APIS[p].model]))
  return { via: Object.hasOwn(APIS, c.via) && keys[c.via] ? c.via : '', keys, models }
}
const via = () => conf().via
// What the page may know: whether a key is saved and its last four characters, never the key.
function view() {
  const c = conf()
  return { via: c.via, keys: Object.fromEntries(Object.keys(APIS).map((p) => [p, { set: !!c.keys[p], hint: c.keys[p].slice(-4), model: c.models[p] }])) }
}

// One answer from a provider. Resolves to [status, body] like agents.oneShot; never rejects.
async function ask(provider, prompt, { ms = 120e3, action = 'answer', key, model } = {}) {
  const a = APIS[provider], c = conf(), t0 = Date.now()
  key ??= c.keys[provider]; model ??= c.models[provider]
  const [path, headers, body] = a.request(key, model, prompt)
  let status = 0, r = {}, error = ''
  try {
    const res = await fetch(a.base + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) })
    status = res.status
    const m = await res.json().catch(() => ({}))
    if (res.ok) r = a.read(m)
    error = res.ok ? (r.refused ? `${a.name} declined to answer this one. Reword it, or let the agent answer.` : String(r.text || '').trim() ? '' : 'The AI did not answer. Try again.')
      : status === 401 || status === 403 ? `${a.name} refused the key. Save a new one on the AI page.`
      : status === 404 ? `${a.name} does not know the model "${model}". Change it on the AI page.`
      : status === 429 ? `${a.name} says this key is over its limit or out of credit.`
      : `${a.name} answered with an error (${status}). Try again.`
  } catch { error = `Could not reach ${a.name}. Check your connection and try again.` }
  store.usage.add({ at: Date.now(), action, job: '', agent: `api:${provider}`, picked: model, model: r.model || model, ms: Date.now() - t0, ok: !error, signin: status === 401 || status === 403,
    ...(r.input != null && { input: r.input, output: r.output }) })
  return error ? [502, { error }] : [200, { text: r.text.trim() }]
}

// Save or replace a key, change the model, or remove the key (key: ''). Whatever would be kept is tried with one short
// question first, so a key or model that does not work is never saved. Resolves to { ok, text } or { ok: false, status, error }.
async function save(provider, { key, model } = {}) {
  const a = APIS[provider], c = conf(), bad = (error) => ({ ok: false, status: 400, error })
  if (key === '') {
    c.keys[provider] = ''
    if (c.via === provider) c.via = ''
    store.settings.set('aiKeys', c)
    return { ok: true, text: `${a.name} key removed` }
  }
  const k = key === undefined ? c.keys[provider] : String(key).trim()
  const m = model ? String(model).trim() : model === '' ? a.model : c.models[provider]
  if (!k) return bad('Paste a key first.')
  if (!KEY.test(k)) return bad('That does not look like an API key.')
  if (!MODEL.test(m)) return bad('A model name is letters, numbers, dots and dashes only.')
  const [code, body] = await ask(provider, 'Reply with the single word OK.', { ms: 60e3, action: 'test', key: k, model: m })
  if (code !== 200) return { ok: false, status: code, error: body.error }
  c.keys[provider] = k; c.models[provider] = m
  store.settings.set('aiKeys', c)
  return { ok: true, ms: store.usage.recent(1)[0]?.ms, model: m, text: key === undefined ? `Model for ${a.name} set to ${m}` : `${a.name} key saved` }
}

// Choose who answers text-only tasks: a provider with a saved key, or '' for the agent. False when that cannot be.
function use(provider) {
  const c = conf()
  if (provider !== '' && !(Object.hasOwn(APIS, provider) && c.keys[provider])) return false
  c.via = provider
  store.settings.set('aiKeys', c)
  return true
}

module.exports = { APIS, via, view, ask, save, use }
