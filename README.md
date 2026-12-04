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

[Website](https://shayanhussainsb.github.io/jhunt/) · [Quick start](#quick-start) · [Try the demo](#try-the-demo) · [How to use it](#how-to-use-it) · [Is it for you?](#is-jhunt-for-you) · [Questions](#questions-people-ask) · [Contributing](CONTRIBUTING.md)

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
| **Save to Jhunt** | A bookmark for LinkedIn, Indeed or any job page. It sends the one job you are reading to the dashboard. Nothing is crawled. |
| **Honest scoring** | A free script check reads each posting against your work. The AI score goes deeper: 1 to 10, with the gaps named. Jobs that are not for you are set aside with the reason. |
| **Tailored resumes** | Each one starts from your master resume and uses only facts from your profile. Every change is listed with its reason, and anything worded more strongly than your profile is flagged for you to confirm. |
| **Resume editor** | Live A4 preview, ten ATS-safe templates, the real PDF beside it, and a page-count check. |
| **Quick AI edits** | Shorter, Stronger, Fix wording, or a change you ask for, on any one piece of text. It adds no fact, and one click undoes it. |
| **Application kit** | The posting, your PDF, a cover letter and your saved form answers on one page, then a "Mark applied" button. |
| **Interview prep** | Likely questions with the real work to answer each one, an honest way to talk about each gap, and questions to ask them. |
| **Tracking** | Pipeline, history, and which sources and fit scores actually lead to interviews. |

<div align="center">
<img src="docs/images/jobs.png" alt="The Jobs page: postings ranked by fit, with filters and the reason for each score" width="440">
<img src="docs/images/resume.png" alt="The resume editor: sections on the left, a live A4 preview on the right" width="440">
</div>

One limit to know: the free fetch reads remote job boards only. On-site and local jobs come from the AI search, or from job pages you save with the bookmark.

## Requirements

| Tool | Needed for | Check |
|---|---|---|
| Node.js 22.13 or newer (24 recommended) | the dashboard and scripts | `node --version` |
| Python 3 with `reportlab` and `pypdf` | building resume PDFs, reading a PDF resume | `python3 -c "import reportlab, pypdf"` |
| Claude Code, Codex, Gemini CLI or Antigravity, signed in | setup, AI scoring, tailoring, interview prep, AI search | `claude --version`, `codex --version`, `gemini --version` or `agy --version` |
| GitHub CLI, signed in (optional) | counting your private work in your GitHub numbers | `gh auth status` |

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

### The browser extension

Jhunt comes with a browser extension that puts a **Save to Jhunt** button on the job you are reading, on LinkedIn, Indeed, Glassdoor, Wellfound and the common hiring systems. A panel at the right edge reads the posting and shows its fit, the gaps and how many of its keywords your resume already has, before you save anything. Then one press saves the job or starts a tailored resume. It works in Chrome, Edge, Brave, Arc and Firefox. The quickest way in is the **Extension** card in the dashboard's side bar: it sees which browser you are in and shows that browser's steps. By hand, in Chrome, Edge, Brave or Arc, it is already on your computer, in the `extension` folder:

1. Open `chrome://extensions` and switch on **Developer mode** (top right).
2. Press **Load unpacked** and choose the `extension` folder inside the Jhunt folder. 

Or let Jhunt do most of it: the **Extension** card in the dashboard's side bar has a **Set it up in** (your browser) button, which opens your browser's extensions page and the extension folder side by side. You switch on Developer mode and drag the folder in. (No step-free install exists outside the Chrome Web Store.)
3. Open a job. The Jhunt panel is at the right edge, and folds away to a small tab. On any other page, press the Jhunt icon in the toolbar.

In Firefox, run `npm run extension`, open `about:debugging#/runtime/this-firefox`, press **Load Temporary Add-on** and choose `dist/firefox/manifest.json`. Firefox keeps an add-on loaded this way until it restarts; a lasting install needs the add-on to be on Mozilla's add-on site. `npm run extension` also writes `dist/jhunt-chrome.zip` and `dist/jhunt-firefox.zip`, the files the two stores take.

**On the application form.** When a job has a tailored resume and you open its application form, the panel becomes an apply kit: it attaches the resume to the form's upload box, fills the box you clicked with your name, email or a link, holds the cover letter, and answers a form question from your saved answers or with your AI. It says which job it thinks the form is for and why (the job you came from, an address you used before, or its title and company), asks when it cannot tell, and never treats the form as a new job. It fills only what you press and never sends the form.

Jhunt must be running for it to save anything. The extension reads the job you open on the job sites it lists, and any other page only when you press its icon. What it reads goes to Jhunt on your own computer and nowhere else. Where a site hides the title or company from it, it asks you to type them. If you start Jhunt on another `PORT`, change the address at the top of `extension/background.js` and of `extension/content.js`, and in `extension/manifest.json`.

### Updating and backing up

Profile > Backup and export downloads a full backup, your jobs as a spreadsheet (CSV), everything as JSON, or the SQLite database. To put a full backup back, stop Jhunt and run `npm run restore -- path/to/jhunt-backup.tar.gz`; the data you had is moved aside, not deleted.

Once a day Jhunt reads the version number on GitHub and shows a bar on the dashboard when a newer one is out. Press **Update** on it: Jhunt checks its folder, lists what it will do, and waits for a second press. Then it copies your database to `data/backups`, moves the folder to the new version with git, installs packages if needed, checks that the new version starts, and restarts itself; the page comes back on its own. If a step fails, it goes back and keeps running. It updates only a folder made with `git clone`, on `main`, with no changes of yours in Jhunt's own files. Your data folder is left as it is.

Then the browser extension, when it was added from Jhunt's own `extension` folder, offers to update itself with one press. If that does not take, **Open extensions page** on the same bar opens your browser's extensions page, where you press reload on Jhunt.

To update by hand instead: stop Jhunt, run `git pull` and `npm install` in its folder, and start it again.

If `pip3` refuses with "externally managed environment" (Homebrew and Debian Pythons do), make a virtual environment first with `python3 -m venv .venv`, turn it on with `source .venv/bin/activate`, run the `pip3` line again, and start the dashboard from that same terminal.

The first time, setup takes three screens and about three minutes, most of it waiting:

1. **Add your resume.** Drop in a PDF, a markdown or text file, or paste the text. That is the one thing it needs from you. The AI agent is found and checked by itself. If the GitHub CLI is signed in, your account is offered already switched on. A LinkedIn profile saved as a PDF (on your profile: Resources, then Save to PDF) is optional.
2. **Build your profile.** One AI run. You watch it read what you gave, write your profile and master resume, and choose the job titles, word list and job sites for your field. It moves on by itself.
3. **Check and go.** Read what it wrote, correct the titles, places and kinds of work it proposed, and open your dashboard. The first fetch starts by itself.

You can stop setup at any point and come back: your place is kept.

## Try the demo

Want to look around before giving it your resume? The demo starts the dashboard with a made-up person and ten made-up jobs, in a folder of its own. It needs no AI agent and reads no job board.

```bash
npm run demo
```

Then open http://127.0.0.1:4748. Delete `data/demo` to start the demo again.

## How to use it

A normal week, in order:

1. **Find jobs.** Press **Fetch new jobs**, check the filters, and go. It takes a few seconds and also runs by itself every 24 hours while the server is running. Postings that rule you out (a place you cannot work from, or office work when you search for remote) are dropped, and one that a later read finds closed to you moves to the **Not a fit** list with the reason. The same dialog offers your filters as a ready search on LinkedIn and Indeed; bring a job back from there with the bookmark. For jobs the free boards do not carry, use **Search with AI** on the Jobs page.
2. **Pick the good ones.** A grey score is a keyword guess; the script check replaces it within a minute. Press **Score with AI** for an honest read of the full posting. 7 and up is strong; 5 or 6 is worth a try. Mark jobs you will not apply to as **Skipped**.
3. **Tailor.** Press **Tailor resume** on a job. In 5 to 12 minutes it opens in the editor, with what changed from your master and why, the keywords it covers, and any claims to confirm.
4. **Apply.** On the **Apply** tab: open the posting, download the PDF, copy the cover letter and your saved answers into their form, and submit it on their site. Then press **Mark applied**.
5. **Track.** When you hear back, change the job's status. An interview adds **Interview prep** to the job.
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
- **Back up:** copy the `data/` folder while the dashboard is stopped. **Start again:** delete it.
- **Keep it somewhere else:** move the folder and make `data` a link to it (`ln -s ~/jhunt-data data`), or set `JOBHUNT_DATA` to its path. Then deleting or re-cloning this folder cannot take your data with it.
- Nothing is sent anywhere except the job boards it reads, GitHub and npm (for your numbers, if you connect them), and the AI agent you run. If you add an API key for quicker text answers (AI page), it is kept in that same folder and sent only to its own provider.
- Deleting from the dashboard moves things to your Trash (macOS) or to `data/trash/` (elsewhere), never destroys them.

[docs/data.md](docs/data.md) describes every table and folder.

## Settings

- **Search rules** (Profile > Search, or the Fetch new jobs dialog): title words to keep and skip, the places you can work from, work type, levels, job types, lowest pay, companies to hide, sites that block your country, companies to watch, your UTC offset, oldest posting, lowest keyword score, jobs per fetch, and how often to fetch automatically (0 turns it off).
- **Sources** (Profile > Sources): switch job sites on or off, and see what each costs a job seeker.
- **Preferences** (Profile > Documents): what the AI search looks for.
- **AI** page: which agent does the work, which model each kind of task uses, optional API keys for quick text answers, and what each run took.
- **Template** (in the resume editor): ten single-column, real-text templates. Six use Georgia, Arial or Verdana; where a font is not installed (most Linux systems) the PDF uses Helvetica or Times and says so.
- **Keyboard:** press `?` in the dashboard for the shortcuts. `g` then `j` goes to Jobs, `/` searches, `j` and `k` step through jobs.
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
| The page says the server is not running | Start it with `npm start` and reload |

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

**What works without any AI?** Fetching and filtering jobs, the script check, tracking, the resume editor and the PDFs. Setup, the deeper score, tailoring and interview prep use the agent.

**Is it only for software jobs?** No. Setup reads your resume and picks titles, a word list and job sites for your field. The free fetch reads remote job boards only, so for local work use the AI search or the bookmark.

**Does it scrape LinkedIn or Indeed?** No. The bookmark saves the one job page you are reading, when you click it.

**Will an ATS read the resumes?** They are one column of real text in common fonts, with no tables, images or text boxes, which is what applicant tracking systems read reliably. There are ten templates.

**Is it an alternative to Teal or Huntr?** Yes, if you want a job tracker that is free and keeps your data on your own computer. Teal and Huntr are hosted services with paid plans. Jhunt is open source, runs locally and has no account.

**Does it work with Claude Code, Codex and Gemini CLI?** Yes. Jhunt starts whichever of Claude Code, Codex, Gemini CLI or Antigravity you choose on its AI page, and you can pick a different model for each kind of task.

The [website](https://shayanhussainsb.github.io/jhunt/) tells the same story in pictures, and has a small Jhunt you can try in the page.

## Documentation

No framework and one dependency (Express). Node's built-in SQLite, one HTML file for the page, and plain scripts.

```
dashboard/   the page: one HTML file, no build step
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
