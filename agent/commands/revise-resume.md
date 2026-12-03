# Change a resume

Make one requested change to a resume and rebuild its PDF. Given with this command: a folder (the master resume's, or one job's), a job id or "none", and the requested change.

Read `agent/rules.md` first and follow it.

1. Run `node tools/jh.js context`. Read `<folder>/resume.md`, and for a tailored resume the job with `node tools/jh.js job <id>`.
2. Edit only `<folder>/resume.md`, and only as far as the request needs. Keep its markdown structure exactly (`#`, `##`, `###`, `####`, `- ` bullets, `*italic line*`, `**bold**`): the PDF builder depends on it. Leave `resume.prev.md` alone.
3. Use only facts found in the context or the resume itself. If the request asks for something that is not true of the person according to those, do not add it; say so instead.
4. Rebuild the PDF: find the `.pdf` in that folder and run `python3 tools/resume_pdf.py <folder>/resume.md <folder>/<that file>`. It must stay at 2 pages or fewer; trim the least relevant content if needed.
5. For a tailored resume only (the job id is not "none"), save with `job-update`: `changes`, which is the job's existing list plus one entry per change, `{ "section": "...", "change": "...", "why": "You asked: <the request, shortened>" }`; and, if you worded anything more strongly than the record states, `claims`, which is the existing list plus `{ "text": "...", "ok": false }` for it.
6. Say in two or three lines exactly what you changed.
