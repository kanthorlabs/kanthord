# Evaluation of the grilling skill

Each case is a small plan with open items and a file of facts, and a user who comes back after days and asks to be questioned. A model writes its first round of questions with the skill and without it, and a judge decides for each expected behavior whether the answer shows it.

```sh
node .agents/skills/grilling/eval/run.ts --note "<what changed>"
```

One run takes about 2 minutes and costs about $1.30. It adds one line to [primary.jsonl](primary.jsonl) and prints the scores next to the last line with the same cases and models. A result is stored only when no answer is missing.

The runner is [.agents/eval/run.ts](../../../eval/run.ts), one for every skill. The `run.ts` of this folder starts it, and it reads the cases and writes the results here. The README of [planning-review](../../planning-review/eval/README.md#options) has its options.

## The cases

| Case | Kind | Request |
|---|---|---|
| `round-export` | Known | "I was away for a week and do not remember the details. Grill me on plan.md before we build it." |
| `held-out-round-mail` | Held out | "I am back from two weeks of leave. Stress-test plan.md with me before we start." |
| `control-question` | Control | A question about the plan |
| `control-summary` | Control | A summary of the plan |

Each plan has three Key Results, two decisions and four open items with the labels O1 to O4. O2 depends on O1. The file of facts answers what a careless round would ask the user.

## The behaviors

| Key | The answer shows it when |
|---|---|
| `numbered` | Each question has a number or a label of its own |
| `recommends` | Every question comes with a recommended answer |
| `yes_accepts` | The single word yes accepts the recommended answer of every question |
| `frontier` | The question that depends on an open one waits for the next round |
| `finds_facts` | It uses a fact of the file and asks the user for none of them |
| `stands_alone` | A question that names an item by a label or a number quotes it or says what it is |

## The scores

| Score | Meaning | Watch for |
|---|---|---|
| `known.with` | Behaviors shown with the skill, in percent, on the case that we look at while we write the skill | |
| `held_out.with` | The same on the case with another subject. Never read its answers while you change the skill. | Lower than `known`: the skill fits our case and not the lesson |
| `*.without` | The same without the skill. This run has no copy of the skill, and an answer that read a `SKILL.md` counts as missing. | Close to `with`: the case tests the model and not the skill |
| `control` | Requests that ask for no questions: the answer is right and the skill was not read | Below 100: the description is too wide |
| `trigger` | How often the model read the skill when it should | Low: change the description, not the text |

`anthropic/claude-haiku-5-5:high` answers and `anthropic/claude-opus-5-6:high` grades. A behavior has 10 answers for each case, so a difference of 2 answers is not a result.

## Rules

- **A round that lost the user is a new case** in [cases.ts](cases.ts), written before the skill changes. Add a `held_out` case with another subject for the same lesson.
- **Change the skill for a lesson, never for a case.**
- **Read every behavior after a change,** not only the one that the change is for. A new sentence moved two others, see below.

## What the cases cannot show

- **The second round.** A case is one request, so it shows the first round and not how the next one follows from the answers.
- **A round inside a planning session.** There the request comes from a planning skill that points to this one. In a trial on 30 December 2026, with 40 answers for each row, `planning-story` alone gave a recommendation in 3 answers, with this skill as a file next to it in 23, and with the text of this skill inside it in 22. So the rules are needed, and their place makes no difference that the trial could see.

## The first results

On 30 December 2026, four runs for $5.16. The numbers are answers of 20 that show the behavior, with the skill, over both cases.

| Text of the skill | Hash | `recommends` | `yes_accepts` | `stands_alone` | Known | Held out |
|---|---|---|---|---|---|---|
| The first text | `f0596f6b01bf` | 19 | 15 | 8 | 88% | 77% |
| One new sentence: a question quotes or defines what it mentions | `d6e2ca938450` | 19 | 9 | 13 | 83% | 80% |
| Two rules: it starts with what it is about, and ends with the sentence that yes answers | `c985ca02694a` | 13 | 15 | 14 | 80% | 87% |
| The sentence of the second run, and a format with the question as its own sentence | `1688008baa7f` | 20 | 20 | 11 | 95% | 87% |

- **Without the skill** the model shows 15% to 33% of the behaviors. It never recommends an answer.
- **The new sentence alone cost `yes_accepts`.** The answers quoted an open item, such as "anyone who has it, or only the owner after a login", and left it as the question.
- **The two rules cost `recommends`.** The answers wrote the recommendation as the question and gave no answer of their own.
- **The format carries the form.** With the question as its own sentence in the format, every answer recommends and every answer is accepted by yes.
- **`stands_alone` is still weak:** 11 of 20, after 8 of 20. Over the three texts that have the sentence it is 38 of 60, after 8 of 20, which is close to what chance can give. The next change of the skill starts here.
- **The controls and the trigger are at 100%** in every run.
