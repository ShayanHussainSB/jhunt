# Find jobs

Find jobs for the person and recommend the ones worth applying to. The focus for this run, if any, is given with this command.

Read `agent/rules.md` first and follow it.

1. Run `node tools/jh.js context` and `node tools/jh.js jobs`. The context says what they are looking for; the job list is what they already have.
2. Search using `agent/prompts/job-search-rules.md` (search depth, the 30-day limit, where to look, scam red flags). Take the titles, level, work type and locations from the context, and use `today` from it as the date. If a focus was given, narrow the search to it.
3. Leave out any job that breaks a "Never show" or location rule in `docs.preferences`, or the rules under "Where they can work".
4. Open each remaining posting and read the full description, on the company's own page where there is one (see "Where they can work" in `agent/rules.md`). If you cannot read it or cannot confirm its date, leave it out.
5. Score fit 1 to 10 against the profile, honestly:
   - Start from the share of the posting's *required* items that the person's record clearly shows.
   - A required item they have never done is a gap. Name it. Nearby experience does not close it.
   - Leave out jobs scoring below the minimum fit in the preferences.
6. Add each job with `job-add`, one JSON file per job, with these fields: `title`, `company`, `url`, `posted`, `workType`, `location`, `salary`, `legit`, `fit`, `verdict`, `matches`, `gaps`, `description` (the posting's text as you read it), `status`: `"recommended"`, `notes`: `""`, `scoredBy`: `"ai"`. When the answer says the job `existed` or was `seen`, move on: it is already known.
7. Say in a few lines how many jobs you added and which are the top picks.
