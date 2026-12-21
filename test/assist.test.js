// node --test test/assist.test.js   (the quick AI edits on one piece of text: shorter, stronger, fix wording, or a change you ask for)
const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

process.env.JOBHUNT_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'jh-assist-'))
const store = require('../store')
const agents = require('../server/services/agents.js')
const assist = require('../server/services/assist.js')
test.after(() => { store.close(); fs.rmSync(process.env.JOBHUNT_DATA, { recursive: true, force: true }) })

const answer = (text) => ({ name: 'Fake', cmd: 'node', oneShotArgs: () => ['-e', `process.stdout.write(${JSON.stringify(text)})`], readOneShot: (out) => ({ text: out.trim() }) })
const BULLETS = 'Triage about 60 walk-in and phone patients per shift\nLead a night team of 5 nurses'
const refused = (body, re) => assert.throws(() => assist.check(body), (e) => e instanceof assist.Refused && re.test(e.message))

test('only a known edit on real text is accepted', () => {
  refused({ text: '  ', action: 'shorter' }, /Write something first/)
  refused({ text: BULLETS, action: 'translate' }, /Unknown edit/)
  refused({ text: BULLETS, action: 'ask', ask: ' ' }, /Say what should change/)
  refused({ text: 'x'.repeat(12001), action: 'fix' }, /too long/)
  refused({ text: BULLETS, action: 'shorter', kind: 'poem' }, /Unknown kind/)
  assert.deepEqual(assist.check({ text: ` ${BULLETS} `, action: 'ask', ask: ' lead with the team ', kind: 'bullets', context: 'role: Senior Triage Nurse' }),
    { text: BULLETS, action: 'ask', ask: 'lead with the team', kind: 'bullets', context: 'role: Senior Triage Nurse' })
  assert.equal(assist.check({ text: 'One line.', action: 'fix' }).kind, 'paragraph') // the default form
})

test('the prompt asks for one edit, keeps the form, and forbids new facts', () => {
  const p = assist.prompt({ text: BULLETS, action: 'shorter', kind: 'bullets', context: 'role: Senior Triage Nurse\ncompany: Lagoon Hospitals', ask: '' })
  assert.ok(p.includes(BULLETS) && p.includes('Lagoon Hospitals'))
  assert.match(p, /Make it shorter/)
  assert.match(p, /one item per line/)
  assert.match(p, /Keep every fact, number, name, tool and date exactly as written\. Add none\./)
  assert.match(p, /do not copy anything from it into the text/)
  assert.match(assist.prompt({ text: 'A summary.', action: 'stronger', kind: 'paragraph', context: '', ask: '' }), /Make it stronger/)
  assert.match(assist.prompt({ text: 'A summary.', action: 'fix', kind: 'paragraph', context: '', ask: '' }), /Fix spelling, grammar and clumsy wording\. Change nothing else\./)
  const asked = assist.prompt({ text: '### Nurse, City Clinic\n- Triage', action: 'ask', kind: 'markdown', context: '', ask: 'lead with the team' })
  assert.ok(asked.includes('lead with the team'))
  assert.match(asked, /Keep the markdown exactly/)
  assert.match(assist.prompt({ text: 'Dear Acme team,', action: 'shorter', kind: 'letter', context: '', ask: '' }), /keep the greeting and the sign-off/)
})

test('the edit comes back as plain text, without the wrapping an AI likes to add', async () => {
  agents.AGENTS.fake = answer('```\n- Triage 60 patients a shift\n- Lead 5 nurses\n```')
  agents.setConf({ agent: 'fake', models: {} })
  assert.deepEqual(await assist.run({ text: BULLETS, action: 'shorter', kind: 'bullets' }), [200, { text: 'Triage 60 patients a shift\nLead 5 nurses' }]) // fences and bullet marks removed: the field holds one item per line
  agents.AGENTS.fake = answer('"Registered nurse with 6 years in triage."')
  assert.deepEqual(await assist.run({ text: 'Registered nurse with 6 years in emergency and telephone triage.', action: 'shorter' }), [200, { text: 'Registered nurse with 6 years in triage.' }])
  agents.AGENTS.fake = answer('### Nurse, City Clinic\n- Lead 5 nurses')
  assert.deepEqual(await assist.run({ text: '### Nurse, City Clinic\n- Lead a team of 5 nurses', action: 'shorter', kind: 'markdown' }), [200, { text: '### Nurse, City Clinic\n- Lead 5 nurses' }]) // resume markdown keeps its marks
  assert.equal(store.usage.recent().at(-1).action, 'assist')
})

test('a bad request or a failed agent gives a status and plain words, never a crash', async () => {
  assert.deepEqual(await assist.run({ text: '', action: 'shorter' }), [400, { error: 'Write something first.' }])
  agents.AGENTS.fake = { name: 'Fake', cmd: 'node', oneShotArgs: () => ['-e', "console.log('Please run /login'); process.exit(1)"], readOneShot: (out) => ({ text: out.trim() }) }
  const [code, body] = await assist.run({ text: BULLETS, action: 'fix' })
  assert.equal(code, 502)
  assert.match(body.error, /sign-in has expired/)
})

test('the LinkedIn kit is given the positions the data export holds', () => {
  const fs = require('node:fs'), path = require('node:path'), store = require('../store'), { linkedinPrompt } = require('../server/services/prompts.js')
  assert.match(linkedinPrompt(), /Their current LinkedIn positions[^\n]*\n\[\]/) // no export added: none are given
  fs.writeFileSync(path.join(store.linkedinDir(), 'Positions.csv'), 'Company Name,Title,Description,Started On,Finished On\nFabrikam,Engineer,"Built billing, and ran it",Jan 2022,\n')
  assert.ok(linkedinPrompt().includes('[{"company":"Fabrikam","title":"Engineer","dates":"Jan 2022 to Present","description":"Built billing, and ran it"}]'))
})

// One voice for everything written in the person's words: the one-shot prompts read agent/prompts/voice.md, which the
// tailoring run's cover letter rules point to. Two prompts change a line of it, so those lines must stay as they are.
test('the one-shot prompts take their voice from agent/prompts/voice.md', () => {
  const { VOICE } = require('../server/services/prompts.js')
  assert.match(VOICE, /^How it should sound:\n- /)
  assert.match(VOICE, /No em dashes, no semicolons, no bullet points, /) // the LinkedIn kit drops "no bullet points, "
  assert.match(VOICE, /\n- Honest: [^\n]*\[add: what is missing\][^\n]*$/) // last, so the form-filling prompt can replace it
  assert.ok(require('node:fs').readFileSync(require('node:path').join(__dirname, '../agent/prompts/cover-letter-rules.md'), 'utf8').includes('agent/prompts/voice.md'))
})
