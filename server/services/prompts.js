// The prompts for one-shot agent calls: answers for application forms, a cover letter in your own voice, and the
// LinkedIn kit. Every fact in them comes from the profile; the agent reads nothing else and has no tools.
const store = require('../../store')
const linkedin = require('./linkedin.js') // what the LinkedIn data export says the profile holds now

const VOICE = `How it should sound:
- Like a person typing into a form box: first person, plain everyday words, contractions (I've, I'm, it's), mostly short sentences with the odd longer one.
- Specific: one or two real details from the facts (a project, a number), never a list of skills.
- Never use these: passionate, excited to, thrilled, leverage, synergy, delve, robust, seamless, cutting-edge, "I am confident that", "in today's fast-paced world". No em dashes, no semicolons, no bullet points, no exclamation marks, no markdown.
- Numbers: copy each one exactly as the facts give it and keep it with the thing it belongs to (one project's figure is not the total for all of them).
- No stretching: no "for years", "always" or "expert" unless the facts say so, and nothing about the company beyond what the job description says.
- Honest: use only the facts below. Never invent employers, dates, numbers or experience. Where the answer needs something the facts do not say (a salary, a start date, visa status), write [add: what is missing] in its place.`

// The person's name as the profile gives it; prompts fall back to "the candidate".
const nameOf = (p = store.profile.read()) => (p.fields.find((f) => /name/i.test(f.label || ''))?.value || '').trim()

function factsFor(id) {
  const p = store.profile.read(), job = id ? store.jobs.get(id, { full: true }) : null
  const facts = JSON.stringify({ details: p.fields, summary: p.summary, experience: p.experience, projects: p.projects, skills: p.skills, achievements: p.achievements, education: p.education, newFacts: p.facts, savedAnswers: p.answers.filter((a) => (a.answer || '').trim()) })
  const jd = (job?.description || '').slice(0, 6000)
  return { job, name: nameOf(p), text: `${job ? `The job: ${job.company}, ${job.title}\n${jd ? `Job description:\n"""\n${jd}\n"""\n` : ''}` : ''}Facts about the candidate (JSON):\n${facts.slice(0, 24000)}\nMore facts:\n${store.docs.get('clarifications', '').slice(0, 4000)}` }
}

function answerPrompt(b, question, letter) {
  const { job, name, text } = factsFor(b.id), who = name || 'the candidate'
  if (b.mode === 'followup') {
    const to = String(b.to || '').replace(/\s+/g, ' ').trim().slice(0, 120), days = job?.appliedAt ? Math.round((Date.now() - new Date(job.appliedAt)) / 864e5) : null
    return `Write a short follow-up email from ${who} to ${to || 'the hiring team'} about an application that has had no reply. ${job ? `The job: ${job.title} at ${job.company}.` : ''} ${days !== null ? `They applied ${days} days ago, on ${job.appliedAt}.` : ''}
First line: "Subject: " and a plain subject that names the role. Then a blank line, then the email: a greeting${to ? ` to ${to.split(' ')[0]}` : ''}, at most 80 words, and their name at the end.
Say they applied and are still interested, give one concrete reason they fit taken from the facts, and ask whether there is any news or anything more they can send. Warm and brief. No pressure, no apology for writing, no "just checking in", no "I hope this email finds you well".

${VOICE}

${text}`
  }
  if (b.mode === 'cover') return `Rewrite this cover letter so it reads like ${who} wrote it personally, in their own voice. Keep every fact and add none. Under 250 words, plain paragraphs, start with "Dear ${job?.company || 'hiring'} team," and end with ${name ? `"${name}"` : 'their name'}. Write only the letter.\n\n${VOICE}\n\n${text}\n\nThe letter:\n"""\n${letter}\n"""`
  // A whole form at once: every question it asks, answered in one call, as a JSON list in the same order.
  if (b.mode === 'form') return `You fill in ${who}'s job application form. Answer each question below from the facts only.
Return only a JSON array of strings, one per question, in the same order, with no markdown fence.
- A question with options: the answer is exactly one of its options, copied as written, or "" when the facts do not decide it.
- A fact question (years, notice, salary, visa, start date, a yes or no): one short line, or "" when the facts do not say. Never guess and never write a placeholder.
- An open question (why this job, tell us about): 2 to 4 sentences.

${VOICE.replace(/\n- Honest:.*$/s, '\n- Honest: use only the facts below. Never invent employers, dates, numbers or experience.')}

${text}

The questions (JSON):
${JSON.stringify(b.questions)}`
  const again = b.previous ? `\nYour last answer was:\n"""\n${String(b.previous).slice(0, 3000)}\n"""\nWrite ${b.ask === 'shorter' ? 'a shorter version: at most two sentences, under 40 words' : 'a different answer, with a different example'}.\n` : ''
  return `You write answers for ${who}'s job application forms. Write only the answer text: no preamble, no quotes. Keep it short: 2 to 4 sentences unless the question asks for more; a fact or yes/no question gets one line.\n\n${VOICE}\n\n${text}\n\nThe question from the form:\n"""\n${question}\n"""\n${again}`
}

// LinkedIn kit: every profile section rewritten from your facts, to paste in yourself (LinkedIn lets no app edit a profile).
function linkedinPrompt() {
  const { name, text } = factsFor(), who = name || 'the candidate'
  const titles = (store.profile.read().search[0]?.titleInclude || []).slice(0, 12).join(', ')
  const g = store.snapshots.get('github'), gh = g && { totals: g.totals, languages: (g.languages || []).slice(0, 6),
    publicRepos: (g.repos || []).filter((r) => !r.private && !r.fork && (r.myCommits >= 15 || r.stars >= 3)).slice(0, 10).map((r) => ({ name: r.name, description: r.description, stars: r.stars, myCommits: r.myCommits })),
    npm: (g.npm || []).slice(0, 8).map((n) => ({ name: n.name, monthly: n.monthly })), readOn: String(g.fetchedAt || '').slice(0, 10) }
  return `Rewrite ${who}'s LinkedIn profile so recruiters searching LinkedIn for ${titles ? `these roles: ${titles}` : 'the roles this person does'} find them, and a person reading it wants to talk to them.
Use only the facts below. Never invent employers, dates, numbers or experience. Never name a private repository that belongs to an employer or a client. Write about their own private projects only by name and what they do.

Return only JSON, with no markdown fence, in exactly this shape:
{"headlines": [three options, each at most 220 characters, using the words recruiters search for: role, main skills and fields],
 "about": "the About section, at most 2,600 characters, first person, 3 or 4 short paragraphs: what they do, two or three proof points with real numbers, how they work with others, then one line on the roles they want. Finish with a line that lists their core skills.",
 "experience": [{"company": "", "title": "", "kind": "Full-time, Part-time or Freelance", "dates": "", "location": "", "description": "at most 2,000 characters", "add": ["facts worth adding that the description does not have yet, one line each, with real numbers"]}],
 "projects": [{"name": "", "link": "", "description": "at most 2,000 characters, 2 or 3 sentences with real numbers"}],
 "skills": [40 to 50 skills, most important first, using LinkedIn's usual names for them],
 "featured": [{"title": "", "link": "", "why": "one line on what it shows"}],
 "openTo": [five job titles for Open to Work]}
Experience: if their current LinkedIn positions are given below (read from their LinkedIn data export), they are happy with them: return one entry per position with its company, title, type, dates, location and description exactly as they are, and put new facts in "add". Otherwise write one entry per role in the facts, newest first. Projects: their public projects and live work. Featured: 3 to 5 links (portfolio, best public work).

${VOICE.replace('no bullet points, ', '')}
In experience descriptions, the lines that start with '• ' are fine.

${text}
Their current LinkedIn positions (JSON):
${JSON.stringify((linkedin.now()?.positions || []).map((x) => ({ company: x.company, title: x.title, dates: [x.from, x.to || 'Present'].filter(Boolean).join(' to '), description: x.description })))}
GitHub and npm (JSON):
${JSON.stringify(gh || {}).slice(0, 8000)}`
}

module.exports = { VOICE, nameOf, factsFor, answerPrompt, linkedinPrompt }
