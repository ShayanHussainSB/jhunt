# Job search rules

Used by `agent/commands/find-jobs.md`. The titles, level, field, work type and locations to search for come from the context (`docs.preferences`, `search` and the profile). Use `today` from the context as the date.

## Search depth

Run at least 10 to 15 separate web searches, varying the job-title words and their synonyms (abbreviations, related titles). Do not stop at the first page of results. Keep searching until you have up to 10 verified roles or have honestly run out of reasonable queries.

## Recency

Only jobs posted within the last 30 days.

- Ideal: posted within the last 14 days.
- Acceptable: posted 15 to 30 days ago.
- Never anything older than 30 days.
- If you cannot confirm a posting date, skip that listing. Do not guess.

## Work type

Follow the person's preference. Where they accept more than one, list fully remote roles first, then hybrid, then on-site.

## Where to look

- Remote boards you can read in full: We Work Remotely, Remotive, Himalayas, Remote OK, Jobicy, Working Nomads, Jobspresso, Wellfound, Remote.co, and the Hacker News "Ask HN: Who is hiring?" thread for this month.
- The person's own sources: every site in `customSources` in the context. These are the boards for their country and field.
- Official company career pages, including Greenhouse, Lever, Ashby and Workable boards.
- LinkedIn, Indeed and Glassdoor: do not fetch their pages (they block automated reading and their terms forbid it). Use web search to spot roles there, then find and read the same role on the company's own careers page or hiring-system board, and link that page.

Do not use any site named in `sourcesOff`. Skip any job whose apply link is on a site in `search.blockedSites`, or at a company in `search.companiesExclude`. Never recommend a job whose only way to apply is a paid membership: find the same role on the company's own careers page and link that, or skip it.

## Scam red flags: skip any listing that

- has no company name, or a vague or generic one
- asks for a payment up front or for personal banking details
- promises unusually high pay for very little work
- uses a personal email (Gmail, Yahoo) instead of a company address
- has no web presence you can verify (no real website, no company page)
- was posted more than 30 days ago
