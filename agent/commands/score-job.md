# Score a job

Read one job posting properly and replace its keyword score with an honest fit score. The job's `id` is given with this command (when several ids are given, do them one after another).

Read `agent/rules.md` first and follow it. Change only that job.

1. Run `node tools/jh.js context` and `node tools/jh.js job <id>`.
2. Get the posting. Use the job's saved `description` when it has one; otherwise open its `url` and read the full posting. If it is closed or cannot be read, set `verdict` to say so with `job-update`, and stop.
3. Check the real location rule against "Where they can work", and the work type against `search.workType` (remote unless it says otherwise): a hybrid or office job in one city excludes someone who searches for remote work. If the posting excludes the person, set `fit` to 1 and start `verdict` with what excludes them, in the posting's words (for example "Hybrid in New York City: they search for remote work"). A job you score 3 or less is moved out of Recommended by itself, and the person is shown your verdict as the reason, so make it one they can act on.
4. Score fit 1 to 10 honestly: start from the share of the posting's *required* items that their record clearly shows. A required item they have never done is a gap; nearby experience does not close it. When `github` is in the context, the languages and tools they actually commit in count as evidence. Use the same scale for every job, so scores can be compared:
   - 9 or 10: every required item and most preferred ones, at the level asked for.
   - 7 or 8: every required item; some preferred ones missing, or a little short on years.
   - 5 or 6: one required item is a gap, or the level asked for is clearly above theirs.
   - 3 or 4: two or more required items are gaps.
   - 1 or 2: the posting excludes them (step 3), or it is a different field.
5. Save with `job-update`: `fit`, `verdict` (one plain sentence), `matches` (up to 3 short strings), `gaps` (up to 3 short strings), `location`, `workType` (Remote, Hybrid or On-site) and `salary` as the posting states them, `legit` (one line on why the company looks real, or what worries you), `scoredBy`: `"ai"`, the posting's text as `description` if the job had none, and `tips`: only the suggestions worth acting on, at most 5 and none when there are none: what they should change in their resume for this job (name the section or bullet and what to do), each one true to their profile. Never suggest claiming something they have not done, and never pad the list.
6. Say the score and the verdict in two lines.
