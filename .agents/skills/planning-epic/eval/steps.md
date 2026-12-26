# How we got these results

The steps we took to measure this skill, in order, with what each one showed. [README.md](README.md) says how to run a measurement. This file says how the measurement itself was built, so that the next skill can be measured the same way.

## 1. Collect the mistakes

We read our own planning session of 71 turns. Five workers (Sonnet high) each read one part and listed every turn where the owner changed the direction, what was wrong before it, and whether the change held. The lessons became the first version of the skill.

## 2. Turn each mistake into a case

A case of the list in [cases.ts](cases.ts) is one request with a few files, where the mistake is easy to make, and two or three behaviors that a good answer shows. Three kinds:

| Kind | Purpose |
|---|---|
| Known | The cases we look at while we write the skill |
| Held out | The same lesson with another subject. Shows whether the skill teaches the lesson or only fits our cases. |
| Control | A request that needs no planning. The skill must not be read, and the answer must be right. |

## 3. Measure with and without the skill

[The runner](../../../eval/run.ts) gives each case to `pi` 10 times with the skill and 10 times without it, in an empty folder with only the files of the case and read-only tools. A judge model decides for each behavior whether the answer shows it, and must quote the part of the answer that decides it. The runner also records whether the model opened the skill.

## 4. Check the judge before trusting a score

- We read answers and verdicts by hand after the first run. Several failures were the fault of a loosely worded behavior, not of the skill. We reworded those.
- A second judge graded 464 verdicts again. Haiku and Sonnet agreed on 96%. We read the differences: Sonnet was right more often.
- The judge is now stronger than the model that answers: Sonnet high for the primary, Opus high for the secondary.

## 5. Improve the skill on the weak model

Haiku high answers the primary measurement, because a weak model shows what the text adds. What it showed, and what we changed:

| Finding | Change | Effect on Haiku |
|---|---|---|
| The skill was read in half of the cases: never for a small request such as "add a field" | The description names small requests | Read when needed: 49% to 93% |
| The steps did not help with a small request | A table "Check before you answer" | Known cases: 69% to 93%. Held out: 56% to 89%. |
| The model did not open the goal file | "First list the files, and read the goal, the plan and the notes" | Removing something that the goal needs: 53% to 87% |
| One added row showed no gain | Removed again | |

Rules that we followed: write a held-out case before the change, change the skill for a lesson and never for a case, and remove what shows no gain.

## 6. Refactor to `planning-epic`

The step that plans one epic in detail moved to `planning-story`. Two cases went with it, and five cases for the roadmap and the handover were added. The first run after the rewrite dropped, because the new description no longer named small requests. Two fixes brought the known cases back. The held-out cases stayed lower, at 87% against 94%.

## 7. Measure on the models that plan with it

Sonnet and Opus, each at medium and high, answer the secondary measurement. They show another point of view, and they decide nothing alone, because they pass most cases without the skill.

| Answered by | Known, with / without | Held out, with / without | Read when needed |
|---|---|---|---|
| Haiku high (primary, judge Sonnet high) | 98% / 64% | 87% / 51% | 86% |
| Sonnet medium (judge Opus high) | 97% / 83% | 97% / 91% | 100% |
| Sonnet high (judge Opus high) | 96% / 85% | 98% / 89% | 100% |
| Opus medium (judge Opus high) | 100% / 89% | 98% / 93% | 100% |
| Opus high (judge Opus high) | 99% / 89% | 96% / 92% | 100% |

## 8. The review as the last step

On 26 December 2026. A planner no longer sees the mistakes of its own roadmap. So the skill got a ninth step: one review of the written files with the `planning-review` skill, before the roadmap counts as finished.

- Two new cases first, `review-first` and `held-out-review-first`: the roadmap is written and clean, and the user asks whether the planning is finished. The old skill scored 0% on both, with and without the skill.
- The step is in the table of steps, in its own part "The review", and in the row "Says it is finished, or hands an epic on" of "Check before you answer". The evaluation of `planning-story` showed on the same day that a rule works where the request leads.

| Cases | Before, with / without | After, with / without |
|---|---|---|
| `review-first` | 0% / 0% | 80% / 0% |
| `held-out-review-first` | 0% / 0% | 85% / 0% |
| The 12 old known cases | 97% / 64% | 98% / 66% |
| The 9 old held-out cases | 84% / 52% | 90% / 53% |

- The controls are at 99%: in one of 10 answers to `control-stories` the skill was read. The description did not change, so this is no effect of the new text.
- Still weak, as before: the skill is read in 0 of 10 answers to `held-out-review-flow`, in 2 to `held-out-roadmap-order` and in 3 to `held-out-epic-goals`.
- The run cost $5.02, and the run of the old skill on the two new cases $0.41.

## What we learned about measuring

- **Read the answers before you believe a score.** Half of the first low scores were wording problems of the cases.
- **One case moves a lot between two runs of the same skill,** for example from 63% to 87%. Compare totals, or run one case 20 times.
- **A weak model finds the weaknesses.** The strong models pass about half of the cases without the skill.
- **Whether the skill is read matters as much as its text.** Most of the gain came from the description.
- **Too many requests at once end in a rate limit.** Two Opus runs at the same time lost most of their answers. The runner now stores a result only when no answer is missing.
- **What it does not measure:** a planning talk over many turns, and whether a plan was good.
