# Resumes and the honesty rules

## The master resume

Your master resume is one markdown file, `data/master/resume.md`. Setup writes the first version from the resume you gave; after that you edit it in the dashboard (Resumes, then Master resume). Keep it complete and true: every tailored resume starts as an exact copy of it.

It uses a small, fixed set of markdown, because the PDF builder reads exactly this and nothing more:

```
# Full Name                     your name, once, at the top
plain lines under it            headline and contact lines
## SECTION                      a section heading
### Role, Company               an entry in a section
#### Sub-heading                a group inside an entry
*italic line*                   place and dates
- bullet
**bold** inside a line
```

No tables, columns, images, text boxes or symbols. That is deliberate: applicant tracking systems (ATS) read a single column of real text reliably and little else.

## Templates

Ten templates, defined in `tools/resume_templates.json` and shared by the PDF builder and the page's live preview, so the two always match. They differ in font, size, alignment, margins, colour and heading style, and all are one column of real text. Each resume can pick its own; one that has not picked follows the master's. Six templates use Georgia, Arial or Verdana. Where a font is not installed, as on most Linux systems, the PDF is built with Helvetica or Times and the builder says so.

`python3 tools/resume_pdf.py <resume.md> <out.pdf> [template]` builds a PDF and prints the page count.

## Tailoring one job

**Tailor resume** runs `agent/commands/apply.md`. In order, the agent:

1. Reads the full posting, and saves its text on the job.
2. Scores the fit if it has not been scored by AI, and stops if the fit is 3 or less or the posting excludes where you live. A job it stops on gets no folder, no resume and no cover letter, and its page says why. When the AI fit is 3 or less, the job also moves to **Not a fit** and the run bar reads "stopped, not a fit".
3. Runs `node tools/jh.js ats <id>`, the free script check of the posting's keywords (below), which says which of them your master resume has and lacks. It corrects that list into the 15 to 30 keywords an ATS would look for in this posting, whether or not you have them.
4. Edits a copy of your master resume: the headline, the summary, the order of skills and bullets, and the posting's own spelling of things you have. One line is cut for every line added, so it stays at 2 pages.
5. Adds each missing keyword your record supports, and leaves the rest out as gaps. Then checks every line it added or reworded against your master resume and profile, and puts back or rewrites any line that says more than they do.
6. Builds the PDF and checks the page count.
7. Writes a cover letter of 180 to 250 words, following `agent/prompts/cover-letter-rules.md` and the voice in `agent/prompts/voice.md` (the same voice as the dashboard's form answers).
8. Saves, on the job: the keywords, a list of every change with its reason, any claims, and up to five tips (only ones worth acting on). The job moves to **Ready to apply**.

In the editor you then see what changed from the master and why (changed lines are marked on the page), the ATS keyword match, and anything to confirm.

**Ask AI** in the editor makes one requested change (`agent/commands/revise-resume.md`). The previous text is kept beside it, the change is highlighted, and you choose Keep or Undo.

## The ATS check

Both parts are free and use no AI. They are in `tools/ats.js`.

**Keyword match.** As soon as a job's posting text is known, a script reads the keywords an applicant tracking system is likely to filter on from the lines that say what the job needs: skills you have, words in your saved word list, common tools, and words written like names (PostgreSQL, CI/CD). `node tools/jh.js ats <id>` prints them for one job. Once a resume is tailored, the agent's list takes their place. The **Tips** tab shows the share of those keywords in your resume, the ones still missing, and how far it moved from your master resume, and it changes as you edit. Below it, a few checks of what an ATS needs to read a resume at all: standard Experience, Education and Skills headings, an email in the header, and keywords that are only listed, not used in a bullet. The extension's panel shows the same match against your master resume before you save a job.

**Full ATS check.** **Run the full ATS check** on the Tips tab saves your edits, rebuilds the PDF if it is older than the resume, reads the PDF back as text with `tools/pdf_text.py` (the way an ATS reads it), and gives one score out of 100:

| Part | Points | What earns them |
|---|---|---|
| Keywords | 60 | A required keyword counts double a nice-to-have. One used in a bullet of your work counts in full, one only listed counts for 6 tenths. |
| The PDF reads cleanly | 20 | Your name, email, section headings and every keyword are still there as text, in 2 pages or fewer. |
| Job title | 10 | The posting's title words are in your headline or summary. |
| Years of experience | 10 | The years the posting asks for against the years your profile states. Left out when either is unknown. |

A part that cannot be judged is left out and the rest are scaled to 100. The check lists what each part earned and what to fix first. It is what any ATS needs, not a promise about one company's system. Reading the PDF back needs `pypdf` (`pip3 install -r requirements.txt`).

## The honesty rules

These are in `agent/rules.md` and repeated where they matter most.

1. **Every phrase traces to your record.** The profile, your notes and your master resume are the only sources. The agent never adds a tool, a number, a result or a reason your record does not state.
2. **Nearby is not the same.** A requirement you have only nearby experience in is a gap. It is named in the job's gaps and never written into the resume.
3. **Numbers are copied exactly**, and kept with the thing they belong to. GitHub and npm numbers are quoted with the month they were read.
4. **Private work stays private.** A repository that belongs to an employer or client is never named.
5. **Stronger wording is flagged.** If a line ends up worded more strongly than your record states, it goes into the job's claims. The page lists them under Confirm before sending, and Mark applied warns you while any is unconfirmed.
6. **Nothing is sent.** The agent never submits an application, sends a message, signs up or logs in anywhere.

The same rules govern setup. When the AI builds your profile it writes only what your resume, LinkedIn text and GitHub snapshot say, leaves a field empty where they say nothing, and reports where two sources disagreed instead of choosing quietly. You read the result before the dashboard opens.

## Scores

- **Keyword guess** (grey): how many of your listed skills a posting mentions. Instant, no AI, and only a guess.
- **Script check**: reads the full posting, finds the required items, and checks each against your work. A skill shown in a job or project counts in full; one that is only in your skills list counts for less. It also checks who may apply, whether the posting is closed, and warning signs. Free, no AI.
- **AI score**: the agent reads the posting and your record and gives 1 to 10 with a one-sentence verdict, up to three matches, up to three gaps, and tips. It starts from the share of the posting's *required* items your record clearly shows.
