# How the AI is connected

Out of the box Jhunt holds no API key and calls no AI service itself. It starts an agent program that is already installed and signed in on your computer, the same one you would run in a terminal, so the work is billed to your own plan.

Four agents are built in, defined in `server/services/agents.js`:

| | Claude Code | Codex | Gemini CLI | Antigravity |
|---|---|---|---|---|
| Install | `npm install -g @anthropic-ai/claude-code` | `npm install -g @openai/codex` | `npm install -g @google/gemini-cli` | `curl -fsSL https://antigravity.google/cli/install.sh \| bash` (Windows: see its docs) |
| Sign in | `claude`, then `/login` | `codex login` | `gemini`, then sign in | `agy`, then sign in with Google |
| A long run | `claude -p <prompt> --output-format stream-json --verbose --allowedTools <list below>` | `codex exec --sandbox workspace-write --skip-git-repo-check -c web_search="live" <prompt>` | `gemini --approval-mode yolo --sandbox -p <prompt>` | `agy -p <prompt> --mode=auto` |
| A one-shot answer | `claude -p <prompt> --output-format json --tools ""` | `codex exec --sandbox read-only --skip-git-repo-check <prompt>` | `gemini --output-format json -p <prompt>` | `agy -p <prompt> --mode=default --output-format json` |
| Tokens and cost recorded | Yes | No: Codex does not report them, so the AI page shows time and result only | No: time and result only | No: time and result only |

Any one alone is enough for setup and every feature. You pick on the AI page, which then lists that agent's own models (the lists are `MODELS` in `dashboard/index.html`; any other model id can be typed in).

A task can be given a model of its own, in the "What uses AI" list on the same page: a cheaper one for scoring many jobs, say, and a stronger one for tailoring. A task without one runs on the agent's main model. Setup's profile build and the connection test always use the main model. The choice is kept per agent, in the `ai` setting (`tasks: { claude: { score: 'haiku' } }`), and `modelFor(agent, task)` in `server/services/agents.js` is the one place that decides.

**Codex, Gemini CLI and Antigravity have not been run against this version by its authors.** Their arguments follow OpenAI's and Google's documentation for non-interactive mode. If a run fails to start, the arguments in `server/services/agents.js` are the place to look.

## What a run may do

A **long run** (setup's profile build, AI search, scoring, tailoring, interview prep, a resume change) can read, search the web and write. A **one-shot answer** (a form answer, a cover letter in your voice, the LinkedIn kit, a quick edit of one text box, the sign-in test) gets no tools at all: it can only return text.

The quick edits (`POST /api/assist`, in `server/services/assist.js`) send only the text of that one box, the edit asked for, and the short fields of the entry it belongs to. The prompt forbids adding any fact, and when the text comes back unchanged the page says so instead of pretending.

For Claude Code, a long run is given an exact list of allowed tools:

```
WebSearch, WebFetch,
Write(<your data folder>/**), Edit(<your data folder>/**),
Bash(node tools/jh.js:*), Bash(python3 tools/resume_pdf.py:*)
```

So it can search the web, write files inside your data folder only, and run two programs: the data tool and the PDF builder. Reading needs no entry in the list: without one, Claude Code reads inside this folder and your data folder and refuses a read anywhere else on the computer. One more rule, `--disallowedTools Read(<your data folder>/jobhunt.db*)`, keeps it out of the database file itself, where a saved API key sits; it reads your data through the data tool instead. It cannot write to the code, so a run that a posting has misled cannot rewrite the tools it is allowed to run. When the data folder is kept outside this folder (`JOBHUNT_DATA`), it is passed with `--add-dir` so the agent can reach it.

Codex takes no such list. Its runs are held by its own sandbox: `workspace-write` lets it write inside this folder only, and `read-only` (for one-shot answers) lets it write nothing. That is a weaker fence: inside the folder it may change the code and run other commands.

Gemini CLI takes no such list either. A long run approves its own actions (`--approval-mode yolo`), so it is always started inside Gemini's sandbox (`--sandbox`, which needs Docker, Podman or the macOS sandbox); a data folder kept elsewhere is passed with `--include-directories`. A one-shot answer is started with no approval mode, so it cannot write or run anything, though unlike the other two it can still read files. The same weaker fence applies inside the folder.

Antigravity (`agy`) takes no such list either. A long run uses auto mode: edits inside this folder are approved, edits outside it are not, and its commands run in Antigravity's own sandbox (built into the operating system, no Docker). Where that sandbox is not available Antigravity does not offer auto mode, so a run stops instead of running unfenced; `--dangerously-skip-permissions` is never passed. A data folder kept elsewhere is passed with `--add-dir`. A one-shot answer uses default mode, where every edit and command needs an approval nobody is there to give. Two things to know before relying on it: whether its web search works unattended in auto mode is not known, and the model names on the AI page are the ones its documentation showed, so run `agy models` to see what your plan has.

Whatever the agent, three more things limit the damage a bad run can do:

- **`jh` has no delete.** Job data is saved through `node tools/jh.js`, which checks every field and every setting, refuses duplicates, and cannot remove a job. Saving part of a profile never erases the rest.
- **Writes are all-or-nothing.** A run that dies mid-save leaves nothing half-written.
- **Free text is kept away from prompts where it can be.** The routes that start scoring and interview prep accept plain job ids only.

What this does not stop: an agent may write any file inside your data folder, so a misled run could overwrite a resume there, or damage the database file by writing to it directly instead of through `jh`. It also reads job postings from the open web, and a posting can contain text written to mislead an AI, including into sending what it has read somewhere with a web request. The rules in `agent/rules.md` tell it not to; the fences above are what hold if it is misled anyway. Keep a copy of your data folder.

## API keys, for text-only answers

Optional, and off until you turn it on. On the AI page you can save an API key for Anthropic, OpenAI or Google and choose one of them to answer the text-only tasks: form answers, the cover letter rewrite, quick edits and the LinkedIn kit. Those then skip the agent and go straight to the provider over HTTPS, which starts faster and is billed per token to the key. Everything that reads or writes files (setup's profile build, scoring, tailoring, search, interview prep, a resume change) still needs an agent: a key alone cannot do those.

| | Claude API | OpenAI API | Gemini API |
|---|---|---|---|
| Where a key comes from | console.anthropic.com | platform.openai.com | aistudio.google.com |
| Request | `POST /v1/messages` | `POST /v1/chat/completions` | `POST /v1beta/interactions` |
| Model unless you change it | `claude-opus-5-5` | `gpt-6.2-sol` | `gemini-4-hydrogen` |

How it is kept safe, all in `server/services/apis.js`:

- **Tried before it is kept.** A key, or a change of model, is tried with one short question first. If the provider refuses it, nothing is saved.
- **Never sent back.** The page is told only that a key is saved and its last four characters. The key is not written to the history or the usage log.
- **Out of the agent's reach by its tool.** Keys live in the `aiKeys` setting, which `node tools/jh.js` can neither read nor write.
- **Plain text on your disk.** The key is stored unencrypted in `data/jobhunt.db`, like the rest of your data. Anyone who can read that folder can read it. Remove it on the AI page, or delete the key at the provider, to end its use.
- **Only what the task needs is sent.** The prompt is the same one an agent would get for that task, so it carries the profile facts that task uses.

**These calls have not been made with a real key by the authors.** The requests follow each provider's documentation and are tested against a stand-in server (`test/apis.test.js`). A request that a Claude model declines is reported as declined; it is not retried on another model.

## The agent tool

`node tools/jh.js` with no arguments lists its commands.

| Command | Does |
|---|---|
| `context` | Everything about the person: profile, notes, preferences, search rules, GitHub snapshot, their own job sites, the master resume's path, a scratch folder |
| `jobs [--status s]` | Every job, without the long fields |
| `job <id>` | One job in full |
| `job-add <file.json> [--asked]` | Adds a job; says so when it is already listed or was cleaned away |
| `job-update <id> <file.json>` | Sets fields on a job |
| `ats <id>` | The posting's keywords read by a free script, and which of them the master resume has and lacks. Tailoring starts from it |
| `app-dir <id>` | The folder for that job's documents, with a copy of the master resume |
| `profile-save`, `doc-save`, `setting-save` | Used by setup: the profile, the three documents, and the word list, categories and job sites for the person's field |

It prints JSON. A problem is one plain line on stderr and exit code 1, written so the agent can fix what it names and try again.

## The commands

`agent/commands/` has one markdown file per job the AI does. Each starts by reading `agent/rules.md`. They are plain instructions, and editing them is how you change what the AI does: no code change is needed. `.claude/commands/` holds short pointers to them, so the same commands work as slash commands in Claude Code.

## Adding another agent

Add an entry to `AGENTS` in `server/services/agents.js`:

```js
myagent: {
  name: 'My Agent', cmd: 'myagent',
  runArgs: (prompt, model) => [...],        // a long run that may read, search and write
  oneShotArgs: (prompt, model) => [...],    // one answer, no tools
  readOneShot: (stdout) => ({ text: stdout.trim() }),
  // optional: formatLine(line) tidies one output line for the page; readStream(line, run) sets run.model and run.usage
},
```

Then add its name to `AGENT_NAMES` and its install commands to `INSTALL` in `dashboard/index.html`. It must be able to read and write files in this folder and run `node tools/jh.js` and `python3 tools/resume_pdf.py`.
