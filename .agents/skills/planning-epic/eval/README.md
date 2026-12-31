# Evaluation of the planning-epic skill

Each case is a planning mistake that we made, as a small request with files. A model answers it with the skill and without it, and a judge decides for each expected behavior whether the answer shows it.

```sh
node .agents/skills/planning-epic/eval/run.ts --note "<what changed>"
```

One run takes about 10 minutes and costs about $5. It adds one line to [primary.jsonl](primary.jsonl) and prints the scores next to the last line with the same cases and models.

[steps.md](steps.md) has the steps that we took to build this measurement and what each one showed.

The runner is [.agents/eval/run.ts](../../../eval/run.ts), one for every skill. The `run.ts` of this folder starts it, and it reads the cases and writes the results here.

## The scores

| Score | Meaning | Watch for |
|---|---|---|
| `known.with` | Behaviors shown with the skill, in percent, on the cases that we look at while we write the skill | |
| `held_out.with` | The same on cases with another subject. Never read their answers while you change the skill. | Lower than `known`: the skill fits our cases and not the lesson |
| `*.without` | The same without the skill. This run has no copy of the skill, and an answer that read a `SKILL.md` counts as missing. | Close to `with`: the case tests the model and not the skill |
| `control` | Requests that need no planning: the answer is right and the skill was not read | Below 100: the description is too wide |
| `trigger` | How often the model read the skill when it should | Low: change the description, not the text |

The scores move by about 3 points between two runs of the same skill. A difference below 5 points is not a result.

## Primary and secondary

| | Answered by | File | Use |
|---|---|---|---|
| Primary | `anthropic/claude-haiku-5-5:high` | [primary.jsonl](primary.jsonl) | Finds the weaknesses of the skill. A weak model shows what the text adds, so a change to the skill is judged by this score. |
| Secondary | `anthropic/claude-sonnet-5-6` and `anthropic/claude-opus-5-6`, each at `medium` and `high` | [secondary.jsonl](secondary.jsonl) | Optimization and another point of view: how the skill does on the models that plan with it. They pass most cases without the skill, so their score alone decides nothing. |

Measure the primary after every change. Measure the secondary before a change is merged:

```sh
for model in sonnet-5-6:medium sonnet-5-6:high opus-5-6:medium opus-5-6:high; do
  node .agents/skills/planning-epic/eval/run.ts --model anthropic/claude-$model --judge anthropic/claude-opus-5-6:high --note "<what changed>"
done
```

Run them one after the other, with `--judge anthropic/claude-opus-5-6:high`: two at the same time ended in a rate limit. The four runs together take about an hour and cost about $75. A result is stored only when no answer is missing.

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

The answers and the verdicts go to `.dev/planning-epic-eval/<time>/`.

## Rules

- **A new mistake is a new case** in [cases-planning.ts](cases-planning.ts), [cases-held-out.ts](cases-held-out.ts) or [cases-roadmap.ts](cases-roadmap.ts), written before the skill changes. Add a `held_out` case with another subject for the same lesson.
- **Change the skill for a lesson, never for a case.** A sentence that only helps one case is noise for every other request.
- **After you change a case,** run with `--second-judge anthropic/claude-haiku-5-5:high`. When Haiku and Sonnet graded the same answers, they agreed on 96% of the verdicts, and Sonnet was right more often. Where they differ, the wording of the expected behavior is usually unclear.
- **A case about breaking one epic into stories belongs to `planning-story`.** Here such a request is a control: the skill must not be read.
- **The cases are single requests.** They do not measure a planning talk over many turns, and they do not measure whether a plan was good.
