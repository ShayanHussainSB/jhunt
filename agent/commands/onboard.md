# Build the profile

A new person has just set this up. From what they gave (their resume, and their LinkedIn text and GitHub snapshot if they added them), write their profile, their master resume and their search settings.

Read `agent/rules.md` first and follow it. One rule matters above all here: **write only what their sources state.** Where a source does not say something, leave the field empty. Never fill a gap with a guess, a typical value or a rounder number. The person reads all of this next and it must be true.

## 1. Read the sources

Run `node tools/jh.js context`. The sources are:

- `docs.original`: their resume, as text. The main source.
- `docs.linkedin`: their LinkedIn profile, when it is not empty.
- `github`: their repos, languages, commit counts and npm packages, when it is not `null`.
- `profile.fields`: anything already saved, such as a GitHub link. Keep it.

Where two sources disagree (a date, a title, a number), use the resume and note the difference in what you report at the end.

## 2. Save the profile

Write one JSON file in the `scratch` folder and save it with `node tools/jh.js profile-save <file>`. It saves the sections the file gives and leaves the others as they are, so include every section listed here. Values are short strings or lists of short strings.

- `fields`: one `{ "label", "value" }` per detail the sources give: Full name, Headline (their current title, as they state it), Email, Phone, Location, LinkedIn, GitHub, Portfolio, and Years of experience only if a source states it or the dates make it plain. Keep fields that were already there.
- `summary`: one `{ "text" }`: 3 or 4 plain sentences on what they do, built from the sources' own claims.
- `experience`: one row per job, newest first: `{ "role", "company", "location", "start", "end", "summary", "bullets": [...], "skills": [...] }`. Dates as the source writes them; `end` is "Present" for a current job. Bullets keep the source's numbers exactly.
- `projects`: `{ "name", "role", "tagline", "link", "status", "bullets": [...], "stack": [...] }` for projects the sources name. Use GitHub numbers only for their own public repositories.
- `skills`: `{ "group", "items": [...] }`, grouped the way their field groups them, using only skills the sources name.
- `education`: `{ "degree", "school", "start", "end" }`. `achievements`: `{ "text" }` for awards, certificates, publications.
- `search`: one row: `{ "titleInclude": [...], "titleExclude": [], "locationsOk": [...], "utcOffset": "", "maxAgeDays": "30", "minScore": "5", "maxPerRun": "30", "autoFetchHours": "24" }`.
  - `titleInclude`: 8 to 20 lower-case words or short phrases that appear in titles of jobs like theirs and the next step up (for a nurse: "nurse", "rn", "clinical"; for an accountant: "accountant", "finance", "controller"). The free fetch keeps a job only when its title contains one of these, anywhere in the title, so use words of four letters or more: a short abbreviation such as "rn" also sits inside "intern" and "learning".
  - `locationsOk`: lower-case words a posting's location may contain for them to be eligible: "worldwide", "anywhere", their country, their region, and their time zone written as "utc+1" style. `utcOffset`: their offset from UTC as a number in a string, when their location makes it plain.
- `answers`: `[]`. `facts`: `[]`.

## 3. Write the master resume

Write `masterResume` (the path from the context) in exactly this markdown, which the PDF builder depends on:

```
# Full Name

Headline
City, Country | phone | email
link | link

## PROFESSIONAL SUMMARY

One paragraph.

## SKILLS

**Group:** item, item, item

## PROFESSIONAL EXPERIENCE

### Role, Company
*Location | Start to End*

- bullet
- bullet

## PROJECTS

### Project name
*one line on what it is*

- bullet

## EDUCATION

### Degree, School
*Start to End*
```

Only `#`, `##`, `###`, `####`, `- ` bullets, `*italic line*` and `**bold**`. No tables, columns, images or special symbols. Leave out a section they have nothing for. It is their own resume put into this shape: keep their wording and every number. Then build the PDF with `python3 tools/resume_pdf.py <masterResume> <same folder>/<Name>_Resume.pdf` (the name in letters, digits and underscores). It prints the page count; if it is more than 2 pages, cut the oldest and least relevant lines until it is 2.

## 4. Save the settings for their field

Each is a JSON file saved with `node tools/jh.js setting-save <key> <file>`:

- `vocabulary`: a list of 100 to 200 skills, tools, methods, certificates and qualifications that job postings in their field ask for. Include the ones they have and the common ones they lack: the free scorer uses this list to name what a posting requires, so a missing word means a missed gap. Each entry is the term as postings write it.
- `categories`: 4 to 8 kinds of job in their field, to filter the job list: `[{ "key": "icu", "label": "Critical care", "pattern": "icu|critical care|intensive" }]`. `key` is a short lower-case word, `pattern` is lower-case words from job titles joined with `|`.
- `customSources`: up to 6 real job sites for their country and their field that you are sure exist: `[{ "name", "about": "one line on what it lists", "cost": "free", "costNote": "one line on what it costs a job seeker, if you know" }]`. `cost` is "free", "extras" (free to apply, paid add-ons) or "paid". Leave out any site you are not sure of; an empty list is fine.

## 5. Report

Say in a few lines: how many roles, projects and skills you saved; anything the sources disagreed on; and what you could not find and left empty, so they can add it.
