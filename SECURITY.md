# Security

Jhunt runs on your own computer and holds personal data: your resume, your job history and, if you add them, API keys. Problems that could expose that data are taken seriously.

## Reporting a problem

Please do not open a public issue for a security problem.

Report it privately through GitHub: on the repository's **Security** tab, choose **Report a vulnerability**. If that is not available to you, contact the maintainer, [@ShayanHussainSB](https://github.com/ShayanHussainSB), through the details on that profile.

Include what you can of:

- what the problem is and what it lets someone do
- the steps to reproduce it, on the demo data (`npm run demo`) rather than your own
- the version or commit you tested

You will get an answer within a week. Once a fix is released you are credited in the changelog, unless you would rather not be.

## Supported versions

Fixes go into the latest release and the `main` branch.

## What counts

Jhunt is built to be used by one person on their own computer. These are the lines it draws, and a way across any of them is a security problem:

- **The server is local only.** It binds `127.0.0.1`, refuses requests for any other host name, and refuses writes that come from another website. A web page you visit must not be able to read or change your data through it.
- **Files stay inside the data folder.** No request or agent command may read or write outside it. The one exception is updating Jhunt itself, below.
- **Agents are fenced in.** An AI agent saves data only through `tools/jh.js`, which checks what it is given and has no delete. With Claude Code it can write files only inside the data folder.
- **API keys are never sent back to the page**, and go only to their own provider.
- **Nothing is submitted for you.** No application, message or account.
- **The browser extension reaches a short list of things only.** The server knows the extension by its fixed address in Chrome, and elsewhere by a pass that only the dashboard page in the same browser can hand it. On a job's page it may save the job, ask whether a job is listed, have a posting read (nothing is stored), and start a tailored resume. On an application form it may get what you send for one job (the tailored resume, the cover letter, your contact details and saved answers), list your open jobs, remember that an address belongs to a job, have a form question answered, and mark a job applied. It may read one kind of file, a job's resume PDF. Starting a run is limited to tailoring one job in your list. Every other request from it, and every request from any other extension or website that says where it comes from, is refused, for reading as well as for changing. It fills a box on a form, or attaches your resume, only when you press the button for it, and it never submits a form. It takes no code from the server: to update, it is told only a fingerprint of the files in its folder, and reloads from that folder when you press the button. The extension reads the job pages of the sites in its manifest, and any other page only when you press its icon; what it reads goes to this server and nowhere else.
- **A download never holds an API key.** Backups and exports leave saved keys out.
- **Nothing updates by itself.** Once a day the server downloads one public file from GitHub to read the newest version number, sends nothing with it, and only tells you. `UPDATE_CHECK=0` turns that off.
- **Updating happens only when you press Update on the dashboard, twice.** Only the dashboard page may ask for it: the extension and other websites are refused. The server then runs `git fetch`, `git merge --ff-only` to the exact commit you were shown, and, if the package list changed, `npm install --ignore-scripts --no-save`, all in the Jhunt folder with fixed arguments, and never waits for a password. It takes what the branch your `main` follows has, as `git pull` would; it refuses when there are changes of yours it would have to touch. Before it changes a file it copies the database into the data folder (saved keys left out). If any step fails it puts the folder back with `git reset --hard` to the commit it was on. Then the server process exits and the small process `npm start` runs starts it again.

## What to know as a user

- Your data, including any API key you add, is stored unencrypted in `data/`. Anyone who can read that folder can read it. Protect it the way you protect the rest of your home folder.
- Do not expose the dashboard's port to a network. It has no sign-in, because it is not meant to be reachable by anyone but you.
- A job posting is text written by a stranger, and the AI agent reads it. Its permissions limit what it can do with what it reads, but read what it wrote before you send it anywhere.
