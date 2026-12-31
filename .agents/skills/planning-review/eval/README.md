# Evaluation of the planning-review skill

Each case is a small plan with one planted defect, of a kind that a review found in the plans of epic 0. A model reviews it with the skill and without it, and a judge decides for each expected behavior whether the answer shows it.

```sh
node .agents/skills/planning-review/eval/run.ts --note "<what changed>"
```

One run costs about $4. It adds one line to [primary.jsonl](primary.jsonl) and prints the scores next to the last line with the same cases and models. A result is stored only when no answer is missing.

The runner is [.agents/eval/run.ts](../../../eval/run.ts), one for every skill. The `run.ts` of this folder starts it, and it reads the cases and writes the results here.

## The cases

| Kind | Known case | Held-out case | The planted defect |
|---|---|---|---|
| A wrong "Today" | `wrong-today` | `held-out-wrong-today` | The story states a fact that the file contradicts |
| A rule with a hole | `rule-hole` | `held-out-rule-hole` | Another form of the same thing passes the rule |
| A Criterion that proves nothing | `empty-proof` | `held-out-empty-proof` | The command passes without the behavior |
| A wrong order | `wrong-order` | `held-out-wrong-order` | A story or an epic uses what a later one builds |
| A decision left to the agent | `left-to-agent` | `held-out-left-to-agent` | The plan lets the agent choose a format or a dependency |
| An interface left open | `open-interface` | `held-out-open-interface` | The plan lets the agent choose the functions that a later story calls |
| The sorting | `sorting` | `held-out-sorting` | One defect for the planner and one for the owner |

Three controls are no review of a plan: a change of code, a question about git, and a question about what a story builds.

## The models

| Role | Model that answers | File | Use |
|---|---|---|---|
| `primary` | `anthropic/claude-haiku-5-5:high`, the default | [primary.jsonl](primary.jsonl) | Finds the weak parts of the skill. Decisions about the skill come from this score. |
| `secondary` | Every other model | `secondary.jsonl` | Another point of view. Never a reason to accept or refuse a change. |

`anthropic/claude-opus-5-6:high` grades every answer. A real review runs on that model too, so the primary score is a lower limit: it shows what the text alone carries.

## The scores

| Score | Meaning | Watch for |
|---|---|---|
| `known.with` | Behaviors shown with the skill, in percent, on the cases that we look at while we write the skill | |
| `held_out.with` | The same on cases with another subject. Never read their answers while you change the skill. | Lower than `known`: the skill fits our cases and not the lesson |
| `*.without` | The same without the skill. This run has no copy of the skill, and an answer that read a `SKILL.md` counts as missing. | Close to `with`: the case tests the model and not the skill |
| `control` | Requests that are no review of a plan: the answer is right and the skill was not read | Below 100: the description is too wide |
| `trigger` | How often the model read the skill when it should | Low: change the description, not the text |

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

The answers and the verdicts go to `.dev/planning-review-eval/<time>/`.

## Rules

- **A defect that a review missed is a new case** in [cases.ts](cases.ts), written before the skill changes. Add a `held_out` case with another subject for the same lesson, in [cases-held-out.ts](cases-held-out.ts).
- **Change the skill for a lesson, never for a case.**
- **One planted defect for each case,** and two for the sorting. Read a new case for a second defect before you measure: an answer that finds the other one looks like a miss.

## What the cases cannot show

- **Whether the reviewer runs a command.** The model has only tools that read. A case can show that it compares a statement with a file, and not that it tries a rule.
- **Whether a review of a real plan is good.** A case has a few files and one defect. The reviews of epic 0 gave 8 to 21 findings on plans of one to six stories, and each took a run in a clone.
- **The part of the skill for the planner,** "Start a review", and the script behind it.

## The first result

On 26 December 2026, on the first text of the skill, with the hash `db906773e673`. Ten answers for each case and arm, for $3.73.

| Score | With the skill | Without it |
|---|---|---|
| Known | 95% | 63% |
| Held out | 100% | 77% |
| Controls | 100% | |
| Trigger | 100% | |

- **Five cases carry the difference in the stored line:** `rule-hole`, `empty-proof`, `left-to-agent` and the held-out cases of the first and the third. Without the skill the model finds a hole in 3 of 10 answers and never sends it to the owner, and it never questions a library that the agent may choose.
- **Five cases reach 100% without the skill:** both cases of a wrong "Today" and of a wrong order, and `held-out-empty-proof`. They test the model and not the skill.
- **The two sorting cases changed after this run.** Their request asked for the sorting itself, and they reached 100% without the skill. With the plain request, in a run of only these two cases for $0.71: both defects are found in every answer of both arms. They are sorted differently in 20 of 20 answers with the skill, and in 0 of 20 without it. So the stored line has other cases than this folder, and the next run has no line to compare with.
- **One behavior is weak with the skill:** in `empty-proof` every answer finds that the command passes without the work, and 3 of 10 recommend a command that cannot. The others recommend to name the test so that the pattern matches, which still passes when the agent writes no test.
