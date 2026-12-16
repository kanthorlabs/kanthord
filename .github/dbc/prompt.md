Using Design by Contract (DbC), verify our contract to find issues. Use the `dbc` skill and follow `.agents/skills/dbc/SKILL.md` in full.

This is the weekly run in GitHub Actions. Nobody answers during the run.

- Do not ask a question. Decide, and write an open question into its finding as "To rule".
- `.dev/dbc/` and `.dev/findings/` hold the result of the last weekly run, when there was one. Start from them, as step 1 of the skill says: run every probe file that is there, and mark each finding that is fixed.
- `.github/dbc/settled.json` names the findings that the human settled and the probe files that the human retired. The script applied it before the run. Keep the status line of a settled finding. Set it back to `open` only when a probe of today shows that the finding is broken again, and say why under "Still open".
- Then look for what is new. This is the main work of the run, and a run that only runs the old probes again is not done. Do steps 2 to 7 of the skill in full for the newest slice under `.agents/plans/<plan-name>/` whose status says that it is built, and for each other built slice that has no probe file yet. Add at least ten clauses that the probe file does not have, from the ways and the sentences that the end of the report lists.
- When no clause that you add is broken, say so. Do not make a finding up.
- Write nothing outside `.dev/`. Run no `git` command that changes the repository, and no `gh` command.
- Never print and never write the value of an environment variable.

Your last message is the report. The human reads it on a phone on Saturday morning, before the work of the day starts. A script puts it into a GitHub issue, under a line that already gives the counts and the titles of the new and the fixed findings.

- Use the shape of `AGENTS.md` rule 7.
- The first sentence of the conclusion says what changed since the last report. When nothing is new and nothing is fixed, it says exactly that.
- The conclusion then names the one finding that the human must rule or fix first, and why.
- "Details" has four parts, in this order: "New this week" with what the probe observed and the recommendation for each finding, "Fixed since the last report", "Accepted by a ruling", and "Still open" with one line for each finding. Leave a part out when it is empty.
- Do not repeat the detail of a finding that an earlier report already gave.
- Copy each count of probes and of clauses from the first lines of the probe report. Never count lines yourself.
- When a ruling changed a rule since the last run, say which probes you brought up to date, in one line. A probe that is out of date is not a finding.
