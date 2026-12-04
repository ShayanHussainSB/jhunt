# Contributing to Jhunt

Thank you for wanting to help. Bug reports, ideas, documentation fixes and code are all welcome.

By taking part you agree to the [code of conduct](CODE_OF_CONDUCT.md). Contributions are accepted under the project's [MIT license](LICENSE).

## Ways to help

- **Report a bug.** Open a [bug report](https://github.com/ShayanHussainSB/jhunt/issues/new?template=bug_report.yml). Say what you did, what you expected and what happened.
- **Suggest something.** Open a [feature request](https://github.com/ShayanHussainSB/jhunt/issues/new?template=feature_request.yml). Describe the problem first; the solution comes second.
- **Fix or build something.** For anything larger than a small fix, open an issue first so we can agree on the approach before you spend time on it.
- **Report a security problem.** Not in a public issue: see [SECURITY.md](SECURITY.md).

**Never paste your own data into an issue or pull request.** No resume, no job list, no screenshot of your dashboard, no `data/` file. Reproduce the problem on the demo (`npm run demo`) and screenshot that instead.

## Run it

Read [docs/architecture.md](docs/architecture.md) first. It is short.

```bash
git clone https://github.com/ShayanHussainSB/jhunt.git
cd jhunt
npm install
pip3 install -r requirements.txt
npm test
```

To try a change without touching your own data, use the demo: a made-up person and made-up jobs in a folder of their own, on port 4748.

```bash
npm run demo
```

To walk through setup from the start, point the server at an empty data folder. Delete the folder to start setup again.

```bash
PORT=4749 AUTO_FETCH=0 JOBHUNT_DATA=data/setup-preview npm start
```

## Work on the browser extension

The extension is in `extension/`, one source for every browser. Chrome, Edge, Brave and Arc load that folder as it is: open `chrome://extensions`, switch on Developer mode, press Load unpacked and choose the `extension` folder. After you change a file, press the reload button on Jhunt's card on that page (or **Reload extension** on the dashboard's bar), then reload the job page.

Firefox needs a slightly different manifest, which `npm run extension` (`tools/build_extension.js`) makes. It writes `dist/chrome` and `dist/firefox`, and a zip of each. In Firefox, open `about:debugging#/runtime/this-firefox`, press Load Temporary Add-on and choose `dist/firefox/manifest.json`. Run `npm run extension` again after each change, then press Reload there. The add-on is gone when Firefox restarts. Pull requests build the extension and check the Firefox build with Mozilla's linter; to run that check yourself: `npx web-ext lint --source-dir dist/firefox`.

A few things to keep:

- **It talks only to Jhunt on this computer.** `background.js` makes every request. The server lets the extension ask for a fixed list of routes, `MAY` in `server/services/extension.js`; something new it needs goes on that list, and the list stays short.
- **The `key` in `manifest.json` stays as it is.** It fixes the Chrome copy's address, which the server trusts.
- **The update check reads a list of files** twice, as `FILES` in `extension/background.js` and in `server/routes/extension.js`. Keep the two the same, or a change to a file outside them is not offered as a reload.
- **It fills only what the person presses and never sends a form.**

## The landing page

The landing page is `docs/index.html`, served by GitHub Pages, with the numbers of its story in `docs/story.js` and its 3D scene in `docs/scene.js`. Change a number or the timing of a beat in `story.js` only: the scene and the counters on the page both read from it. Preview it with any static server, for example `npx serve docs`. It loads nothing from another server, so three.js is kept in `docs/vendor/three` (MIT, version 0.183.0). Keep it that way. The page must stay complete without the scene: it is skipped for people who ask for reduced motion and where WebGL is missing.

What search engines and AI assistants read is kept next to the page: the structured data in its `<head>`, `docs/llms.txt` (the project in plain markdown) and `docs/sitemap.xml`. A question added to the page goes in all three places, in the same words; `test/site.test.js` fails until it does. Every claim on the page must be true of the code as it is today.

## Rules of the house

- **Only `store/` runs SQL.** Everything else calls the store. A schema change is a new numbered file in `store/migrations/`; never edit one that has shipped.
- **No personal details in tracked files.** Not in code, tests, prompts, docs or screenshots. Tests use made-up people and made-up companies. Anything about a real person belongs in `data/`, which git ignores.
- **Dependencies stay few.** Express is the only one. Reach for Node's standard library first.
- **The page is one file.** `dashboard/index.html` holds its markup, styles and script. No build step.
- **Agents write through `jh`.** If the AI needs to save something new, add a checked command or field to `tools/jh.js` and the store. It gets no delete.
- **Local only.** The server binds `127.0.0.1` and checks `Host` and `Origin`. Keep it that way.
- **Never destroy.** Deleting from the dashboard moves things to the Trash.
- **Words in the page** are plain and in sentence case, and say what a button does.

## Tests

`npm test` runs every file in `test/` with Node's test runner. To run one file: `node --test test/update.test.js`. Each file makes its own throwaway data folder by setting `JOBHUNT_DATA` before it loads the store. The PDF tests need Python with the packages in `requirements.txt`; without them they skip themselves. The same tests run on GitHub for every pull request, on Node 22 and 24.

- Write the test first and watch it fail.
- Test with made-up agents, not real ones: a small `node -e` program stands in for the AI (see `test/runner.test.js`). No test may spend AI quota or reach a job board.
- A test that starts a run must wait for it to end.

## Changing what the AI does

Most behaviour is in markdown, not code: `agent/rules.md` and the files in `agent/commands/`. Change the instructions, then try the command on a made-up person in a spare data folder before trusting it with a real one.

## Pull requests

1. Fork the repository and make a branch from `main`.
2. Make the change, with a test that fails without it.
3. Run `npm test`. If you touched the page, look at it in a browser, at phone width too.
4. Update the docs the change makes wrong: `README.md`, the files in `docs/`, and `CHANGELOG.md` under "Unreleased".
5. Open the pull request and fill in the template. Keep it to one change; two small pull requests are reviewed faster than one large one.

A release is the commit on `main` that raises `version` in `package.json` and in `extension/manifest.json` (`npm run extension` refuses while they differ) and gives "Unreleased" in `CHANGELOG.md` that number and a date. Every running copy reads that version once a day and tells its person a newer one is out, and can update to it with one press, so raise it only when `main` is ready for everyone.

`main` is protected. A change lands through a pull request, the tests must pass on Node 22 and 24, and history is never rewritten.

Commit messages are one plain sentence saying what the change does, such as "Let the fetch drop postings that state pay under a floor". No prefixes are needed.
