# Prepare an application

Prepare a tailored resume PDF and a cover letter for one job. The job is given with this command: a job `id`, a link, or a pasted job description.

Read `agent/rules.md` first and follow it. You prepare the files; the person submits the application themselves.

**The rule that matters most:** every phrase in the resume and cover letter must trace to a line in the context or the master resume. Never add a tool, number, mechanism, purpose, result or "so that" clause they do not state. A posting term where the person only has nearby experience is a gap: it goes in the job's `gaps`, never in the resume. Rewording is fine while it stays literally true. `docs.original` is an older copy: use it only for a detail the rest lacks, and where its numbers differ, the profile wins.

1. Run `node tools/jh.js context`. Find the job: by its id (`jh job <id>`), or in `jh jobs` by its link, or by company and title ignoring case, punctuation and suffixes such as Inc or LLC. If it is not listed (a new link or a pasted description), add it with `job-add --asked` using the fields in `agent/rules.md`; the answer gives its `id`, also when the job turned out to be listed already.
2. Get the job description. Use the job's saved `description` when it has one. Otherwise open the link, read the full posting and save its text as `description` with `job-update` (a pasted description is saved as given). If you cannot get the description at all, say so and stop.
3. Score and decide. If the job has no `fit`, or its `scoredBy` is `"keywords"` or `"rules"`, follow `agent/commands/score-job.md` for it now, using the saved description. Then stop, with the reason in the job's `verdict`, if the fit is 3 or less, or the posting excludes the person under "Where they can work". Say why in one line. Do not run `app-dir` before this point: a job you stop on gets no folder, no resume and no cover letter.
4. Run `node tools/jh.js app-dir <id>`. Every file below goes in the folder it prints, which already holds `resume.md` as an exact copy of the master resume.
5. Run `node tools/jh.js ats <id>`. It is a free script check, done before any writing: the posting's keywords, and under `masterResume` which of them the master resume already has (`have`) and lacks (`missing`). Start from it and do not redo its work. Correct the list into the 15 to 30 hard keywords an ATS would look for in this posting (tools, methods, qualifications, in the posting's own spelling), required ones first, whether or not the person has them: add any it missed, drop any that is not one. Each keyword is one to three words, a term a filter can match (`Kubernetes`, `event-driven architecture`), never a sentence or a requirement written out (`9+ years of experience` is not a keyword). The `missing` ones are where this resume needs work: note which of them their record supports.
6. Edit `resume.md`, changing only what this job needs:
   - Headline: the posting's job title, or the closest title that is true of the person. Never a specialism they have not worked in.
   - Summary: 3 or 4 sentences that lead with what this posting asks for most, in its words where they are true. No filler such as "passionate about" or "strong interest in".
   - Skills: keep the master's group names. Put the posting's terms first in each group and the most relevant groups first. Use the posting's spelling of a skill they have. Add a skill only if their profile lists it.
   - Experience and projects: put the most relevant bullets first, reword them with the posting's terms where true, and swap in a stronger bullet from the profile where it fits this job better. Keep every number exactly as the sources state it.
   - Keep the master's markdown exactly (`#` name, `##` section, `###` role, `####` sub-heading, `- ` bullet, `*italic line*`, `**bold**`): the PDF builder depends on it. Keep lines you do not change word for word, so the dashboard can show what changed. No tables, columns, images or special symbols.
   - Length: the master already fills its pages, so the resume must not grow. Cut one line for every line you add. Cut first the bullets that match no posting term, then the least relevant project, then the oldest work.
7. Check the keywords: search `resume.md` for each one, the `missing` ones from step 5 first. Add each missing keyword that their record supports, in skills or in a bullet where it is true. The rest are gaps; leave them out.
8. Build the PDF: `python3 tools/resume_pdf.py <folder>/resume.md <folder>/<Name>_Resume_<Company>.pdf`, with the person's name and the company in letters, digits and underscores. It prints the page count. If it fails or prints more than 2 pages, cut the least relevant line and rebuild until it prints 2 pages or fewer.
9. Write the cover letter to `cover-letter.md` in that folder, using only that `resume.md` and the job description, and the rules, tone and length in `agent/prompts/cover-letter-rules.md`. Plain paragraphs that can be pasted into a form: no heading or title line, no contact block, no markdown. Start with "Dear <Company> team," and end with the person's name.
10. Save on the job with `job-update`:
    - `status`: `"ready"`
    - `keywords`: the list from step 5
    - `changes`: one entry per meaningful change from the master, `{ "section": "Summary", "change": "what you changed, in plain words", "why": "the posting requirement it serves" }`, including what you cut and why
    - `claims`: one `{ "text": "...", "ok": false }` per line in the resume or cover letter worded more strongly than the record states. There should be few: if a line needs a claim to be true, rewrite it instead.
    - `tips`: up to 5 short, concrete suggestions for what they could still change in this resume for this job (name the section or bullet and what to do), each true to their profile.
11. Say the apply link, the files, the page count, the fit score, how many keywords the resume covers (for example 18 of 24), and the claims.
