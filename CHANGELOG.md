# Changelog

What changed in each release, newest first. Versions follow [semantic versioning](https://semver.org).

## Unreleased

- The extension's panel, rethought for application forms. **Fill this form** fills the whole form in one press: your details, the resume, the cover letter, and the form's questions (text boxes, drop-downs and radio buttons), from your saved answers and then one call to your AI for the rest. What it could not fill is listed, and each item takes you to its box. Boxes you filled yourself, tick boxes and the site's own search box are left alone, and it never sends the form.
- The "reload the extension" bar: its Reload button works after the extension has reloaded once without the page (it did nothing until the page was reloaded), the side bar shows Connected again by itself, and "Add it again" names the folder to add and no longer blames a download when the copy came from another folder. The extension reads its own files as the browser starts, and the server rebuilds Firefox's copy only when the source has changed (it rebuilt it at every check).
- Questions on this form: the panel lists every question the form asks, with what its box holds now. Answer has your AI answer one, Rewrite asks for a different answer, and one button answers all the empty ones in a single AI call.
- Picking the job a form is for: the panel always says which job it is filling for and how it knows, marks a guess as a guess, and **Change** lists all your jobs with a search box (it was the top 40 open ones, with no search). A guess is no longer remembered as that form's job: only a job you pick or fill for is, and picking another takes the address off the job it was wrongly kept for. A form that spans several pages keeps its job from step to step, and the next job at the same company is not given the last one's.
- Fewer glitches: the panel sits at the bottom right and grows upwards, is no longer drawn again each time you click a box on the form, keeps its scroll and what you type, and plays no animation again. It shows on a form even when it cannot tell the job (it used to stay hidden), and knows a form by the labels you see as well as the names in its code (forms whose boxes have made-up names were missed), comes back when a page removes it, and after an update the panels on open tabs are replaced instead of going dead. It runs on more hiring systems (iCIMS, Jobvite, Taleo, SuccessFactors, Oracle, JazzHR, Paylocity, UKG, ADP, Rippling, Personio, Pinpoint and others), and Alt+Shift+J shows it on any page.

- A 76-second trailer at the top of the README (`docs/images/trailer.mp4`, 1080p with sound): why Jhunt never applies for you, then finding, scoring, tailoring and tracking, and the features around them.

## 1.1.0 - 2026-12-04

- Tabs work from the keyboard and say what they are to a screen reader: each names the panel it shows, and the arrow keys, Home and End move between them. The two charts of dots on Overview have the same jobs as links in a table, for anyone who cannot hit a small dot. The Jobs page has its headings in order, and a tooltip goes away with Escape.
- The extension keeps itself up to date. After you update Jhunt, the extension sees that the files in its folder are newer than the ones the browser loaded, and the dashboard and the panel offer one press that reloads it, saying first that the page reloads too. No trip to the browser's extensions page. A copy added from a download cannot do this, and says so. Either way the bar has an Open extensions page button, which opens that page in the browser you are in (or copies its address where Jhunt cannot open it).
- Keyboard shortcuts: `g` then a letter goes to a page, `/` searches, `f` fetches, and on Jobs `j` and `k` step through the jobs, Enter opens one, `b` switches list and board, and 1 to 7 pick a list. `?` shows them all, in a dialog that gives each one an icon and lights up the key you press.
- A job that changes column on the board slides from where it was to where it is now.
- One font everywhere: Inter, carried inside Jhunt (`extension/fonts`, SIL Open Font License) and used by the dashboard, the extension's panel and the landing page, so Jhunt reads the same on every computer. Nothing is loaded from the internet for it. The panel's text has five sizes, one per role, and the panel waits for the font (a moment at most) so its text does not jump when it arrives.
- A tooltip on a chart's dot stays while the pointer is on it, and for a moment on the way to it.
- Icons drawn for what they stand for, where a stand-in was used: list and board, download, people, the extension, a spreadsheet, JSON, a database. The dashboard has an icon in the browser's tab. A card on the board no longer repeats its column's name in a raised menu, and a message shown while a dialog is open sits at the dialog's top, clear of its buttons.
- Boxes you type or tick in, and switches that are off, have an edge that can be seen against the page (3.3:1; it was 1.3:1).
- The LinkedIn kit is given the positions your LinkedIn data export holds, and leaves the ones you are happy with as they are. It read them from a place nothing wrote to.
- A browser extension, in `extension/`: a Save to Jhunt button on the job you are reading on LinkedIn, Indeed, Glassdoor, Wellfound and the common hiring systems, and from the toolbar on any other page. A panel at the right edge reads the posting and shows the fit, what you have, the gaps and an ATS keyword match before you save; then it saves the job and starts a tailored resume, without leaving the page. Where a site hides the title or company, it asks you for them. The panel is drawn in the dashboard's own style and is there at once: its frame appears the moment a job's address opens, and what Jhunt said about a job is kept for the visit. For Chrome, Edge, Brave, Arc and Firefox, built per browser from one source (`npm run extension`); the dashboard sees which browser you are in and shows its steps. It talks only to Jhunt on your own computer. The side bar has an Extension card whose Set it up in (your browser) button opens your browser's extensions page and the extension folder side by side, and which turns to Connected by itself once the extension is in.
- The extension helps on the application form too. It knows the form is for the job you came from, even when LinkedIn sent you to the company's own site, and remembers that address; where it cannot tell, it asks once and never makes up a new job. For a job with a tailored resume it attaches the PDF to the form's upload box, fills the box you clicked with one of your details, holds the cover letter, and answers a form question from your saved answers first, then with your AI. It marks the job applied when you say so, and offers to when the page says the application went through. It fills only what you press and never sends a form.
- A board view of your jobs, one column per stage. Drag a card to move it, or use its menu.
- Contacts on a job: the recruiter, the hiring manager, whoever referred you.
- Follow-ups: a week after you apply, and a week after each follow-up, Jhunt offers a short message ready to send, written to your contact by name. Your agent can rewrite it from your real facts.
- An ATS keyword match score on every resume, with the keywords still missing, updated as you edit. The keywords are read from the posting by a free script, with no AI (`node tools/ats.js <job id>`), so the score is there before any AI run; it says how far the resume moved from your master resume, and checks what an ATS needs to read a resume at all (standard headings, an email in the header, keywords used in a bullet and not only listed).
- A full ATS check in one press, on the Tips tab: it saves your edits, rebuilds the PDF, reads the PDF back the way an ATS does, and gives one score out of 100 with what each part earned (keywords weighed by whether the posting requires them and whether you show them in a bullet or only list them, the PDF reading cleanly, the job title, the years asked for) and what to fix first. No AI.
- Tailoring starts from that check: the agent is given the posting's keywords and which ones your master resume lacks, instead of working them out itself.
- Backup and export, on Profile: a full backup that can be put back (`npm run restore`), your jobs as a CSV spreadsheet, your jobs, profile and history as JSON, and the SQLite database itself. A saved API key is never in a download.
- The dashboard tells you when a newer Jhunt is out, with a link to what changed. It reads one public file on GitHub once a day and installs nothing by itself; `UPDATE_CHECK=0` turns it off.
- One press updates Jhunt. The Update button on that bar first checks the Jhunt folder and lists what it will do, and does nothing until you press Update again. It refuses, and says why, when the folder was not made with git clone, is not on `main`, has changes that are not committed, has commits GitHub does not, or while a run is going. Then it copies your database to `data/backups/before-update-<version>.db`, moves the folder forward to the new version (fast-forward only), installs packages if the list changed, starts the new version once on an empty test folder, and only then restarts Jhunt; the page comes back by itself. If any step fails, the folder goes back to where it was and Jhunt keeps running. After it, the extension asks for its own one-press update. `npm start` now runs a small process that keeps the server going in the same terminal and starts it again after an update; Ctrl+C stops both.
- Jobs opens on Recommended, the jobs to act on, not on All.
- Ready to send is now called Ready to apply.
- Each release on GitHub carries the extension built for Chrome (Edge, Brave and Arc too) and for Firefox, as `jhunt-chrome-<version>.zip` and `jhunt-firefox-<version>.zip`. Pushing a version tag makes the release, with this changelog's section as its notes; the tag must match the version in `package.json` and the extension's manifest. `npm run extension` builds the same files. The Firefox build says it collects no data, as Mozilla now asks of every add-on, and every pull request checks it with Mozilla's own linter.
- A tailoring run that stops because you cannot apply, or the fit is 3 or less, says so: the run bar reads "stopped, not a fit", the message gives the reason and says the job is in Not a fit, and the job's page says why no resume was made. It used to say only that the run had finished.
- A pasted job link is listed in Recommended straight away, before any AI run, and its resume is then tailored. Where the site will not let its page be read (LinkedIn and Indeed often will not), a dialog asks for the title and company, so the job is never lost.
- A job opens on its Apply section; the master resume still opens on Edit.
- Fixed: the server stopped when a resume change waiting in the queue had lost its resume. A run that cannot start is now noted in History and the next one starts.
- Fixed: the dashboard froze on a run's last known state after one failed check. It now keeps asking, and says so in a bar while the server cannot be reached, also on first load.
- Fixed: what you were typing (a note, a form question, a LinkedIn edit) was wiped when a run finished, and the page took the keyboard focus every two seconds during a run. The page is now redrawn only when something on it changed, and never while you type in it.
- Fixed: saving the cover letter forgot unsaved resume edits; asking for an AI change forgot them before the request was accepted.
- Fixed: messages shown while a dialog was open were hidden behind it, and long ones vanished before they could be read.
- Fixed: `package-lock.json` did not match `package.json`, so a fresh `npm install` changed a tracked file.
- Fixed: titles from job feeds lost characters ("R&D" became "R D", "Men's" became "Men s").
- Fixed: the extension's panel showed the job you had just left when you opened another, or came back to the tab. A job site changes the address first and the page a moment later, and the panel read in between. It now clears the moment the address changes, waits for the page to let go of the old job, and drops an answer that arrives for a job no longer on screen.
- Fixed: a remembered filter for a role or source that no job has any more hid every job, with nothing on the page to show why.
- Fixed: a tailoring run that stopped because the job was not for you could leave an untouched copy of the master resume behind. The job then showed as having a tailored resume, with no PDF and no cover letter, and History said "Resume tailored". The copy is now removed, and History says no resume was made and why.
- Fixed: clearing the history started a fetch. A resume that fails to load now says so. The Stop button and the claim checkboxes report a failed save. Two arrow icons pointed the wrong way.
- Clearing the history asks first. A run still going after an hour is stopped, and Stop ends a run that ignores it.
- Safer: a Claude Code run can no longer read files outside the Jhunt folder and your data folder, nor the database file where saved API keys sit. The page is served with a content security policy. A model name can no longer start with a dash, and a job's link can only be changed to a web address.
- For keyboard and screen reader users: a new page moves focus to its title, and the LinkedIn export button can be reached by keyboard.

- A redrawn mark: the arrow now lands in the target.
- A landing page for GitHub Pages, in `docs/index.html`, with a scroll-driven 3D scene that follows one search from 412 postings to the one you send, counters that move with it, and sections you can step through, point at and replay.
- On the landing page: a 15-second tour of the story, and a small working model of Jhunt to try (find, score, tailor, track).
- On the landing page: the name in the first screen, four questions that say honestly whether Jhunt or another tool fits you, Jhunt in plain facts, and a new close and foot.
- For search engines and AI assistants: fuller structured data, `docs/llms.txt` and `docs/sitemap.xml`.
- The README says who Jhunt is for, next to the other free tools, and answers the common questions.

## 1.0.0 - 2026-12-03

The first public release.

- Setup that builds your profile, master resume and search settings from your resume, and optionally your GitHub and LinkedIn.
- A free job fetch from 9 public remote job boards and the boards of companies you watch, filtered by title, place, work type, level, job type and pay.
- A bookmark that saves the job page you are reading, and ready searches on LinkedIn and Indeed that carry your filters.
- A free script check and an AI score for each posting, with the gaps named. Jobs that are not for you are set aside with the reason.
- Tailored resumes with every change listed, a live A4 editor, ten ATS-safe templates and real PDFs.
- Cover letters, saved form answers, interview prep, and quick AI edits on any one piece of text.
- Four agent programs to choose from (Claude Code, Codex, Gemini CLI, Antigravity), a model per kind of task, and optional API keys for quick text answers.
- Pipeline tracking, history, and a clean-up that can be undone.
- A demo with made-up data: `npm run demo`.
