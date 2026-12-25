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
