# Evaluation of the planning-story skill

Each case is a mistake that we made while we planned an epic, as a small request with files. A model answers it with the skill and without it, and a judge decides for each expected behavior whether the answer shows it.

```sh
node .agents/skills/planning-story/eval/run.ts --note "<what changed>"
```

A primary run takes about 15 minutes and costs about $12.50. A secondary run costs $12 to $29. It adds one line to [primary.jsonl](primary.jsonl) or [secondary.jsonl](secondary.jsonl) and prints the scores next to the last line with the same cases and models. A result is stored only when no answer is missing.

The runner is [.agents/eval/run.ts](../../../eval/run.ts), one for every skill. The `run.ts` of this folder starts it, and it reads the cases and writes the results here.

## The models

| Role | Model that answers | File | Use |
|---|---|---|---|
| `primary` | `anthropic/claude-haiku-5-5:high`, the default | [primary.jsonl](primary.jsonl) | Finds the weak parts of the skill. Decisions about the skill come from this score. |
| `secondary` | Sonnet and Opus, at `medium` and `high` | [secondary.jsonl](secondary.jsonl) | Another point of view, and ideas for improvement. Never a reason to accept or refuse a change. |

`anthropic/claude-opus-5-6:high` grades every answer. The Haiku judge marked correct answers as wrong on some cases, which looked like a weakness of the skill. pi has no setting for a model in a skill, so the models are options of this script.

A run is compared with the last line of its file that has the same cases, model and judge.

## The scores

| Score | Meaning | Watch for |
|---|---|---|
| `known.with` | Behaviors shown with the skill, in percent, on the cases that we look at while we write the skill | |
| `held_out.with` | The same on cases with another subject. Never read their answers while you change the skill. | Lower than `known`: the skill fits our cases and not the lesson |
| `*.without` | The same without the skill. This run has no copy of the skill, and an answer that read a `SKILL.md` counts as missing. | Close to `with`: the case tests the model and not the skill |
| `control` | Requests that need no planning: the answer is right and the skill was not read | Below 100: the description is too wide |
| `trigger` | How often the model read the skill when it should | Low: change the description, not the text |

The scores move by about 3 points between two runs of the same skill. A difference below 5 points is not a result.

## Options

| Option | Default | Use |
|---|---|---|
| `--model` | `anthropic/claude-haiku-5-5:high` | The model that answers. It decides the `role` of the result and its file: this model is `primary`, every other one is `secondary`. |
| `--judge` | `anthropic/claude-opus-5-6:high` | The model that grades |
| `--answers <folder>` | None | Grades the stored answers of an earlier run again and asks no model for a new answer. Give `--model` and `--note` of that run. The line is stored with the hash of the skill that the answers were made with, which each run writes into `skill-hash.txt` of its folder. Answers of a folder without that file are graded and not stored. |
| `--second-judge <model>` | None | Grades every answer again and prints each verdict that differs. Use it after you change a case, and read the differences. |
| `--repeat` | 10 | Answers for each case and arm, at least 1 |
| `--case <name>`, `--arm <with\|without>` | All | A part of the cases. The result is not stored. |
| `--skill <file>` | `../SKILL.md` | Measures another version of the skill. The result is not stored. |
| `--no-save` | | The result is not stored |

The answers and the verdicts go to `.dev/planning-story-eval/<time>/`.

## Rules

- **A new mistake is a new case** in [cases.ts](cases.ts), [cases-rules.ts](cases-rules.ts), [cases-interface.ts](cases-interface.ts) or [cases-goal.ts](cases-goal.ts), written before the skill changes. Add a `held_out` case with another subject for the same lesson.
- **Change the skill for a lesson, never for a case.** A sentence that only helps one case is noise for every other request.
- **After you change a case,** run with `--second-judge anthropic/claude-sonnet-5-6:high`. At the last check the judges agreed on 96% of the verdicts. Where they differ, the wording of the expected behavior is usually unclear.
- **A case about breaking an idea into epics belongs to `planning-epic`.** Here such a request is a control: the skill must not be read.
- **The cases are single requests.** They do not measure a planning talk over many turns, and they do not measure whether a plan was good.
