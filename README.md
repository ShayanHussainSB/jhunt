<div align="center">

<img src="docs/images/logo.svg" alt="" width="72" height="72">

# Jhunt

**Your job hunt, run from your own computer.**

Jhunt is a free, open-source job search dashboard. It finds fresh jobs, scores each one honestly<br>
against what you have really done, tailors an ATS resume and cover letter for the ones worth it,<br>
and tracks every application. It never applies for you.

[![Tests](https://github.com/ShayanHussainSB/jhunt/actions/workflows/test.yml/badge.svg)](https://github.com/ShayanHussainSB/jhunt/actions/workflows/test.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Node 22.13 or newer](https://img.shields.io/badge/node-%E2%89%A5%2022.13-brightgreen.svg)
![One dependency](https://img.shields.io/badge/dependencies-1-informational.svg)

[Watch the trailer](docs/images/trailer.mp4) · [Website](https://shayanhussainsb.github.io/jhunt/) · [Quick start](#quick-start) · [Try the demo](#try-the-demo) · [How to use it](#how-to-use-it) · [Is it for you?](#is-jhunt-for-you) · [Questions](#questions-people-ask) · [Contributing](CONTRIBUTING.md)

<a href="docs/images/trailer.mp4"><img src="docs/images/trailer-poster.jpg" alt="Watch the Jhunt trailer: 76 seconds, with sound" width="900"></a>

<sub>▶ <a href="docs/images/trailer.mp4">Watch the 76-second trailer</a>: why Jhunt never applies for you, and what it does instead.</sub>

<img src="docs/images/overview.png" alt="The Jhunt overview page: what needs you today, your pipeline, and your top picks" width="900">

</div>

## Why Jhunt

- **It stays on your computer.** Your resume, your jobs and your history live in one folder, `data/`, that git never touches. There is no account, no server of ours and no tracking.
- **It uses the AI you already pay for.** The AI work is done by an agent program you already have, signed in to your own plan: Claude Code, Codex, Gemini CLI or Antigravity. No API key is needed.
- **It is honest.** Every word it writes about you comes from your own profile. It never invents experience, numbers, employers or dates, and it names the gaps instead of hiding them.
- **You stay in charge.** It prepares everything and submits nothing. You apply yourself, on the company's own site.
- **It works for any profession.** Setup reads your resume and chooses the job titles, word list and job sites for your field.

## What it does

| | |
|---|---|
| **Setup that reads your resume** | Give it a resume, and optionally your GitHub and LinkedIn. The AI writes your profile, a master resume and search settings, using only what those sources say. You check it before anything else happens. |
| **Free job fetch** | Pulls new postings from 9 public remote job boards and from the own boards of companies you watch (Ashby, Greenhouse or Lever). Filters by title, place, work type, level, job type and pay. No AI, no quota. |
| **Browser extension** | A panel on the job you are reading, on LinkedIn, Indeed, Glassdoor, Wellfound and the common hiring systems. It shows the fit, the gaps and an ATS keyword match, then saves the job and starts a tailored resume without leaving the page. It reads only the job you open. A Save to Jhunt bookmark still saves a job from any browser. |
| **Honest scoring** | A free script check reads each posting against your work. The AI score goes deeper: 1 to 10, with the gaps named. Jobs that are not for you are set aside with the reason. |
| **Tailored resumes** | Each one starts from your master resume and uses only facts from your profile. Every change is listed with its reason, and anything worded more strongly than your profile is flagged for you to confirm. |
| **Resume editor** | Live A4 preview, ten ATS-safe templates, the real PDF beside it, and a page-count check. |
| **ATS check** | Every resume shows how many of the posting's keywords it has, and which are missing, as you edit. On the Tips tab, one press rebuilds the PDF, reads it back the way an ATS does, and scores it out of 100 with what to fix first. No AI. |
| **Quick AI edits** | Shorter, Stronger, Fix wording, or a change you ask for, on any one piece of text. It adds no fact, and one click undoes it. |
| **Application kit** | The posting, your PDF, a cover letter and your saved form answers on one page, then a "Mark applied" button. On the company's form, the extension attaches the PDF, fills the box you clicked and answers a form question. It never sends the form. |
| **Interview prep** | Likely questions with the real work to answer each one, an honest way to talk about each gap, and questions to ask them. |
| **Tracking** | A list or a board with one column per stage, the people you are in touch with at each company, a follow-up message a week after you apply, history, and which sources and fit scores actually lead to interviews. |
| **Backup and updates** | A full backup you can put back, your jobs as a spreadsheet, and one-press updates that copy your database first. |

<div align="center">
<img src="docs/images/jobs.png" alt="The Jobs page: postings ranked by fit, with filters and the reason for each score" width="440">
<img src="docs/images/resume.png" alt="The resume editor: sections on the left, a live A4 preview on the right" width="440">
</div>

One limit to know: the free fetch reads remote job boards only. On-site and local jobs come from the AI search, or from job pages you save with the extension or the bookmark.

## Requirements

| Tool | Needed for | Check |
|---|---|---|
| Node.js 22.13 or newer (24 recommended) | the dashboard and scripts | `node --version` |
| Python 3 with `reportlab` and `pypdf` | building resume PDFs, reading a PDF resume | `python3 -c "import reportlab, pypdf"` |
| Claude Code, Codex, Gemini CLI or Antigravity, signed in | setup, AI scoring, tailoring, interview prep, AI search | `claude --version`, `codex --version`, `gemini --version` or `agy --version` |
| GitHub CLI, signed in (optional) | counting your private work in your GitHub numbers | `gh auth status` |
| Chrome, Edge, Brave, Arc or Firefox (optional) | the browser extension | |

macOS and Linux. Windows is untested.

## Quick start

```bash
git clone https://github.com/ShayanHussainSB/jhunt.git
cd jhunt
npm install
pip3 install -r requirements.txt
npm start
```

Then open http://127.0.0.1:4747. The dashboard only listens on your own computer.

If `pip3` refuses with "externally managed environment" (Homebrew and Debian Pythons do), make a virtual environment first with `python3 -m venv .venv`, turn it on with `source .venv/bin/activate`, run the `pip3` line again, and start the dashboard from that same terminal.

### The first time

Setup takes three screens and about three minutes, most of it waiting:

1. **Add your resume.** Drop in a PDF, a markdown or text file, or paste the text. That is the one thing it needs from you. The AI agent is found and checked by itself. If the GitHub CLI is signed in, your account is offered already switched on. A LinkedIn profile saved as a PDF (on your profile: Resources, then Save to PDF) is optional.
2. **Build your profile.** One AI run. You watch it read what you gave, write your profile and master resume, and choose the job titles, word list and job sites for your field. It moves on by itself.
3. **Check and go.** Read what it wrote, correct the titles, places and kinds of work it proposed, and open your dashboard. The first fetch starts by itself.

You can stop setup at any point and come back: your place is kept.

### The browser extension

Jhunt comes with a browser extension for Chrome, Edge, Brave, Arc and Firefox. Open a job on LinkedIn, Indeed, Glassdoor, Wellfound or one of the common hiring systems, and a panel at the bottom right reads the posting. It shows the fit, what you have, the gaps and how many of the posting's keywords your resume already has, before you save anything. Then **Save to Jhunt** adds the job and **Tailor resume** starts a resume for it. On any other page, press the Jhunt icon in the toolbar.

It is not on the Chrome Web Store or Firefox Add-ons. You add it from the Jhunt folder, and the dashboard walks you through it:

1. With Jhunt running, open the dashboard in the browser you want the extension in.
2. Press **Extension** in the side bar. It sees which browser you are in and shows that browser's steps.
3. Press **Set it up in** (your browser). On macOS and Linux this opens the browser's extensions page and the extension's folder side by side.
4. In Chrome, Edge, Brave or Arc, switch on **Developer mode** (top right), then drag the `extension` folder onto the page, or press **Load unpacked** and choose it. In Firefox, press **Load Temporary Add-on** and choose the `manifest.json` it shows you.
5. The card turns to **Connected** by itself. Open a job: the panel is at the right edge, and folds away to a small tab.

By hand, in Chrome, Edge, Brave or Arc: open `chrome://extensions` (`edge://extensions` in Edge, `brave://extensions` in Brave), switch on Developer mode, press Load unpacked and choose the `extension` folder inside the Jhunt folder. In Firefox: run `npm run extension`, open `about:debugging#/runtime/this-firefox`, press Load Temporary Add-on and choose `dist/firefox/manifest.json`. Firefox keeps an add-on loaded this way until it restarts, because it is not signed by Mozilla; after a restart, load it again.

Add it from the Jhunt folder when you can: only that copy can update itself with one press. Each [release](https://github.com/ShayanHussainSB/jhunt/releases) also carries the extension as `jhunt-chrome-<version>.zip` (for Chrome, Edge, Brave and Arc) and `jhunt-firefox-<version>.zip`, and `npm run extension` builds the same files into `dist/`. A copy added from a zip has to be removed and added again for each new version.

**On the application form.** The panel says which of your jobs the form is for: an address you filled it from before, the posting on the same page, the job you picked on the last step, the job you came from, or its title and company. A guess says it is one, and **Change** opens all your jobs with a search box, so you can always pick the right one. Then **Fill this form** fills it in one press: your details (first and last name, email, phone, links), the resume in the upload box, the cover letter, and the form's own questions, from your saved answers first and the rest in one call to your AI. Boxes you already filled, tick boxes and anything it cannot answer are left for you, in a list that takes you to each one. Under it, **Questions on this form** lists every question the form asks and what its box holds now: **Answer** has your AI answer one, **Rewrite** asks for a different answer, and one button answers all the empty ones. It never sends the form. It marks the job applied when you say so, and offers to when the page says the application went through. The toolbar button, or Alt+Shift+J, shows the panel on any page, including a company's own careers site.

Jhunt must be running for it to save anything. The extension reads the job you open on the job sites it lists, and any other page only when you press its icon. What it reads goes to Jhunt on your own computer and nowhere else. Where a site hides the title or company from it, it asks you to type them. If you start Jhunt on another `PORT`, change the address at the top of `extension/background.js` and of `extension/content.js`, and in `extension/manifest.json`.

## Try the demo

Want to look around before giving it your resume? The demo starts the dashboard with a made-up person and ten made-up jobs, in a folder of its own. It needs no AI agent and reads no job board.

```bash
npm run demo
```

Then open http://127.0.0.1:4748. Delete `data/demo` to start the demo again.

## How to use it

A normal week, in order:

1. **Find jobs.** Press **Fetch new jobs**, check the filters, and go. It takes a few seconds and also runs by itself every 24 hours while the server is running. Postings that rule you out (a place you cannot work from, or office work when you search for remote) are dropped, and one that a later read finds closed to you moves to the **Not a fit** list with the reason. The same dialog offers your filters as a ready search on LinkedIn and Indeed; save a job from there with the extension or the bookmark. For jobs the free boards do not carry, use **Search with AI** on the Jobs page.
2. **Pick the good ones.** Jobs opens on **Recommended**, the jobs to act on. A grey score is a keyword guess; the script check replaces it within a minute. Press **Score with AI** for an honest read of the full posting. 7 and up is strong; 5 or 6 is worth a try. Mark jobs you will not apply to as **Skipped**.
3. **Tailor.** Press **Tailor resume** on a job. In 5 to 12 minutes it opens in the editor, with what changed from your master and why, the keywords it covers, and any claims to confirm, and the job moves to **Ready to apply**. If the AI scores the fit 3 or less, it makes no resume: the job moves to **Not a fit** and its page says why. The **Tips** tab has the ATS keyword match and, one press away, the full ATS check.
4. **Apply.** On the **Apply** tab: open the posting, download the PDF, copy the cover letter and your saved answers into their form, and submit it on their site. With the extension, the panel on the form attaches the PDF and fills boxes for you. Then press **Mark applied**.
5. **Track.** When you hear back, change the job's status, or drag its card on the board (**Board** on the Jobs page). Add the recruiter or hiring manager under the job. A week after you apply, and a week after each follow-up, Jhunt offers a short follow-up message written to them by name. An interview adds **Interview prep** to the job.
6. **Keep your profile current.** Add new work, numbers and answers on **Profile**; every score and resume after that uses them.
7. **Tidy up.** **Clean up** on the Jobs page removes stale postings and closed jobs. Jobs you applied to are never removed, and one clean-up can be undone.

### From the agent instead of the dashboard

Open Claude Code in this folder and say what you want; `CLAUDE.md` maps it to the right workflow.

| Say | Or run | What happens |
|---|---|---|
| "find jobs" | `/find-jobs` | AI search across job sites, scored and added to your list |
| "score <job id>" | `/score-job <id>` | One posting read in full and scored |
| "apply to <company>" | `/apply <id or link>` | Tailored resume, PDF, cover letter, change notes |
| "shorten the summary on my <company> resume" | `/revise-resume` | One requested change to a resume |
| "prepare me for the <company> interview" | `/interview-prep <id>` | Interview notes for that job |

## Commands

| Command | What it does |
|---|---|
| `npm start` | Start the dashboard on http://127.0.0.1:4747 |
| `npm run demo` | Start the dashboard on made-up data, on http://127.0.0.1:4748 |
| `npm test` | Run the tests |
| `npm run fetch` | Fetch new jobs without the dashboard (`npm run fetch:dry` shows what would be added) |
| `npm run score` | Run the free script check on jobs that only have a keyword guess |
| `npm run github` | Re-read your GitHub and npm numbers |
| `npm run jh` | The tool agents use to read and save data; with no arguments it lists its commands |
| `npm run pdf -- <resume.md> <out.pdf> [template]` | Build a resume PDF |
| `npm run restore -- <backup.tar.gz>` | Put a full backup back as your data folder (stop Jhunt first) |
| `npm run extension` | Build the browser extension for Chrome and for Firefox into `dist/`, as folders and zips |

## How the AI stays honest

- Everything it writes about you comes from your profile, your notes and your master resume. It never invents experience, numbers, employers or dates.
- A skill you only have nearby experience in is listed as a gap, never put on a resume.
- Anything worded more strongly than your profile goes into **Confirm before sending**, and **Mark applied** warns you while any of it is unconfirmed.
- Numbers from GitHub and npm are quoted with the month they were read. Private repositories owned by an employer or client are never named.
- It never submits an application, sends a message or creates an account.
- It saves job data through one tool that has no delete command and checks everything it is given. With Claude Code it can write files only inside your data folder, never to the code.

[docs/resumes.md](docs/resumes.md) has the full rules.

## Your data

- Everything personal is in `data/`: one SQLite database (jobs, profile, history, settings) and your documents (master resume, tailored resumes, cover letters, PDFs). Git ignores the whole folder.
- **Back up:** Profile > Backup and export downloads a full backup, your jobs as a spreadsheet (CSV), your jobs, profile and history as JSON, or the SQLite database. A saved API key is never in a download. Copying the `data/` folder while the dashboard is stopped works too.
- **Restore:** stop Jhunt and run `npm run restore -- path/to/jhunt-<date>.tar.gz`. The data folder you had is moved aside, next to it, not deleted.
- **Start again:** delete the folder.
- **Keep it somewhere else:** move the folder and make `data` a link to it (`ln -s ~/jhunt-data data`), or set `JOBHUNT_DATA` to its path. Then deleting or re-cloning this folder cannot take your data with it.
- Nothing is sent anywhere except the job boards it reads, GitHub and npm (for your numbers, if you connect them), and the AI agent you run. Once a day it also reads Jhunt's version number from GitHub, a plain download of one public file. If you add an API key for quicker text answers (AI page), it is kept in that same folder and sent only to its own provider.
- Deleting from the dashboard moves things to your Trash (macOS) or to `data/trash/` (elsewhere), never destroys them.

[docs/data.md](docs/data.md) describes every table and folder.

## Updating

Once a day Jhunt reads the version number on GitHub and shows a bar on the dashboard when a newer one is out, with a link to what changed. Nothing is downloaded until you press **Update** on it. Jhunt then checks its folder and lists what it will do, and waits for a second press of **Update**. Then it:

1. copies your database to `data/backups/before-update-<version>.db`,
2. moves the folder forward to the new version with git (fast-forward only),
3. installs packages if the package list changed,
4. starts the new version once on an empty test folder, to check that it works,
5. restarts Jhunt. The page comes back by itself.

If a step fails, the folder goes back to where it was and Jhunt keeps running. Jhunt refuses to update, and says why, when its folder was not made with `git clone`, is not on `main`, has changes that are not committed, or has commits GitHub does not have, and while a run is going or waiting. Your data folder is not touched, apart from the backup copy.

The restart works because `npm start` runs two processes: the server, and a small one that keeps it going in the same terminal and starts it again after an update. Ctrl+C stops both.

Then the browser extension. If you added it from Jhunt's own folder, the dashboard and the panel offer **Reload extension**, one press that loads the newer files (the page reloads too). A copy added from a zip says it must be added again. Either way the bar has **Open extensions page**, which opens that page in your browser, or copies its address where Jhunt cannot open it.

To update by hand instead: stop Jhunt, run `git pull` and `npm install` in its folder, and start it again.

## Settings

- **Search rules** (Profile > Search, or the Fetch new jobs dialog): title words to keep and skip, the places you can work from, work type, levels, job types, lowest pay, companies to hide, sites that block your country, companies to watch, your UTC offset, oldest posting, lowest keyword score, jobs per fetch, and how often to fetch automatically (0 turns it off).
- **Sources** (Profile > Sources): switch job sites on or off, and see what each costs a job seeker.
- **Preferences** (Profile > Documents): what the AI search looks for.
- **AI** page: which agent does the work, which model each kind of task uses, optional API keys for quick text answers, and what each run took.
- **Template** (in the resume editor): ten single-column, real-text templates. Six use Georgia, Arial or Verdana; where a font is not installed (most Linux systems) the PDF uses Helvetica or Times and says so.
- **Keyboard:** press `?` in the dashboard for the shortcuts. `g` then a letter goes to a page (`g j` is Jobs), `/` searches, `f` fetches. On Jobs, `j` and `k` step through the jobs, Enter opens one, `b` switches list and board, and 1 to 7 pick a list.
- **Environment:** `PORT` changes the port. `AUTO_FETCH=0` turns the automatic fetch off for that run. `UPDATE_CHECK=0` turns the daily look for a newer version off. `JOBHUNT_DATA` puts the data folder somewhere else. `JOBHUNT_TRASH` chooses where deleted things go.

## Troubleshooting

| Problem | Fix |
|---|---|
| Setup says the agent's sign-in has expired | Run `claude` (then `/login`), `codex login`, `gemini` or `agy` in Terminal, then press the button again |
| "We could not read text from that file" | The PDF is a scan. Paste your resume as text instead |
| Reading a PDF fails, or the PDF could not be built | `pip3 install -r requirements.txt` |
| The dashboard will not start: port in use | Another copy is running. Close it, or `PORT=4848 npm start` |
| GitHub numbers say "public data only" | `gh auth login` with your account, then Refresh numbers on Profile > GitHub |
| A fetch adds nothing | Loosen the title words or places in the Fetch new jobs dialog, or raise "Posted within". For work that is rarely remote, use Search with AI |
| The page says the server is not running | Start it with `npm start`. The page picks up by itself when the server is back |
| The extension's panel says Jhunt is not running | The extension talks only to Jhunt on your computer. Start it with `npm start` |
| The extension asks to be added again | It was added from a zip. Remove it on your extensions page and add the new one, or add the `extension` folder instead, which updates itself |
| Update says Jhunt cannot update itself here | The message names the reason. Fix that and press Update again, or update by hand (`git pull`, `npm install`, then start Jhunt again) |

## Is Jhunt for you?

There are good free tools for a job search, and they make different choices. An honest map:

| If you want | Look at | How Jhunt differs |
|---|---|---|
| A bot that applies to hundreds of jobs while you sleep | [AIHawk](https://github.com/feder-cr/Jobs_Applier_AI_Agent) | Jhunt never applies for you. It helps you send fewer, better applications, and you press submit yourself. |
| An agent toolkit you drive from the terminal | [career-ops](https://github.com/career-ops-hq/career-ops), [ai-job-search](https://github.com/ai-job-search-dev/ai-job-search) | Both are far more widely used than Jhunt. Jhunt puts a dashboard on the same kind of agent, and its fetch and first score use no AI at all. |
| A self-hosted app you run with Docker | [Dossier](https://github.com/AienTech/dossier), [JobOps](https://github.com/DaKheera47/job-ops), [JobSync](https://github.com/Gsync/jobsync) | Jhunt needs no containers and no database server: Node, Python, and one folder of data. |
| Only a resume builder | [Reactive Resume](https://github.com/reactive-resume/reactive-resume), [Resume Matcher](https://github.com/srbhr/Resume-Matcher) | Jhunt's editor is simpler, and it sits inside the whole search: finding, scoring, tailoring and tracking. |
| A hosted tracker with a company behind it | Teal, Huntr | Those keep your data on their servers and charge for the full product. Jhunt is free, and your data stays on your computer. |

Choose Jhunt if you want one calm place for the whole search, on your own machine, with an AI that is not allowed to make things up about you.

## Questions people ask

**Is it really free?** Yes. The code is MIT licensed and there is nothing to buy. The AI work runs through an agent program on your own plan, and the job fetch and the first score use no AI.

**Does it apply to jobs for me?** No, and it never will. It prepares the resume, the cover letter and your answers; you apply on the company's site.

**Does my resume leave my computer?** Nothing is sent to us, because there is no "us" to send it to. When you ask for AI work, the agent you chose sends what it reads to its own provider, as it does for everything else you use it for.

**Do I need an API key?** No. It uses Claude Code, Codex, Gemini CLI or Antigravity, signed in the way you already use them. A key is optional, for quicker text answers.

**What works without any AI?** Fetching and filtering jobs, the script check, the extension's fit and keyword reading, the ATS check, tracking, the resume editor and the PDFs. Setup, the deeper score, tailoring and interview prep use the agent.

**Is it only for software jobs?** No. Setup reads your resume and picks titles, a word list and job sites for your field. The free fetch reads remote job boards only, so for local work use the AI search, or save jobs you find with the extension.

**Does it scrape LinkedIn or Indeed?** No. The extension reads only the one job you open, in your own browser, and sends it to Jhunt on your computer. The bookmark saves the one job page you are reading, when you click it. Nothing is crawled.

**Will an ATS read the resumes?** They are one column of real text in common fonts, with no tables, images or text boxes, which is what applicant tracking systems read reliably. There are ten templates.

**Is it an alternative to Teal or Huntr?** Yes, if you want a job tracker that is free and keeps your data on your own computer. Teal and Huntr are hosted services with paid plans. Jhunt is open source, runs locally and has no account.

**Does it work with Claude Code, Codex and Gemini CLI?** Yes. Jhunt starts whichever of Claude Code, Codex, Gemini CLI or Antigravity you choose on its AI page, and you can pick a different model for each kind of task.

The [website](https://shayanhussainsb.github.io/jhunt/) tells the same story in pictures, and has a small Jhunt you can try in the page.

## Documentation

No framework and one dependency (Express). Node's built-in SQLite, one HTML file for the page, and plain scripts.

```
dashboard/   the page: one HTML file, no build step
extension/   the browser extension: the panel on job pages and application forms
server/      the local web server: routes and services
store/       the storage layer: the only code that runs SQL
tools/       scripts that run without AI (fetch, score, PDF) and jh, the tool agents use
agent/       what the AI is told: rules, commands and prompts, in markdown
test/        the tests, on made-up people and made-up agents
docs/        how it is built, and the landing page (index.html, story.js, scene.js)
```

- [docs/architecture.md](docs/architecture.md): the parts and how a button press becomes an AI run
- [docs/data.md](docs/data.md): the database and the data folder
- [docs/agents.md](docs/agents.md): how the AI is connected, what it may do, adding another agent
- [docs/resumes.md](docs/resumes.md): the master resume, tailoring and the honesty rules

## Contributing

Bug reports, ideas and pull requests are welcome. Questions and show-and-tell go in [Discussions](https://github.com/ShayanHussainSB/jhunt/discussions). [CONTRIBUTING.md](CONTRIBUTING.md) explains how to run the code and the few rules of the house, and the [code of conduct](CODE_OF_CONDUCT.md) says how we treat each other. To report a security problem privately, see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE). Use it, change it, share it.

The Inter font in `extension/fonts` is by The Inter Project Authors, under the SIL Open Font License 1.1; its licence is in that folder.
