# Slice 2e: output of an agent

Status: planned, detailed on 2026-12-09. Not ruled: O1, O2, O3, D23, D25 and D30 of `2-agent.md` are open. Not started. It needs 2a, starts after 2b, and runs in wave 3 next to 2d (R19). With D25 as recommended, it merges after 2d. Slice 3 starts after it.

`2-agent.md` holds the trials and the rulings of slice 2. R16 rules that this layer is built. R21 and R22 rule parts of its form.

## Source

The proposed form is the section "Output of an agent" of `docs/slices/5-dogfooding.md`, on `main` since #34 (`b366470`). Its open decisions O1, O2 and O3 are the open decisions of this layer, with the ids of that file. `2-agent.md` lists them with D23, D25 and D30, which the detail of this plan found.

The output has three parts: the events, the end and the output file.

## Result

A worker reads what an agent run produces by a program. The agent run prints the events of pi as JSON lines, it ends with an exit code and an error line, and the agent writes an output file with its claim. A contract defines the three parts, and a program checks an output file by its schema.

## Why

From "Output of an agent" in `5-dogfooding.md`:

- **The limit of cost** (plan ruling 58). The worker stops an execution at its limit, so it must know the cost while the agent runs.
- **The pull request** (plan ruling 57). The worker makes it, so it needs what the agent did and each decision with its door.
- **The end.** The worker must know whether the agent says that it is done or that it cannot go on.
- **T8.** One settle covered two answers, so the last text does not show what happened.

## What the trials showed

The trial that the outline asked for ran on 2026-12-09 as T12. With T13, T14 and T16:

- **`tool_execution_end` holds the output after a `tool_result` handler changed it.** So do `message_end`, `turn_end` and `agent_end` (T12).
- **`tool_execution_update` holds the output before any handler, while it streams** (T12).
- **A `tool_result` handler that throws leaves the output as it was,** in every event after it (T13). The guard of 2d catches its own error for this reason.
- **`details` of a result can hold a secret** that the content does not show (T14). The guard of 2d replaces `details` too (D19).
- **`turn_end` holds the usage of its turn:** the tokens, and a cost from the prices of the models file (T16, and T11 of slice 4).

## Scope

In scope:

- `contracts/src/v1/output.ts`: the schema of the output file, and the list of the events of pi that this contract relies on. A contract file of its own, because 2d runs at the same time. Its own commit.
- `contracts/src/v1/agent.ts`: the standard output of `agent prompt` and `agent run` becomes the event lines.
- `contracts/src/command.ts`: a subcommand that checks an output file by its schema and prints each error code. The worker of slice 3 calls the same function. An E2E test needs a program to run (rule 12).
- `agent prompt`: it subscribes to the session and prints each event that D25 lets through.
- `e2e/agent-output.test.ts`, a test file of its own.
- The expectations of the 2a cases in `e2e/agent.test.ts` that read the standard output. Each one is a level 2 change, listed in the pull request.

Out of scope:

- **The check of the output file inside the agent.** R21: the agent writes the file, and the worker or the client checks it.
- **Sending the errors back to the agent.** R21 asks for it, and D30 asks how. It is work of the worker, in slice 3, with the option that D30 rules.
- **An option of `agent prompt` for the path of the output file.** With O2 as recommended, the worker names the path in its prompt, and the agent process needs to know neither the path nor the form. The former D27 falls away.
- **The hold time** (O3). It is work of the worker, in slice 3. This layer records the ruling.
- **The event of a message that was taken.** Layer 5a builds the message. Under R22 it is a new event only when pi gives none and it has a reader.
- **The session file.** Its format belongs to pi.

## The events (R22, D23, D25)

R22: the event lines reuse the events of pi. A new event is added only for what pi does not give, it answers a business question, and it names its reader. No reader, no new event.

**The form.** `agent prompt` prints the events of its pi session in the form of `pi --mode json`, documented in `docs/json.md` of pi 1.8.0: the session header first, then one JSON object on each line, with the names and the shapes of pi. `agent run` passes the lines on. The names of pi are in camelCase. They are names of pi, not of KanthorD, so plan ruling 26 does not apply to them.

**The filter** (D25, as recommended). Every event of pi passes, except `tool_execution_update`. That one carries the output of a command while it streams, before the secret guard runs (T12). Every other event that holds an output holds it after the guard of 2d.

**What each reader takes from the events of pi.** Each business question of "Output of an agent" has its answer in an event that pi gives:

| Business question | Reader | Event of pi |
| ----------------- | ------ | ----------- |
| Is the agent still active? | The worker, for its heartbeat | Any line |
| What did this turn cost, and is the limit reached? | The worker, for the limit of cost (plan ruling 58) | `turn_end`: `message.usage` with the tokens and `cost.total` (T16) |
| Which tool runs, and how did it end? | The orchestrator, through the file of the events | `tool_execution_start`, `tool_execution_end` with `isError` and `durationMs` |
| Will pi go on by itself? | The worker | `agent_settled`, with `aborted` |
| What did the agent answer last? | A person who reads the file | The last `message_end` with the role `assistant` |

**No new event in this layer** (D23, as recommended). The proposal of #34 had two events that pi does not give:

- **The start.** The session header of pi is the first line already: the id of the session, the time and the working directory.
- **The end with its reason.** Its reader is the worker, which writes the error of the execution. The worker reads the exit code and the error line on the standard error, which 2a gives already. The orchestrator reads that error in the execution record, not in the events. So it has no reader of its own.

**The end, after this layer.**

- The exit code stays as 2a defines it: 0, 1 or 2.
- An error still writes its line to the standard error: the code and its detail.
- A stop by a signal ends the lines with `agent_settled` and `aborted: true`, and the error line says `error.agent.prompt.stopped`. A container that was killed ends the lines where it was killed, and `run` reports `error.container.command.killed`.
- The last text of the agent is the content of the last `message_end` with the role `assistant`. The former D26 falls away.

## The output file (O1, as recommended)

A Markdown file that the agent writes before it settles, at the path that the worker names in its prompt. It has the form of a record file (plan ruling 29), and every section always appears (plan ruling 42). The form is the table of "Output of an agent" in `5-dogfooding.md`.

### The schema

Proposed for `contracts/src/v1/output.ts`, in the style of `task.ts`:

```ts
export const Claim = {
	completed: "completed",
	blocked: "blocked",
} as const;
export type Claim = (typeof Claim)[keyof typeof Claim];

export const Output = z
	.strictObject({
		claim: z.literal(Object.values(Claim)),
		summary: SectionText,
		decision: DecisionList.nullable(),
		remaining: SectionText.nullable(),
		blocker: SectionText.nullable(),
		suggestion: SectionText.nullable(),
	})
	.refine(
		(output) => output.claim !== Claim.blocked || output.blocker !== null,
		{ message: "blocked_without_blocker", path: ["blocker"] },
	);
export type Output = z.infer<typeof Output>;

export const outputDefinition: RecordDefinition<Output> = {
	entity: "output",
	schema: Output,
	sectionList: ["summary", "decision", "remaining", "blocker", "suggestion"],
};
```

| Column | Where | Rule |
| ------ | ----- | ---- |
| `version` | frontmatter | The contract version, `1`, as in every record file. The reader of record files checks it. |
| `claim` | frontmatter | `completed` or `blocked`. A text and not an integer: the model writes it, and the worker maps it to `TaskStatus`. |
| `summary` | section | Required. What the agent did. |
| `decision` | section | Empty, or a list. Each item starts with `one-way:` or `two-way:` and then the decision. `DecisionList` parses the Markdown list, with no regular expression (plan ruling 45). |
| `remaining` | section | Empty, or what is left to do. |
| `blocker` | section | Required with the claim `blocked`. What stops the agent, and what it needs. |
| `suggestion` | section | Empty, or what a follow-up task should do. |

- The file has no `id`. It is not a record of a table: the worker reads it and writes the records (plan ruling 49). So `convention.test.ts` takes it in for the rules of names and types, and the assertion that a record has `id` keeps to the tables. A change of a check, level 2.
- A claim is not an outcome. The verification decides (plan ruling 40).
- No output file is a valid output. The worker reads it as `blocked` with empty sections.

### An example

```markdown
---
version: 1
claim: completed
---

## Summary

Added `GET /health`. It answers 200 with `{"status":"ok"}` and needs no token.

## Decision

- one-way: `/health` is a public path. It needs no token.
- two-way: The handler is in `server/src/health.ts`, next to the other routes.

## Remaining

## Blocker

## Suggestion

- Add `/health` to the check of the deployment.
```

The same task, when the agent cannot go on:

```markdown
---
version: 1
claim: blocked
---

## Summary

Read the routes of the server. Wrote no code.

## Decision

## Remaining

- The handler of `GET /health`, and its test.

## Blocker

The task asks for a public path. `AGENTS.md` says that every path needs a token. A human must rule which one holds.

## Suggestion
```

### The check, and the errors that go back

- `node --run contract validate-output <file>` checks one output file and prints one error code on each line, with its detail, as `validate` does for a root. Exit 0 when the file passes, 1 when it does not.
- The worker of slice 3 calls the same function. When the file breaks the schema, it sends these lines back to the agent (R21), by the way that D30 rules.
- The error codes follow the reader of record files of slice 1, for example `error.record.section.missing` with the detail of the column. The exact list is written with the tests.

## How the agent comes to write it (O2, as recommended)

The worker says it in its prompt first: the path, the form above, and the rule to write the file before the last answer. A client tool that takes the parts and writes the file comes when the numbers show that the agent forgets the file or breaks its form. This is the recommendation of #34. The former recommendation of this plan, an option of `agent prompt` that adds the text to the system prompt, falls away with R21: the agent process no longer reads the file.

## The claim and the hold time (O3, as recommended)

From #34: with the claim `completed`, the worker runs the verification at once and does not wait. The hold time of R4 of slice 5 is for the claim `blocked` and for no output file. R21 adds one step before: the worker checks the file by its schema first, and a file that breaks it goes back to the agent (D30) before any verification. This is work of slice 3. This layer only records it.

## Tests, written first

`e2e/agent-output.test.ts` runs the real commands with the shared setup of 2a. The fake reports a usage for each answer, as `fake-usage.ts` of T16 does.

| # | Case | Expected |
| - | ---- | -------- |
| 1 | Happy case: the models file gives the model a price. The prompt names the path of the output file. The fake scripts a `bash` call, a `write` of the output file of the first example, and a final text. | Exit 0. The first line is the session header of pi. The lines hold `tool_execution_start` and `tool_execution_end` for each call, one `turn_end` for each answer with the tokens that the fake sent and the cost from the price, and `agent_settled` with `aborted: false`. `validate-output` accepts the file with exit 0. |
| 2 | Edge case, no line holds an output before the guard: a `bash` call prints a marker text twice, 0.5 seconds apart | No line has the type `tool_execution_update`. After 2d merged: no line holds a secret that the guard took out. |
| 3 | Edge case, `validate-output` refuses a file that breaks the schema: an unknown claim, no frontmatter, a missing section, an empty `summary`, the claim `blocked` with an empty `blocker`, an item of `decision` with no door, a wrong `version` | Exit 1, and one error code for each, with the column in its detail. |
| 4 | Edge case, `validate-output` with no file at the path | Exit 1 with the error code of a missing file. The worker reads the same case as "no output file". |
| 5 | Edge case, an agent run that does not end normally: the fake answers with an HTTP error, a signal stops the agent run during a `bash` call that sleeps, a frozen container is killed | The HTTP error: exit 1 and `error.agent.prompt.failed` on the standard error. The signal: the last line is `agent_settled` with `aborted: true`, exit 1 and `error.agent.prompt.stopped`. The kill: no `agent_settled`, and `error.container.command.killed`. |
| 6 | Edge case, a model with no price in the models file | Each `turn_end` holds the tokens and a cost of 0. |

Case 5 shares the setup of cases 8 to 10 of 2a. The stop stays tested in `e2e/agent.test.ts`. This file only asserts on the lines.

### What changes in `e2e/agent.test.ts`

Each change below is a level 2 decision, because it changes an expectation in `e2e/` (rule 5). The pull request lists each one. The exact list is written after 2a, from the test that merged.

- Case 1: the standard output held the last text. It holds the event lines, and the last `message_end` of the role `assistant` holds the text.
- Cases 4, 8, 9 and 10: the standard error is the same. The standard output holds event lines.

No unit test and no integration test is planned, so `checks/e2e-first.json` gains no entry.

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ------ |
| `contracts/src/v1/output.ts` | New: the output file, and the events of pi that the contract relies on. Its own commit. |
| `contracts/src/v1/agent.ts` | The standard output of `prompt` and `run`. |
| `contracts/src/command.ts` | The subcommand `validate-output`. |
| `contracts/src/v1/convention.test.ts` | With O1: the list of record entities gains `output`, and the assertion that a record has `id` keeps to the tables. A change of a check, level 2. |
| `e2e/agent.test.ts` | The expectations above. |
| `docs/vocabulary.md` | `output`, `claim` and `output file`, from "New terms" of `5-dogfooding.md`, and `event line`. |
| `docs/slices/2-agent.md` | The rulings of O1, O2, O3, D23, D25 and D30, and the findings of the DbC run. |

## Steps

1. **After 2a and 2b.** Run the `dbc` skill on the contract of 2a and 2b, because this layer changes it. Raise any clause that is broken (rule 2).
2. **After 2a.** Write the exact list of the 2a cases whose expectation changes.
3. Open the issue and the branch `feat/#<issue>-agent-output` in a worktree under `.dev/`.
4. Write `e2e/agent-output.test.ts` and change the expectations of `e2e/agent.test.ts`. The tests fail.
5. Commit `contracts/src/v1/output.ts` and the change of `contracts/src/v1/agent.ts` on their own.
6. Change `agent prompt` and add `validate-output` until every case passes.
7. With D25 as recommended, merge after 2d, and check that no line holds what the guard of 2d took out. If 2d is not merged yet, wait for it.
8. Report in the shape of rule 8 and open the pull request. Its first line says that it touches a contract.

## Done when

- `node --run check` passes locally and in GitHub Actions.
- The human ruled O1, O2, O3, D23, D25 and D30, and approved the contract.
- The pull request is merged.

## Known cost

The event lines follow the version of pi. A release of pi that changes an event changes this contract. The version of pi is exact (R1), so the change comes with a pull request that raises it, and the tests of this layer fail first.
