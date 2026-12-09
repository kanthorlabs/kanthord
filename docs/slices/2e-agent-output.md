# Slice 2e: output of an agent

Status: planned, detailed on 2026-12-09. Not ruled: D21 to D28 of `2-agent.md` are open. Not started. It needs 2a, starts after 2b, and runs in wave 3 next to 2d (R19). Slice 3 starts after it.

`2-agent.md` holds the trials and the rulings of slice 2. R16 rules that this layer is built.

## Result

A worker reads what an agent run produces by a program. The agent run prints one JSON line for each event, it ends with a reason, and the agent writes an output file with its claim. A contract defines the three parts.

## Why

Layer 2a gives the last text of the agent and an exit code. Plan ruling 59 asks for a contract of what an agent produces for its worker. The ruling is in pull request #34, which is not on `main` yet. Its document `docs/slices/5-dogfooding.md` holds the proposal of the form, under "Output of an agent". The reasons that it gives:

- **The limit of cost** (plan ruling 58). The worker stops an execution at its limit, so it must know the cost while the agent runs.
- **The pull request** (plan ruling 57). The worker makes it, so it needs what the agent did and each decision with its door.
- **The end.** The worker must know whether the agent says that it is done or that it cannot go on.

## What the trials showed

The trial that the outline asked for ran on 2026-12-09 as T12. The answers, with T13, T14 and T16:

- **`tool_execution_end` holds the output after a `tool_result` handler changed it.** So do `message_end`, `turn_end` and `agent_end` (T12).
- **`tool_execution_update` holds the output before any handler, while it streams** (T12). An event built from it would carry what the guard of 2d takes out.
- **A `tool_result` handler that throws leaves the output as it was,** in every event after it (T13).
- **`details` of a result can hold a secret** that the content does not show: the kept part of a cut output, and the diff of an `edit` (T14).
- **`turn_end` holds the usage of its turn** in the assistant message: the tokens, and a cost from the prices of the models file (T16, and T11 of #34).
- **`agent_settled` holds `aborted`.** A call that did not run ends with `tool_execution_end` with `isError` and no `durationMs` (T13).

So an event that holds no output of a tool call needs no guard and no order between 2d and 2e. D25 recommends it.

## Scope

In scope:

- `contracts/src/v1/output.ts`: the schemas of the event lines and of the output file. A contract file of its own, because 2d runs at the same time. Its own commit.
- `contracts/src/v1/agent.ts`: the standard output of `agent prompt` and `agent run` becomes the event lines, the option and the error codes of D27, and the error code of D28.
- `agent prompt`: it subscribes to the session, prints each event, checks the output file after the settle, and adds the instruction of D22 to the system prompt.
- `e2e/agent-output.test.ts`, a test file of its own.
- The expectations of the 2a cases in `e2e/agent.test.ts` that read the standard output. Each one is a level 2 change, listed in the pull request.

Out of scope:

- The event of a message that was taken. Layer 5a builds the message and adds that event.
- What the worker does with the output: the limit of cost, the records, the handoff. That is slice 3.
- The session file. Its format belongs to pi, and it is not part of this contract.
- A client tool that writes the output file (D22).

## The form, as proposed

Each part below is a proposal. The decision that rules it is named. Every name is in snake_case and singular (plan rulings 26 and 32), and a time is an integer in epoch milliseconds with `_at` (plan rulings 28 and 39). No column is a boolean: where pi gives a boolean, the event type says it.

### The event lines (D23, D24, D25)

`agent prompt` prints one JSON object on each line of its standard output. `agent run` passes the lines on. Every line has `type` and `created_at`.

| `type` | From the event of pi | Other columns |
| ------ | -------------------- | ------------- |
| `start` | after the session is created, before the prompt | `version`: the contract version. `model`: `<provider>/<model>`. |
| `turn` | `turn_end` | `number`: the turn, from 1. `input_token`, `output_token`, `cache_read_token`, `cache_write_token`: integers. `cost`: the cost of the turn in USD, as pi computes it from the models file. |
| `tool_start` | `tool_execution_start` | `tool_call`: the id that pi gives the call. `tool`: the name of the tool. |
| `tool_end` | `tool_execution_end`, when the call did not fail | `tool_call`, `tool`, `duration_ms`. |
| `tool_fail` | `tool_execution_end`, when the call failed, was blocked or was aborted | `tool_call`, `tool`, and `duration_ms` when the tool ran. |
| `settle` | `agent_settled` | none |
| `end` | after the settle, or after a stop | `error_code`: the error code, absent when the agent run ended normally. `text`: the last text of the agent, empty when there is none. |

- `tool_call` is not named `tool_call_id`: a name that ends with `_id` holds an id of KanthorD (plan ruling 27), and the convention check of slice 1 asks for it.
- No event holds the arguments or the output of a tool call (D25). The session file holds them.
- No event comes from `message_update`, `message_end` or `tool_execution_update`. The first two hold every message, the system prompt included. The third holds the output before the guard (T12).
- The schema of each line passes `checkConvention` of `contracts/src/v1/convention.ts`, as a record does.

### The end (D26)

- The exit code stays as 2a defines it: 0, 1 or 2.
- On exit 0 the last line is `end` with no `error_code`.
- On exit 1 after the `start` line, the last line is `end` with `error_code`, and the standard error still holds the line of 2a with the code and its detail.
- An error before the session starts prints no event, only the line on the standard error: an unknown model, a missing models file, a refused option.
- A stop by a signal prints `end` with `error.agent.prompt.stopped`. A container that was killed prints no `end`: the `run` process still reports `error.container.command.killed` on the standard error.
- A usage error (exit 2) prints no event either.

### The output file (D21, D27, D28)

A Markdown file that the agent writes before it settles, at the path of the option `--output <file>` of `agent prompt`. It has the form of a record file (plan ruling 29), and every section always appears (plan ruling 42).

```
---
version: 1
claim: completed
---

# summary

# decision

# remaining

# blocker

# suggestion
```

| Part | Form | What the worker does with it, from #34 |
| ---- | ---- | -------------------------------------- |
| `claim` | `completed` or `blocked` | `completed`: it runs the verification. `blocked`: it holds the execution open for a message, and then ends it. |
| `summary` | What the agent did | The conclusion of the pull request |
| `decision` | Each decision with its door: `one-way` or `two-way` | The decisions of the pull request (rule 1) |
| `remaining` | What is left to do | The handoff |
| `blocker` | What stops the agent, and what it needs | The handoff, as a blocker (plan ruling 10) |
| `suggestion` | What a follow-up task should do | The handoff, as a suggestion (plan ruling 10) |

- A claim is not an outcome. The verification decides (plan ruling 40).
- No output file is a valid output. An agent that was stopped wrote none.
- The agent still writes no record (plan ruling 49). The output file is the input of the worker.
- `agent prompt` reads the file after the settle and checks it by its schema, with the parser of record files of slice 1 (D28). A file that breaks it ends the agent run with exit 1 and `error.agent.output.malformed`. The worker checks it again when it reads it.
- `--output` is an absolute path in the container, or `agent prompt` exits with 1 and `error.agent.output.path_malformed`. Its directory exists and can be written, or `agent prompt` exits with 1 and `error.agent.output.directory_unwritable`. Both are checked before the session starts. Without the option, the agent is not asked to write a file, and none is read.

### How the agent comes to write it (D22)

With `--output`, `agent prompt` adds a fixed text to the system prompt: the path, the form above, and the rule to write the file before the last answer. The worker does not have to know the form. A client tool that takes the parts and writes the file comes later, when the numbers show that the agent forgets the file or breaks its form (#34, O2).

## Tests, written first

`e2e/agent-output.test.ts` runs the real commands with the shared setup of 2a. The fake reports a usage for each answer, as `fake-usage.ts` of T16 does. Each event line is checked by the schema of the contract, in the test.

| # | Case | Expected |
| - | ---- | -------- |
| 1 | Happy case: the models file gives the model a price. The fake scripts a `bash` call, a `write` of the output file with the claim `completed` and each section, and a final text. | Exit 0. The lines are, in order: `start`, `tool_start`, `tool_end`, `turn`, `tool_start`, `tool_end`, `turn`, `turn`, `settle`, `end`. Each `turn` holds the tokens that the fake sent and the cost from the price. `end` holds the final text and no error code. The output file passes its schema. The system prompt that the fake received names the path of the output file. |
| 2 | Edge case, no event holds the output of a tool call: a `bash` call prints a marker text, and a `read` reads a file that holds another one | No line of the standard output holds either marker. The fake received both. |
| 3 | Edge case, a call that fails: a `bash` command that exits with 3, a `read` of a file that is not there, a call to a tool that does not exist | One `tool_fail` for each. `duration_ms` is there for the first two and absent for the third. |
| 4 | Edge case, the output file: none, one that breaks its schema (an unknown claim, a missing section, no frontmatter), and an agent run with no `--output` | No file: exit 0. A broken file: exit 1, `end` with `error.agent.output.malformed`. No option: exit 0, and the system prompt names no output file. |
| 5 | Edge case, an agent run that does not end normally: the fake answers with an HTTP error, a signal stops the agent run during a `bash` call that sleeps, a container is frozen and killed | The HTTP error: exit 1, `end` with `error.agent.prompt.failed`. The signal: exit 1, `end` with `error.agent.prompt.stopped`, and no output file. The kill: no `end` line, and `error.container.command.killed` on the standard error. |
| 6 | Edge case, a model with no price in the models file | Each `turn` holds the tokens and a cost of 0. |
| 7 | Edge case, a refused option: `--output` that is not absolute, in a directory that does not exist, on a read-only mount | Exit 1 with `error.agent.output.path_malformed` for the first, and `error.agent.output.directory_unwritable` for the two others. No event line and no request to the fake. |

Case 5 shares the setup of cases 8 to 10 of 2a. The stop of 2a stays tested in `e2e/agent.test.ts`. This file only asserts on the lines.

### What changes in `e2e/agent.test.ts`

Each change below is a level 2 decision, because it changes an expectation in `e2e/` (rule 5). The pull request lists each one. The exact list is written after 2a, from the test that merged.

- Case 1: the standard output held the last text. It holds the event lines, and `end` holds the text.
- Case 4: the standard error is the same. The standard output holds `end` with the error code.
- Cases 8, 9 and 10: the standard error is the same. The standard output holds `end` for 8 and 9, and no `end` for 10.

No unit test and no integration test is planned, so `checks/e2e-first.json` gains no entry.

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ------ |
| `contracts/src/v1/output.ts` | New: the event lines and the output file. Its own commit. |
| `contracts/src/v1/agent.ts` | The standard output of `prompt` and `run`, the option `--output`, and three error codes: `error.agent.output.malformed`, `error.agent.output.path_malformed` and `error.agent.output.directory_unwritable`. |
| `contracts/src/v1/convention.test.ts` | With D21: the list of record entities gains `output`, and the assertion that a record has `id` keeps to the tables. A change of a check, level 2. |
| `e2e/agent.test.ts` | The expectations above. |
| `docs/vocabulary.md` | `output`, `claim`, `event line`, `output file`, from the list of new terms in #34. |
| `docs/plan.md` | Nothing, unless #34 merged first: then plan ruling 59 names this contract. |
| `docs/slices/2-agent.md` | The rulings of D21 to D28, and the findings of the DbC run. |

## Steps

1. **After 2a and 2b.** Run the `dbc` skill on the contract of 2a and 2b, because this layer changes it. Raise any clause that is broken (rule 2).
2. **After 2a.** Write the exact list of the 2a cases whose expectation changes.
3. Open the issue and the branch `feat/#<issue>-agent-output` in a worktree under `.dev/`.
4. Write `e2e/agent-output.test.ts` and change the expectations of `e2e/agent.test.ts`. The tests fail.
5. Commit `contracts/src/v1/output.ts` and the change of `contracts/src/v1/agent.ts` on their own.
6. Change `agent prompt` until every case passes.
7. If 2d merged first and D25 lets an event hold an output, check that no event holds what the guard took out. If 2d did not merge first, the pull request says that 2d must check it.
8. Report in the shape of rule 8 and open the pull request. Its first line says that it touches a contract.

## Done when

- `node --run check` passes locally and in GitHub Actions.
- The human ruled D21 to D28 and approved the contract.
- The pull request is merged.
