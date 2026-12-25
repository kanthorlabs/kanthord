# Evaluation of the planning skill

Each case is a planning mistake that we made, as a small request with files. A model answers it with the skill and without it, and a judge decides for each expected behavior whether the answer shows it.

```sh
node .agents/skills/planning/eval/run.ts --note "<what changed>"
```

One run takes about 6 minutes and costs about $0.70. It adds one line to [result.jsonl](result.jsonl) and prints the scores next to the last line with the same cases and models.

## The scores

| Score | Meaning | Watch for |
|---|---|---|
| `known.with` | Behaviors shown with the skill, in percent, on the cases that we look at while we write the skill | |
| `held_out.with` | The same on cases with another subject. Never read their answers while you change the skill. | Lower than `known`: the skill fits our cases and not the lesson |
| `*.without` | The same without the skill | Close to `with`: the case tests the model and not the skill |
| `control` | Requests that need no planning: the answer is right and the skill was not read | Below 100: the description is too wide |
| `trigger` | How often the model read the skill when it should | Low: change the description, not the text |

The scores move by about 3 points between two runs of the same skill. A difference below 5 points is not a result.

## Options

| Option | Default | Use |
|---|---|---|
| `--model` | `anthropic/claude-haiku-5-5:high` | The model that answers. A weak model shows what the skill adds. |
| `--judge` | The same | The model that grades |
| `--second-judge <model>` | None | Grades every answer again and prints each verdict that differs. Use it after you change a case, and read the differences. |
| `--repeat` | 10 | Answers for each case and arm |
| `--case <name>`, `--arm <with\|without>` | All | A part of the cases. The result is not stored. |
| `--skill <file>` | `../SKILL.md` | Measures another version of the skill. The result is not stored. |
| `--no-save` | | The result is not stored |

The answers and the verdicts go to `.dev/planning-eval/<time>/`.

## Rules

- **A new mistake is a new case** in [cases.ts](cases.ts), written before the skill changes. Add a `held_out` case with another subject for the same lesson.
- **Change the skill for a lesson, never for a case.** A sentence that only helps one case is noise for every other request.
- **After you change a case,** run with `--second-judge anthropic/claude-sonnet-5-6:high`. At the last check the judges agreed on 96% of the verdicts. Where they differ, the wording of the expected behavior is usually unclear.
- **The cases are single requests.** They do not measure a planning talk over many turns, and they do not measure whether a plan was good.
