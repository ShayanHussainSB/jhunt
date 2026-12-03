// node --test test/apis.test.js   (API keys for text-only answers, against a stand-in for the three providers: no real key, no real call)
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const http = require('node:http')
const { spawnSync } = require('node:child_process')

process.env.JOBHUNT_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'jh-apis-'))
const store = require('../store')
const agents = require('../server/services/agents.js')
const apis = require('../server/services/apis.js')

const KEY = 'test-key-0123456789-GOOD' // made up; the stand-in below is the only thing that accepts it
const seen = [] // every request the stand-in got: { path, headers, body }
const ANSWERS = {
  '/v1/messages': (h, b) => h['x-api-key'] !== KEY ? [401, { error: { message: 'invalid x-api-key' } }]
    : b.messages[0].content.includes('REFUSE') ? [200, { content: [], stop_reason: 'refusal', model: b.model, usage: { input_tokens: 4, output_tokens: 0 } }]
    : b.model === 'no-such-model' ? [404, { error: { message: 'model: no-such-model' } }]
    : [200, { content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: ' OK ' }], stop_reason: 'end_turn', model: b.model, usage: { input_tokens: 5, output_tokens: 1 } }],
  '/v1/chat/completions': (h, b) => h.authorization !== `Bearer ${KEY}` ? [401, { error: { message: 'Incorrect API key provided' } }]
    : [200, { choices: [{ message: { role: 'assistant', content: 'OK' } }], model: b.model, usage: { prompt_tokens: 6, completion_tokens: 2 } }],
  '/v1beta/interactions': (h, b) => h['x-goog-api-key'] !== KEY ? [403, { error: { message: 'API key not valid' } }]
    : b.input.includes('BUSY') ? [429, { error: { message: 'Quota exceeded' } }]
    : [200, { id: 'i1', model: b.model, steps: [{ type: 'thought' }, { type: 'model_output', content: [{ type: 'text', text: 'OK' }] }] }],
}
const stub = http.createServer((req, res) => {
  let raw = ''
  req.on('data', (d) => { raw += d })
  req.on('end', () => {
    const body = JSON.parse(raw), answer = ANSWERS[req.url]
    seen.push({ path: req.url, headers: req.headers, body })
    const [code, json] = answer ? answer(req.headers, body) : [404, {}]
    res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(json))
  })
})
test.before(async () => {
  await new Promise((ok) => stub.listen(0, '127.0.0.1', ok))
  for (const a of Object.values(apis.APIS)) a.base = `http://127.0.0.1:${stub.address().port}`
})
test.after(() => { stub.close(); store.close(); fs.rmSync(process.env.JOBHUNT_DATA, { recursive: true, force: true }) })
const last = () => seen.at(-1)

test('a key is tried once before it is kept, and a refused key is not kept', async () => {
  const bad = await apis.save('anthropic', { key: 'test-key-that-is-wrong' })
  assert.deepEqual([bad.ok, bad.status], [false, 502])
  assert.match(bad.error, /Claude API refused the key/)
  assert.equal(apis.view().keys.anthropic.set, false)
  assert.deepEqual((await apis.save('anthropic', { key: 'has a space' })).status, 400) // never sent anywhere
  assert.deepEqual((await apis.save('anthropic', { model: 'claude-haiku-5-5' })).status, 400) // a model with no key to use it
  const before = seen.length
  const ok = await apis.save('anthropic', { key: `  ${KEY}\n` })
  assert.deepEqual([ok.ok, ok.model, typeof ok.ms, seen.length], [true, 'claude-opus-5-5', 'number', before + 1])
  assert.deepEqual(apis.view().keys.anthropic, { set: true, hint: 'GOOD', model: 'claude-opus-5-5' })
})

test('each provider is asked in its own way', async () => {
  assert.equal((await apis.save('openai', { key: KEY })).ok, true)
  assert.deepEqual([last().path, last().body], ['/v1/chat/completions', { model: 'gpt-6.2-sol', messages: [{ role: 'user', content: 'Reply with the single word OK.' }] }])
  assert.equal((await apis.save('gemini', { key: KEY, model: 'gemini-4-neon' })).ok, true)
  assert.deepEqual([last().path, last().headers['api-revision'], last().body], ['/v1beta/interactions', '2026-05-20', { model: 'gemini-4-neon', input: 'Reply with the single word OK.', store: false }])
  assert.deepEqual(await apis.ask('anthropic', 'Say OK'), [200, { text: 'OK' }])
  assert.deepEqual([last().path, last().headers['anthropic-version'], last().body], ['/v1/messages', '2026-10-21', { model: 'claude-opus-5-5', max_tokens: 16000, messages: [{ role: 'user', content: 'Say OK' }] }])
})

test('the model can be changed, and a model the provider does not know is not kept', async () => {
  const bad = await apis.save('anthropic', { model: 'no-such-model' })
  assert.match(bad.error, /does not know the model "no-such-model"/)
  assert.equal(apis.view().keys.anthropic.model, 'claude-opus-5-5')
  assert.equal((await apis.save('anthropic', { model: 'bad model!' })).status, 400)
  assert.equal((await apis.save('anthropic', { model: 'claude-sonnet-5-5' })).ok, true)
  assert.deepEqual(apis.view().keys.anthropic, { set: true, hint: 'GOOD', model: 'claude-sonnet-5-5' })
})

test('text-only tasks go to the chosen provider; a named agent is still that agent', async () => {
  agents.AGENTS.fake = { name: 'Fake', cmd: 'node', runArgs: () => [], oneShotArgs: () => ['-e', "console.log('from the agent')"], readOneShot: (out) => ({ text: out.trim() }) }
  agents.setConf({ agent: 'fake', models: {} })
  assert.deepEqual(await agents.oneShot('Say OK'), [200, { text: 'from the agent' }]) // nothing chosen yet
  assert.equal(apis.use('nobody'), false)
  assert.equal(apis.use('anthropic'), true)
  assert.equal(apis.view().via, 'anthropic')
  const before = seen.length
  assert.deepEqual(await agents.oneShot('Shorten this', { action: 'assist' }), [200, { text: 'OK' }])
  assert.equal(seen.length, before + 1)
  const u = store.usage.recent(1)[0]
  assert.deepEqual([u.action, u.agent, u.picked, u.model, u.ok, u.input, u.output], ['assist', 'api:anthropic', 'claude-sonnet-5-5', 'claude-sonnet-5-5', true, 5, 1])
  assert.deepEqual(await agents.oneShot('Say OK', { agent: 'fake' }), [200, { text: 'from the agent' }]) // the connection test names its agent
  assert.equal(seen.length, before + 1)
})

test('a refusal, a spent key and a provider that cannot be reached each say so plainly', async () => {
  const [c1, b1] = await apis.ask('anthropic', 'REFUSE this')
  assert.deepEqual([c1, /declined to answer/.test(b1.error)], [502, true])
  const [c2, b2] = await apis.ask('gemini', 'BUSY')
  assert.deepEqual([c2, /over its limit or out of credit/.test(b2.error)], [502, true])
  const real = apis.APIS.openai.base
  apis.APIS.openai.base = 'http://127.0.0.1:9' // nothing listens here
  const [c3, b3] = await apis.ask('openai', 'Say OK')
  apis.APIS.openai.base = real
  assert.deepEqual([c3, b3.error], [502, 'Could not reach OpenAI API. Check your connection and try again.'])
  assert.equal(store.usage.recent(1)[0].ok, false)
})

test('the key never leaves the server: not in the page state, the history, the usage log or the agent tool', async () => {
  const everywhere = JSON.stringify([apis.view(), agents.conf(), store.history.recent(), store.usage.recent(500)])
  assert.ok(!everywhere.includes(KEY) && !everywhere.includes('0123456789'))
  const jh = (...args) => spawnSync('node', [path.join(__dirname, '../tools/jh.js'), ...args], { encoding: 'utf8', env: process.env })
  const ctx = jh('context')
  assert.ok(ctx.status === 0 && !ctx.stdout.includes('0123456789'))
  const f = path.join(process.env.JOBHUNT_DATA, 'k.json')
  fs.writeFileSync(f, '{"keys":{"anthropic":"x"}}')
  assert.notEqual(jh('setting-save', 'aiKeys', f).status, 0) // an agent cannot plant a key either
})

test('removing the key in use hands text-only tasks back to the agent', async () => {
  const r = await apis.save('anthropic', { key: '' })
  assert.equal(r.ok, true)
  assert.deepEqual([apis.view().via, apis.view().keys.anthropic], ['', { set: false, hint: '', model: 'claude-sonnet-5-5' }]) // the model picked earlier is kept for a later key
  assert.deepEqual(await agents.oneShot('Say OK'), [200, { text: 'from the agent' }])
  assert.equal(apis.view().keys.openai.set, true) // the others are untouched
})
