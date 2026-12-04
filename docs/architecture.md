# How it is built

Jhunt is a small local web app. One Node process serves one HTML page, keeps everything in one SQLite file, and starts an AI agent program on your computer when a button needs one. There is no build step, no framework, and one npm dependency (Express).

## The parts

```
server/
  index.js            the Express app: local-only guard, setup gate, routes, error handling. Run directly, it starts
                      the app as a child process and starts it again after Jhunt has updated itself
  routes/             one file per area: state, onboarding, jobs, applications, profile, runs, linkedin, cleanup,
                      backup (exports), extension (its setup, and what it may ask for on a form)
  services/           agents (the AI CLIs), runner (the run queue), onboarding, prompts, pdf, linkedin, cleanup,
                      apis (optional API keys for text-only answers), assist (quick edits of one text box),
                      extension (who it is and what it may ask), link (reads a pasted job link),
                      update (is a newer version out, and updating this copy when you press Update)
  lib.js              small helpers the routes share
store/                the storage layer: the only code that runs SQL
  db.js               opens data/jobhunt.db, applies migrations
  migrations/         numbered .sql files
  jobs.js profile.js kv.js log.js files.js keys.js
dashboard/index.html  the whole page: markup, styles and script in one file
extension/            the browser extension: the panel on a job page and on an application form (content.js),
                      the page reader shared with the bookmark (grab.js), the only part that talks to the
                      server (background.js), the script that runs on the dashboard itself (dash.js), and the
                      font both it and the dashboard use (fonts/)
tools/
  jh.js               how an AI agent reads and saves data
  fetch_jobs.js       the free job fetch (no AI)
  score_jobs.js       the free script check (no AI)
  build_extension.js  the browser extension built per browser, from extension/, into dist/ (a folder and a zip each)
  ats.js              ATS keywords read from a posting, and a resume's match against them (no AI)
  restore.js          puts a full backup back as the data folder (npm run restore)
  github_sync.js      GitHub and npm numbers (no AI)
  resume_pdf.py       markdown resume to PDF
  pdf_text.py         PDF to text (a resume, a LinkedIn profile)
  demo.js             a made-up person and jobs to try the dashboard with (npm run demo)
agent/
  rules.md            the rules every AI run follows
  commands/           one file per job the AI does: find-jobs, apply, score-job, interview-prep, revise-resume, onboard
  prompts/            cover-letter and job-search rules
data/                 yours, never committed: the database and your documents
test/                 node:test files
```

## One rule holds it together

**Only `store/` runs SQL.** The server, the scripts in `tools/` and the agent tool `jh` all read and write through the same storage layer, so there is one place where a job is checked, one place that refuses a duplicate, and one schema. The database is opened in WAL mode with a 5-second wait on a busy writer, so the server, a running fetch and an agent calling `jh` can all write at once.

## How the page talks to the server

The page asks for everything at once with `GET /api/state` and draws itself from the answer. It sends changes as `POST /api/...` and asks for the state again. While a run is going it asks every 2 seconds, which is how progress appears; otherwise once a minute. It redraws only when something on the page changed, and never while you type in a box. There are no websockets and no client-side store.

The server only listens on `127.0.0.1`, refuses requests whose `Host` is not its own address (which stops DNS rebinding), and refuses a request that comes from another website. The page is served with a content security policy that lets it load nothing from, and send nothing to, any other server. The one exception to "no other website" is the browser extension, below.

## How a button press becomes an AI run

1. You press **Tailor resume**. The page posts `{ action: 'apply', arg: <job id> }` to `/api/run`.
2. `routes/runs.js` checks it. Scoring and interview prep accept plain job ids only, so free text can never reach an agent's prompt by that route.
3. `services/runner.js` starts it, or puts it in the queue if something is running. One run at a time. The queue is a table, so a restart does not lose it. A run still going after an hour is stopped.
4. The runner starts the agent program as a child process, for example `claude -p "Read agent/commands/apply.md and follow it exactly. The job: <id>" --allowedTools ...`. The prompt is short on purpose: the steps are in the command file.
5. The agent reads `agent/rules.md` and the command file, runs `node tools/jh.js context` to learn who you are, does the work, saves job data with `jh`, and writes documents into the job's folder under `data/applications/`.
6. The runner reads the agent's output line by line for the progress line on the page, records the model, time, tokens and cost, writes one line to the history, and starts the next run in the queue.

Fetch, the script check and the GitHub refresh go through the same queue, but they just run `node tools/<script>.js`.

Stopping the server stops the run it started. While Jhunt updates itself the runner is held (`runner.hold`): nothing new starts, and what is asked for waits in the queue, which outlives the restart.

## The browser extension

The extension in `extension/` is the only thing besides the page that may talk to the server. `background.js` makes every request; the panel (`content.js`) asks it by message. It talks to `http://127.0.0.1:4747` and nowhere else.

`server/services/extension.js` decides what it may ask for. A request from another origin is let in only when it comes from the extension and asks for one of these:

- on a job page: `/api/addjob` (save it), `/api/lookup` (is it listed), `/api/insight` (the script check's fit, gaps and ATS keyword match, with nothing stored), `/api/run` (only to tailor a resume for a job already listed: `routes/runs.js` refuses any other run)
- on an application form: `/api/ext/kit` (one job's resume, cover letter and your details), `/api/ext/jobs` (your open jobs, to pick from), `/api/ext/link` (remember this address is that job's), `/api/answer` (answer a form question), `/api/ext/applied` (mark it applied), and `GET` of one job's resume PDF under `/files/`
- `/api/ext/version`, below

It cannot read or change your profile or your other jobs. The extension is known by its address: the Chrome copy has a fixed one, set by the key in its manifest. Firefox gives an extension a new address on every computer, so there the extension carries a pass instead. `dash.js`, which runs only on the dashboard, fetches the pass from `/api/extension/pair` and hands it over; it also leaves a mark on the page, which is how the dashboard knows the extension is in this browser. The Update routes are not on the list.

**Keeping itself up to date.** When the extension starts, it takes a fingerprint of its own files as the browser loaded them. `/api/ext/version` answers with the fingerprint of the same files on disk now (for Firefox, `dist/firefox` is rebuilt first). When they differ, the panel and the dashboard offer one press that calls `chrome.runtime.reload()`, which loads the files from the folder the extension was added from. No code comes from the server. If a reload was already tried for those files and the fingerprint still differs, the copy came from a download, and it says it must be added again.

`routes/extension.js` also has the setup button: `POST /api/extension/setup` opens the browser's extensions page and the extension folder with the operating system's own commands (macOS and Linux), from a fixed list of browsers.

## Updating itself

`npm start` runs `server/index.js`, which starts the real server as a child process (with `JHUNT_SUPERVISED=1`) and does nothing else. When the child exits with code 75 (`RESTART` in `services/update.js`), it starts it again; any other exit ends both. Ctrl+C reaches both.

The Update button makes two requests, both in `routes/state.js`, and the server turns away either one when it comes from the extension or another website:

1. `POST /api/update/plan` runs `update.plan()`: it checks that the folder is a git clone on `main`, following a branch on GitHub, with no uncommitted changes (npm's own rewrite of `package-lock.json` aside) and no commits of its own, then runs `git fetch` and says what would change. It changes no file. It refuses while a run is going or waiting.
2. `POST /api/update/apply` with the commit the plan showed. It holds the runner, copies the database to `data/backups/before-update-<version>.db`, and runs `update.apply()`: `git merge --ff-only`, `npm install` if `package.json` or `package-lock.json` changed, and a trial start of the new code on a free port with an empty data folder. If any step fails, `git reset --hard` takes the folder back and the running server, which still has the old code in memory, carries on. If all pass, the server answers and exits with 75, and the parent starts the new version. The page reloads when the server answers with the new version.

Once a day `update.watch()` reads `package.json` on the main branch on GitHub and compares versions; that is all `UPDATE_CHECK=0` turns off.

## Why documents are files

Jobs, the profile, history, settings, the queue and AI usage are rows. Resumes, cover letters, interview notes and PDFs are files, in `data/master/` and `data/applications/<job id>/`. Three things work on those documents and all three work on files: the editor in the page, the Python PDF builder, and the agent. Putting them in the database would mean exporting and importing around every edit. A resume's chosen template is a `template.txt` beside it for the same reason: the PDF builder reads it there.

## Setup

Until a profile exists, `server/index.js` answers every dashboard action with `409 Finish setting up first.` Only the setup routes, the AI settings, Stop, and saving the profile are open. `services/onboarding.js` keeps which steps are done in the settings table, so setup can be left and resumed. The server still tracks each step (AI, resume, GitHub, LinkedIn, build, check, confirm); the page folds them into three screens and answers the optional ones itself, so a person is asked only for what cannot be worked out. The build step is an ordinary agent run of `agent/commands/onboard.md`; it counts as done only when the run ended well and a profile is really there.

## Tests

`npm test` runs everything in `test/` with Node's own test runner. Each test file makes a throwaway data folder, so tests never touch your data. Agent behaviour is tested with made-up agents (small `node -e` programs), so no test spends AI quota or reaches a job board.
