# Your data

Everything about you is in the `data/` folder next to the code. Git ignores it. Set `JOBHUNT_DATA` to keep it somewhere else.

```
data/
  jobhunt.db            the database (with jobhunt.db-wal and jobhunt.db-shm beside it while in use)
  master/               your master resume: resume.md, its PDF, template.txt
  applications/<id>/    one folder per job you tailored for: resume.md, cover-letter.md, the PDF, interview-prep.md, template.txt
  linkedin/             the CSV files of your LinkedIn data export, if you added it
  uploads/              the resume and LinkedIn PDF you gave during setup
  tmp/                  working files of AI runs
  backups/              before-update-<version>.db: a copy of the database made just before each one-press update
  trash/                deleted things, on systems without a Trash
```

**Back up:** Profile > Backup and export downloads, without stopping anything:

- a full backup (`jhunt-<date>.tar.gz`): the whole data folder except `trash/`, `tmp/` and `demo/`, with a consistent copy of the database in place of the live file. `npm run restore -- <file>` (`tools/restore.js`) puts it back: stop Jhunt first. The data folder you have is moved aside as `data.before-restore-<time>`, next to it, not deleted.
- your jobs as a CSV spreadsheet, one row per job
- your jobs, profile, documents and recent history as one JSON file
- the SQLite database itself, as one consistent file

Saved API keys are left out of every one of them (`snapshot()` in `store/db.js` deletes them from the copy). Stopping the dashboard and copying the folder works too.

**Before an update.** Pressing Update copies the database, the same way and also without saved API keys, to `backups/before-update-<version>.db`, named after the version it updates to. It is the database only: your resumes and other documents stay where they are, and an update does not touch them.

**Move to another computer:** copy the folder there, or restore a full backup. **Start again:** delete it; the next start shows setup.

## The database

One SQLite file. The tables are made by the numbered files in `store/migrations/`; a new version adds a file and existing data is kept.

| Table | Holds |
|---|---|
| `jobs` | One row per job: title, company, link, dates, status, fit, who scored it, source, location, salary, verdict, your notes, the posting's text, and lists for matches, gaps, claims, tips, keywords and changes. The people you are in touch with (`contacts`) and the day you last followed up (`followedUpAt`) are kept with it. Any other field a job carries is kept as it is in `extra`; two of them are `notFit`, the reason a job was set aside (below), and `links`, other addresses you confirmed for the job in the extension (its application form on the company's own site, say). |
| `seen` | A key for every job ever added or cleaned away, so a fetch never brings one back. |
| `history` | The History page: time, text, and the job it is about. The newest 500. |
| `profile_rows` | Your profile: ten sections of rows (details, summary, experience, projects, skills, education, achievements, search rules, saved answers, new facts). |
| `docs` | Longer texts: your search preferences, extra facts, the resume you first gave, and your LinkedIn profile text. |
| `settings` | Named settings: which AI agent and model, any API keys you saved for text-only answers (`aiKeys`, plain text), where setup has got to, the browser extension's pass (`extensionToken`), the word list and job categories for your field, your own job sites, sources you switched off, what the last fetch found per source, and the last clean-up (so it can be undone). |
| `queue` | Runs waiting their turn. |
| `ai_usage` | One row per AI run: what it did, which agent and model, how long, and tokens and cost when the agent reports them. The newest 1,000. |
| `snapshots` | Dated copies of outside data: your GitHub and npm numbers, your LinkedIn kit. |

**What the fetch filters on.** The same things LinkedIn and Indeed let you filter by, read from Profile, Search (and changeable in the Fetch new jobs dialog): words the title must and must not contain, the places a posting may name, remote or office work, the posting's age, and since December 2026 the level (intern, junior, senior, staff, lead, founding) the job type (fulltime, contract, parttime, internship) and a lowest yearly pay in US dollars. Pay drops only a posting that states a figure under it; one that states none, or another currency, is kept. Level is read from the title and job type from the title, an "Employment type" line or the start of the text. A posting that states no level or no type is kept, because most do not state them. The Fetch dialog also offers these filters as a ready search on LinkedIn and Indeed; `boardLinks` in `dashboard/index.html` documents the URL parameters each site takes.

**Jobs that are not for you are set aside, not shown.** The fetch drops a posting when its title, location or text rules you out: a place you cannot work from, or office or hybrid work when you search for remote work (Profile, Search). A job that got in anyway is moved out of Recommended into the **Not a fit** list when a read of the posting says so: the script check found a reason you cannot apply or found the posting closed, or AI scored the fit 3 or less. The reason is kept in `notFit` and shown on the job. A weak script score alone moves nothing. A later read that finds no reason puts the job back, and so can you; your own choice of status always wins. The rule is `aside()` in `store/jobs.js`, so the script check, the agent and the page all get it.

To look inside, any SQLite viewer opens `data/jobhunt.db`. To change something, use the dashboard or `node tools/jh.js`: they check what they are given.

## What is the same job

Two postings are the same job when their company and title match after removing case, punctuation, accents and suffixes such as Inc or LLC, or when their links match after removing the query string. `store/keys.js` makes those keys. `jobs.add` refuses a job whose key is already listed, and one whose key is in `seen` unless you named the job yourself.
