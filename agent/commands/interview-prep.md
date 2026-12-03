# Interview prep

Write interview prep notes for one job. The job's `id` is given with this command.

Read `agent/rules.md` first and follow it. Write one file; change nothing else.

1. Run `node tools/jh.js context` and `node tools/jh.js job <id>` (its `matches`, `gaps`, `claims`, `verdict` and `description`). If the job has no description, open its `url`, read the posting and save its text as `description` with `job-update`; if you cannot read it, say so and stop.
2. Run `node tools/jh.js app-dir <id>`. Read what the person sent: `resume.md` and `cover-letter.md` in that folder.
3. You may search the web for the company: what it does, how it works, recent news, and its interview process if it is public. Keep each company fact short and name where it came from.
4. Write `interview-prep.md` in that folder using only `## Heading`, `### Sub-heading`, `- bullet`, `**bold**` and plain lines, with these sections in this order:
   - `## The company`: 3 to 5 bullets.
   - `## What they will test`: each main requirement from the posting, and in the same bullet the person's real experience that answers it, or "gap".
   - `## Likely questions`: 8 to 12 questions, practical ones from the job's own work and behavioural ones from the posting. Each is a `### ` line, followed by bullets naming the real project or role to answer with and the points to hit (situation, what they did, the result, with their real numbers).
   - `## Gaps and how to talk about them`: each gap, with an honest answer: the nearest thing they have done and how they would close it. Never suggest claiming it.
   - `## Be ready to defend`: every line in what they sent that goes further than their profile states (start from the job's `claims`), and the plain facts behind it.
   - `## Questions to ask them`: 5 specific questions about this team and role.
5. Say the file and the three things to practise first.
