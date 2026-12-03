# Jhunt

A personal job-search workspace that runs on the owner's own computer. `README.md` explains setup and daily use; `docs/` explains how it is built.

- Dashboard: `npm start`, then http://127.0.0.1:4747. Its buttons run the commands below through an agent CLI. Tests: `npm test`.
- Everything about the person and their jobs is in a local database under `data/` (never committed). Read and write it only with `node tools/jh.js` (run it with no arguments to see the commands). Never open or edit `data/jobhunt.db`.
- `agent/rules.md` holds the rules for every run. Read it first.
- `npm run fetch` adds fresh jobs from public feeds with no AI (keyword score only, `scoredBy: "keywords"`); `node tools/score_jobs.js [ids]` gives a free script score with no AI (`scoredBy: "rules"`); `agent/commands/score-job.md` gives one job a full AI score.
- The master resume is `data/master/resume.md`. Tailored resumes start from a copy of it, in the folder `node tools/jh.js app-dir <id>` prints.
- "find jobs" / "look for jobs" → follow `agent/commands/find-jobs.md`
- "apply to X" / "make my resume for X" → follow `agent/commands/apply.md`
- "prepare me for the X interview" → follow `agent/commands/interview-prep.md`
- "I applied / got an interview / got rejected" → set that job's `status` with `node tools/jh.js job-update` (for an interview, also set `interviewAt` to today if it is not set)

Rules:
- Facts about the person come only from `node tools/jh.js context` and their master resume. Never invent experience, metrics, employers or dates. Score fit honestly and name the gaps. Never name a private employer or client repository on a resume.
- Never submit an application, send a message or create an account. The person applies themselves.
- Resume PDFs are built only with `tools/resume_pdf.py` (needs `reportlab`).
- Do not read or change `archive/`.
- When changing the code: only the files in `store/` run SQL; keep `npm test` passing; no personal details in any tracked file.
