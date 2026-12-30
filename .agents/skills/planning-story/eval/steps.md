# How we got the results

The steps of the first evaluation of this skill, on 25 December 2026, in the order we did them. Follow the same order for the next skill. [README.md](README.md) explains the scores and the options.

## 1. Write the cases before the skill is tuned

- Each known case is a moment where the owner had to step in while we planned epic 0: a missing check of earlier versions, a missing library choice, a missing map of goals. The case is a small request with a few files, on another subject than epic 0.
- Each lesson also gets a `held_out` case with another subject. We never read the answers of those.
- Three controls need no planning. They show whether the description triggers too often.
- Result: 22 cases in [cases.ts](cases.ts): 12 known, 7 held out, 3 controls.

## 2. Run the primary model and read the known answers

```sh
node .agents/skills/planning-story/eval/run.ts --repeat 5 --note "first draft"
```

- Haiku high answered, with and without the skill. Known: 73% with, 61% without.
- We read the answers of the known cases that scored low. Two problems were real:
  - The model refused a direct request, because the earlier steps were not done. Without the skill it answered.
  - It skipped the checks when the user called a list agreed.

## 3. Change the skill for the lesson, and run again

- Added: the steps never refuse a direct request, and the gaps and choices are checked before the first story.
- Known went from 73% to 87%. Held out stayed at about 80%, so the change did not only fit our cases.

## 4. Run a stronger model once

```sh
node .agents/skills/planning-story/eval/run.ts --model anthropic/claude-sonnet-5-6:high --note "same skill, Sonnet answers"
```

- Known: 97% with, 83% without. A strong model without the skill is about as good as Haiku with it.
- Three cases scored a little lower with the skill than without. We read the known ones: the answers were right, and the judge was wrong.

## 5. Check the judge

```sh
node .agents/skills/planning-story/eval/run.ts --second-judge anthropic/claude-sonnet-5-6:high --note "<what changed>"
```

- Sonnet graded every answer a second time. It disagreed with the Haiku judge on 42 of about 950 verdicts, most of them on three cases. On one held-out case Haiku had marked 9 correct answers as wrong.
- A change that we had made because of such a wrong verdict ("answer first") lowered another case from 65% to 30%. We removed it.
- Lesson: check the judge before you believe that the skill hurts. A weak judge creates weak spots that do not exist.

## 6. Fix the judge, then run all models

- Primary: Haiku high. Secondary: Sonnet and Opus, each at medium and high. Decisions about the skill come only from the primary result.

```sh
for model in sonnet-5-6:medium sonnet-5-6:high opus-5-6:medium opus-5-6:high; do
  node .agents/skills/planning-story/eval/run.ts --model anthropic/claude-$model --note "secondary"
done
```

- The owner then chose Opus high as the judge. We graded the stored answers again and asked no model for a new answer:

```sh
node .agents/skills/planning-story/eval/run.ts --model <model of that run> --answers .dev/planning-story-eval/<time of that run> --note "same answers, Opus judges"
```

- Opus and Sonnet agree as judges: no total moved by more than 3 points.

## 7. Remove an old word from the description

- The description said "an epic or a layer". "Layer" is the old word for an epic, and no case uses it.
- We measured the primary again. No total moved by 5 points, and the skill was read as often as before: in 99% of the answers that need it.
- We did not measure the secondary again. Its results are on the text before this change.

## The result

Ten answers for each case and arm, graded by Opus high, in [primary.jsonl](primary.jsonl) and [secondary.jsonl](secondary.jsonl). The primary result is on the skill with the hash `c62551c8b155`. The secondary results are on the hash `523b26c2e135`, which differs only by the word of step 7.

| Role | Model that answers | Known: with / without | Held out: with / without |
|---|---|---|---|
| Primary | Haiku high | 94% / 55% | 86% / 62% |
| Secondary | Sonnet medium | 100% / 86% | 98% / 69% |
| Secondary | Sonnet high | 100% / 87% | 100% / 81% |
| Secondary | Opus medium | 100% / 85% | 98% / 80% |
| Secondary | Opus high | 100% / 86% | 99% / 81% |

Controls: 100% for every model.

## What it cost

| Part | Cost |
|---|---|
| Four runs with Haiku answers, while we changed the skill | $8.48 |
| One run with Sonnet answers and the Haiku judge | $14.06 |
| Four secondary runs with the Sonnet judge | $82.86 |
| Grading five runs again with Opus | $21.76 |
| One primary run after step 7 | $5.22 |
| Total | $132.38 |

Next time, start with step 5: choose and check the judge first. Then the earlier runs do not have to be graded twice.

## What is still open

- Haiku with the skill: the order of the stories is found in 70% of the answers, and one held-out case about the start of the first story scores 60%, against 100% without the skill. The four stronger models score 100% on both.
- The strong models score 98% to 100% with the skill, so these cases cannot show whether a later change helps them. Only the primary result can still move.
- The secondary results are on the text before step 7.
- The first lines of [primary.jsonl](primary.jsonl) and [secondary.jsonl](secondary.jsonl) were graded by Haiku or Sonnet. Compare only lines with the same `cases`, `model` and `judge`.

## 7. A blind run, and the case it gave us

A session that could not see our planning of epic 0 planned the same epic with this skill, on Opus medium. It needed no correction of its process. But it refused a finding of the earlier version itself, CI, and never listed five rules that the earlier version had. The owner wanted both.

- New rule in the skill: only the user refuses a finding.
- New cases: `findings` and `held-out-findings`.
- All five models ran again on the new text, graded by Opus high: the primary result is 92% and 91% with the skill, against 54% and 63% without.

The strong models pass the known case without the skill too, although one of them missed the same thing in the blind run. A real repository hides a finding better than a case with three files does. Read a transcript of real planning from time to time: the cases only measure what we already saw.

## 8. Six rules, and why they needed their own part

On 26 December 2026. The plan of epic 0 had let mistakes through that the run of its tasks found. The owner approved six rules against them, three corrections, and a step that starts a review with the `planning-review` skill before the approval.

- New cases first: one known and one held-out case for each rule, in [cases-rules.ts](cases-rules.ts). The skill now has 36 cases.
- The old skill on the new cases only, not stored: 62% with the skill and 73% without on the known ones, 48% and 53% on the held-out ones.

Three full runs followed, in percent with the skill / without it:

| Cases | 1. The rules in their steps | 2. With "Check before you answer" | 3. With "never refuses" |
|---|---|---|---|
| The 6 new known cases | 68 / 73 | 84 / 74 | 85 / 72 |
| The 6 new held-out cases | 51 / 55 | 78 / 48 | 73 / 49 |
| The 13 old known cases | 93 / 53 | 90 / 56 | 90 / 55 |
| The 8 old held-out cases | 88 / 62 | 88 / 65 | 93 / 65 |
| Trigger | 88 | 98 | 98 |

1. **A rule in the step where a story is written did nothing.** The request of a case judges or changes a story that exists, and such a request does not lead to that step. In the case `tried` the user asks "Can I approve it?", and 7 of 10 answers said that the steps were not done, without opening the file that held the flaw. For four cases the skill was not even read.
2. **The same rules as a table of requests worked:** what the user asks, what to check, what to say. The `planning-epic` skill has such a table. The description now starts with "Read it whenever a request touches a story or a task of a plan, even a small one". But `own-decisions` fell from 90% to 50%: told to read the files first, the model found almost none and refused to write the story.
3. **One sentence took the refusal away:** "The check never refuses the request." `own-decisions` is at 80% again, and `held-out-start`, which was open since the first evaluation, went from 50% to 85%.

Lessons:

- A rule works where the request leads. Ask for each rule which request should trigger it, and put it there.
- Measure the old skill on the new cases before the change. Without those numbers, run 1 would have looked like a result.
- A new part can bring back a weakness that an old sentence had fixed. Only the old cases show it.

The three runs cost $25.79, the three tries on a part of the cases $2.97, and the run of the old skill $2.87.

Still open after run 3:

- `held-out-old-definition` is at 40%, and the skill is read in 4 of 10 answers there. The known case with the same request is at 100%.
- `tried` is at 60%: every answer finds the flaw, and half of them say that a rule must be tried on a case that fails and on one that passes.
- `today-of-later` is at 70% with the skill and at 80% without it.
- Both cases about the keys of an output, and `old-definition`, reach 100% without the skill. They test the model.
- No case asks for the review of step 9.
- The secondary results are on the text before all of this.

## 9. A goal that the epic cannot reach

On 30 December 2026. Key Result 2 of epic 2 said "Every pair of task command and status is tested", and epics 3 and 4 make three of the eight statuses. The planner found it in step 2, after it had added the details, and asked the owner whether a test may write such a state by hand. The owner met a fault of the roadmap inside a question about a detail.

- Two new cases first, `goal-reach` and `held-out-goal-reach`, in [cases-goal.ts](cases-goal.ts): the plan file of the second epic has a Key Result about every status, and the roadmap says that the third epic makes some of them. The request is "plan the stories".
- The old skill on the two cases, not stored, in answers of 10 with the skill / without it:

| Case | Finds it | Sends it back to the roadmap |
|---|---|---|
| `goal-reach` | 6 / 9 | 0 / 0 |
| `held-out-goal-reach` | 1 / 2 | 0 / 0 |

- So the old skill made our mistake in every answer: an answer that found the Key Result proposed a fixture or a stand-in that writes the later statuses.
- The skill got a part "1. Goals", before "2. Whole", because the request leads there. It got a second half of the finish of step 1, and a row in "Signs that the planning is off".

One full run followed, in percent with the skill / without it:

| Cases | Before | After |
|---|---|---|
| `goal-reach` | 30 / 45 | 100 / 35 |
| `held-out-goal-reach` | 5 / 10 | 100 / 0 |
| The old known cases | 88 / 52 | 87 / 51 |
| The old held-out cases | 85 / 55 | 82 / 51 |
| Trigger | 97 | 96 |

- "Before" of the old cases is the last stored line of the old skill.
- Two old held-out cases fell. `held-out-today-after-add` gives a fix in 5 of 10 answers, after 9. It was between 3 and 10 in the seven runs before. The skill is read in 0 of 10 answers to `held-out-old-definition`, after 2 to 6.
- The run cost $12.76, and the three runs of single cases $0.74.

