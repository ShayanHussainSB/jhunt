// Quick AI edits on one piece of your own text: shorter, stronger, fix the wording, or a change you ask for.
// One agent call with no tools, so it can only return text. It edits what is there and may add no fact.
const agents = require('./agents.js')

class Refused extends Error {}

const TASKS = {
  shorter: 'Make it shorter: about a third fewer words. Cut filler and repetition first, and keep the strongest details.',
  stronger: 'Make it stronger: lead with what the person did, use plain active verbs, and cut hedging and filler.',
  fix: 'Fix spelling, grammar and clumsy wording. Change nothing else.',
}
// How the text must come back, by the kind of field it sits in.
const FORMS = {
  paragraph: 'Return one paragraph of plain text.',
  bullets: 'Return one item per line, in the same order, with the same number of lines or fewer. No bullet marks, no numbering, no blank lines.',
  letter: 'Return plain paragraphs separated by a blank line, and keep the greeting and the sign-off as they are.',
  markdown: 'Keep the markdown exactly as it is used here: "### " heading lines, "#### " sub-headings, "*italic lines*", "- " bullets and "**bold**". Change only the words.',
}

// Checks one request and returns it cleaned. Throws Refused with words for the person.
function check(b) {
  const text = String(b?.text ?? '').trim(), action = String(b?.action || ''), kind = b?.kind === undefined ? 'paragraph' : String(b.kind)
  const ask = String(b?.ask ?? '').trim().slice(0, 500)
  if (!text) throw new Refused('Write something first.')
  if (text.length > 12000) throw new Refused('That text is too long to edit in one go. Pick a smaller part.')
  if (action !== 'ask' && !Object.hasOwn(TASKS, action)) throw new Refused('Unknown edit.')
  if (!Object.hasOwn(FORMS, kind)) throw new Refused('Unknown kind of text.')
  if (action === 'ask' && !ask) throw new Refused('Say what should change.')
  return { text, action, ask: action === 'ask' ? ask : '', kind, context: String(b?.context ?? '').trim().slice(0, 2000) }
}

function prompt({ text, action, ask, kind, context }) {
  return `You edit one piece of a person's own career text: part of their profile, resume or cover letter. Return only the edited text: no preamble, no explanation, no quotation marks around it, no code fence.

The edit: ${action === 'ask' ? `make this change, and only this change:\n"""\n${ask}\n"""` : TASKS[action]}

Rules:
- Keep every fact, number, name, tool and date exactly as written. Add none. Never add a result, a number, a tool, a reason or a "so that" the text does not state. If the edit cannot be done without adding a fact, return the text unchanged.
- ${FORMS[kind]}
- Plain everyday words. No em dashes, no semicolons, no exclamation marks. Never use: passionate, leverage, synergy, robust, seamless, cutting-edge, spearheaded.
- Keep the person's own voice and the tense they wrote in.
${context ? `\nWhat this text belongs to (for understanding only; do not copy anything from it into the text):\n${context}\n` : ''}
The text:
"""
${text}
"""`
}

// What an AI wraps an answer in, removed: a code fence, quotation marks round the whole thing, and (for a field that
// holds one item per line) the bullet marks.
function tidy(out, kind) {
  let t = String(out || '').trim().replace(/^```[a-z]*\n?/i, '').replace(/\n?```$/, '').trim()
  if (/^["“][\s\S]*["”]$/.test(t) && !t.slice(1, -1).includes('"')) t = t.slice(1, -1).trim()
  if (kind === 'bullets') t = t.split('\n').map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()).filter(Boolean).join('\n')
  return t
}

// Resolves to [status, body], like every one-shot call. Never rejects.
async function run(body) {
  let req
  try { req = check(body) } catch (e) { if (!(e instanceof Refused)) throw e; return [400, { error: e.message }] }
  const [code, answer] = await agents.oneShot(prompt(req), { action: 'assist' })
  if (code !== 200) return [code, answer]
  const text = tidy(answer.text, req.kind)
  return text ? [200, { text }] : [502, { error: 'The AI did not answer. Try again.' }]
}

module.exports = { Refused, check, prompt, tidy, run }
