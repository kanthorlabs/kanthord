# Slice 2e: output of an agent

Status: ruled by the human. Built, in issue #52. R21, R22, R24 to R30, R74 and R75 rule it. It needs 2a, starts after 2b, and runs in wave 3 next to 2d (R19). Layer 2f follows it (R38), then layer 2g (R88), and slice 3 starts after 2g. Layer 2g changed the reader of the output file and `validate-output`, in issue #72 (R88 to R93).

`2-agent.md` holds the trials and the rulings of slice 2. R16 rules that this layer is built.

This plan was written before R60. `agent prompt` is now the session entry, `agent/src/session.ts`: it is not a command, and `agent run` starts it. Each `agent prompt` below means the session entry.

## Source

The proposed form is the section "Output of an agent" of `.agents/plans/kanthord/5-dogfooding.md`, on `main` since #34 (`b366470`). Its open decisions O1, O2 and O3 were the open decisions of this layer. R26, R28 and R29 rule them, and R30 rules D23, which the detail of this plan found.

The output has three parts: the events, the end and the output file.

## Result

A worker reads what an agent run produces by a program. The agent run prints the events of pi as JSON lines, it ends with an exit code and an error line, and the agent writes an output file. A contract defines the three parts, and a program checks an output file by its schema.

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
- `contracts/src/command.ts`: a subcommand that checks an output file by its schema and prints each error code. The worker of slice 3 calls the same function. An E2E test needs a program to run (rule 11).
- `agent prompt`: it subscribes to the session and prints each event of pi (R25).
- `e2e/agent-output.test.ts`, a test file of its own.
- The expectations of the 2a cases in `e2e/agent.test.ts` that read the standard output. Each one is a level 2 change, listed in the pull request.

Out of scope:

- **The check of the output file inside the agent.** R21: the agent writes the file, and the worker or the client checks it.
- **Sending the errors back to the agent.** R21 asks for it, and R24 rules how: a message. The worker does it in slice 3. R19 of slice 3 changes how: the worker sends them back by one more `run` of the agent, after the settle.
- **An option of `agent prompt` for the path of the output file.** With R28, the worker names the path in its prompt, and the agent process needs to know neither the path nor the form. The former D27 falls away.
- **The hold time** (R29). It is work of the worker, in slice 3. This layer records the ruling. R34 of slice 3 removes the hold time.
- **The event of a message that was taken.** Layer 5a builds the message. Under R22 it is a new event only when pi gives none and it has a reader.
- **The session file.** Its format belongs to pi.

## The events (R22, R25, R30)

R22: the event lines reuse the events of pi. A new event is added only for what pi does not give, it answers a business question, and it names its reader. No reader, no new event.

**The form.** `agent prompt` prints the events of its pi session in the form of `pi --mode json`, documented in `docs/json.md` of pi 1.8.0: the session header first, then one JSON object on each line, with the names and the shapes of pi. `agent run` passes the lines on. The names of pi are in camelCase. They are names of pi, not of KanthorD, so plan ruling 26 does not apply to them.

**No filter** (R25). Every event of pi passes, `tool_execution_update` included. That one carries the output of a command while it streams, before the secret guard runs (T12). The human accepts it as a known limit: the file of the events passes the check before a publication (plan ruling 47) in slice 3. Every other event holds the output after the guard of 2d (T12).

**What each reader takes from the events of pi.** Each business question of "Output of an agent" has its answer in an event that pi gives:

| Business question | Reader | Event of pi |
| ----------------- | ------ | ----------- |
| Is the agent still active? | The worker, for its heartbeat | Any line |
| What did this turn cost, and is the limit reached? | The worker, for the limit of cost (plan ruling 58) | `turn_end`: `message.usage` with the tokens and `cost.total` (T16) |
| Which tool runs, and how did it end? | The orchestrator, through the file of the events | `tool_execution_start`, `tool_execution_end` with `isError` and `durationMs` |
| Will pi go on by itself? | The worker | `agent_settled`, with `aborted` |
| What did the agent answer last? | A person who reads the file | The last `message_end` with the role `assistant` |

**No new event in this layer** (R30). The proposal of #34 had two events that pi does not give:

- **The start.** The session header of pi is the first line already: the id of the session, the time and the working directory.
- **The end with its reason.** Its reader is the worker, which writes the error of the execution. The worker reads the exit code and the error line on the standard error, which 2a gives already. The orchestrator reads that error in the execution record, not in the events. So it has no reader of its own.

**The end, after this layer.**

- The exit code stays as 2a defines it: 0, 1 or 2.
- An error still writes its line to the standard error: the code and its detail.
- The error line is the only line on the standard error of `agent run`, and an exit with 0 prints nothing there (R74). The session entry writes a line feed before its error line, and `agent run` prints only the last line of the standard error of the container. While it reads, it keeps only that last line, and at most its last 1 MiB, so a command that floods the standard error cannot exhaust the memory of the host. A command of the agent can write to the standard error of the session entry (F34), and a process that it starts can outlive it. So the session entry, which is process 1 of the container, kills every other process of the container and waits until they end, for at most 1 second, before it writes its line feed and its error line. No command runs after the session entry ends.
- A stop by a signal ends the lines with `agent_settled` and `aborted: true`, and the error line says `error.agent.prompt.stopped`. A container that was killed ends the lines where it was killed, and `run` reports `error.container.command.killed`.
- The last text of the agent is the content of the last `message_end` with the role `assistant`. The former D26 falls away.

## The output file (O1, ruled as R26)

A Markdown file that the agent writes before it settles, at the path that the worker names in its prompt. It has the form of a record file (plan ruling 29), and every section always appears (plan ruling 42). The form is the table of "Output of an agent" in `5-dogfooding.md`, which no longer holds `claim`.

### No `claim` (R26)

The human ruled it out: it looks like a status. It also repeats the `blocker` section, it has two values like a boolean (plan ruling 28), and `docs/vocabulary.md` lists `claim` as a word not to say, for `lease`.

### The schema

Proposed for `contracts/src/v1/output.ts`, in the style of `task.ts`:

```ts
export const Output = z.strictObject({
	summary: SectionText,
	decision: DecisionList.nullable(),
	remaining: SectionText.nullable(),
	blocker: SectionText.nullable(),
	suggestion: SectionText.nullable(),
});
export type Output = z.infer<typeof Output>;

export const outputDefinition: RecordDefinition<Output> = {
	entity: "output",
	schema: Output,
	sectionList: ["summary", "decision", "remaining", "blocker", "suggestion"],
};
```

| Column | Where | Rule | What the worker does with it, from #34 |
| ------ | ----- | ---- | -------------------------------------- |
| `version` | frontmatter | The contract version, `1`, as in every record file. The reader of record files checks it. | |
| `summary` | section | Required. What the agent did. | The conclusion of the pull request |
| `decision` | section | Empty, or a list. Each item starts with `one-way:` or `two-way:` and then the decision. `DecisionList` parses the Markdown list, with no regular expression (plan ruling 45). | The decisions of the pull request (rule 1) |
| `remaining` | section | Empty, or what is left to do. | Not empty: the verdict `remaining` (R27). |
| `blocker` | section | Empty, or what stops the agent and what it needs. | Not empty: the verdict `blocker` (R27). |
| `suggestion` | section | Empty, or what a follow-up task should do. | The handoff, as a suggestion (plan ruling 10) |

- The file has no `id`. It is not a record of a table: the worker reads it and writes the records (plan ruling 49). So `convention.test.ts` takes it in for the rules of names and types, and the assertion that a record has `id` keeps to the tables. A change of a check, level 2.
- The output file is not an outcome. The verification decides (plan ruling 40).
- A missing output file is `incorrect` (R27): the worker asks the agent to write it.

### The output verdict (R26, R27)

The worker derives one value from the output file, by a fixed order. The first rule that holds gives the verdict:

1. **`incorrect`**: the file is missing, or it breaks the schema.
2. **`blocker`**: the `blocker` section is not empty.
3. **`remaining`**: the `remaining` section is not empty.
4. **`finished`**: otherwise. The agent ended its work with nothing left and nothing that blocks it. The verification judges it, and a later flow can add a review by an agent or a human. So the name says what the agent did, not whether the task is `completed`.

```ts
export const OutputVerdict = {
	incorrect: -3,
	blocker: -2,
	remaining: -1,
	finished: 1,
} as const;
export type OutputVerdict = (typeof OutputVerdict)[keyof typeof OutputVerdict];

export const checkOutputFile = (
	directory: string,
	pathname: string,
): OutputCheck => …
```

- **The values follow the sign of `TaskStatus`** (plan ruling 37): the success side is positive, the error side negative. They are not the numbers of `TaskStatus`: -2 and -3 there are `paused` and `discarded`, which the worker cannot reach.
- **It is computed, not stored.** A status column comes later, if the flows need one (R26).
- **It is the only door to a verdict** (R93). `checkOutputFile` reads the file once and returns `{ verdict, errorList, output }`: the error codes of an `incorrect` file, and the parsed output for `finished`, `blocker` and `remaining`, so the worker uses the text that it checked (R89). Layer 2g removed `outputVerdictOf`, which took a text.
- **`blocker` comes before `remaining`.** A file with both is `blocker`, and the text of `remaining` stays in the file for the handoff.
- **`suggestion` plays no part.** A suggestion is the second kind of handoff of plan ruling 10, and its flow is defined with the others.
- **It is not named `status`.** `status` is the term of a task (`docs/vocabulary.md`), and `state` is a word not to say for it.

What the worker does with each verdict, and the task status that follows. The task status comes from `outcomeOf` of `contracts/src/v1/outcome.ts`, which does not change: an execution with an error is `blocked`.

| Verdict | What the worker does | Error of the execution | Task status |
| ------- | -------------------- | ---------------------- | ----------- |
| `finished` | It runs the verification at once. | none | `completed` when every command passes, `blocked` otherwise |
| `blocker` | It hands off by the blocker flow at once (R34 of slice 3). | `error.output.verdict.blocker` | `blocked` |
| `remaining` | It hands off by the flow of remaining work at once (R34 of slice 3). | `error.output.verdict.remaining` | `blocked` |
| `incorrect` | The worker of layer 3c sends the errors back to the agent by one more `run`, after the settle, and asks it to fix the file (R21, R24, and R19 of slice 3). Its count is `OUTPUT_CHECK_LIMIT`, 2, apart from the count of the state check (R91 of slice 3). This stays between the worker and the agent. | none while it asks | the task stays `executing` |
| `incorrect`, after `OUTPUT_CHECK_LIMIT` send-backs | It ends the execution, with the codes of the last check as `{"code":[…]}` (R95 of slice 3). | `error.output.verdict.incorrect` | `blocked` |

- **`incorrect` stays inside** (R27). The worker and the agent settle it between them. It reaches the task only after the last try, as the error of the execution.
- **The error codes are a contract.** They join `contracts/src/v1/output.ts`, each one with three parts after `error`. The flows of a handoff read them to tell a blocker from remaining work.
- **A stopped agent run gets no verdict.** The limit flow of `5-dogfooding.md` applies to it.

### An example

```markdown
---
version: 1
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

- `node --run contract validate-output <directory> <pathname>` prints the verdict of the output file `<pathname>` below `<directory>` on the standard output: `finished`, `blocker`, `remaining` or `incorrect`. For `incorrect` it also prints one error code on each line of the standard error, with its detail, as `validate` does for a root, and exits with 1. It exits with 0 for the other three.
- `<directory>` is trusted: the source of a mount that holds only the output (R88). `<pathname>` is relative, and no part of it is empty, `.` or `..` (R91). Its file is opened without following a symbolic link at any level of `<pathname>` (R75, R91). A symbolic link is `error.output.file.symbolic_link`, a path that is not a regular file is `error.output.file.not_a_file`, a file over 1 MiB is `error.output.file.too_large`, and no file is `error.output.file.missing`. The agent writes the file and the worker reads it on the host, so a link would let the agent put a file of the host into the pull request.
- The worker of slice 3 calls the same function. For `incorrect`, it sends these lines back to the agent as a message, at most twice (R21, R24, R27). The message travels by the option of layer 2f.
- The error codes follow the reader of record files of slice 1 (`contracts/src/v1/record.ts`), with the scope `output`. The code names the column. The detail holds the column only where the reader puts it there, for example `error.output.column.unknown`. The list, written with the tests:

| Error code | When |
| ---------- | ---- |
| `error.output.file.missing` | No file at the path, or the path cannot be opened. The detail holds the reason of the system. `<directory>` that is a file, or a part of the pathname that is not a directory, gives the reason `ENOTDIR` (R91). |
| `error.output.file.malformed_pathname` | The pathname is empty, absolute, holds a part that is empty, `.` or `..`, or a NUL character (R92). The check throws it before any open and gives no verdict, and `validate-output` prints nothing on the standard output. `validate-output` refuses an empty argument first: it prints the usage and exits with 2. |
| `error.output.file.symbolic_link` | A part of the pathname is a symbolic link (R75, R91). |
| `error.output.file.not_a_file` | The path is not a regular file, for example a directory (R75). |
| `error.output.file.too_large` | The file is over 1 MiB (R75). |
| `error.output.file.carriage_return`, `error.output.file.null_character` | The text holds a carriage return that is not part of CRLF, or a NUL byte. |
| `error.output.frontmatter.missing`, `error.output.frontmatter.malformed` | No frontmatter, or one that is not a YAML map. |
| `error.output.version.unsupported` | `version` is not `1`. |
| `error.output.column.unknown` | A column in the frontmatter that the schema does not know, for example `claim`. |
| `error.output.<section>.not_a_key` | A section is written in the frontmatter. |
| `error.output.<section>.missing_section`, `error.output.<section>.duplicated_section`, `error.output.section.unknown`, `error.output.section.out_of_order`, `error.output.section.malformed_heading`, `error.output.body.text_before_section` | The sections break the form of a record file. |
| `error.output.summary.empty` | `summary` is empty. |
| `error.output.decision.not_a_list` | `decision` holds anything but one Markdown list. |
| `error.output.decision.missing_door` | An item of `decision` does not start with `one-way:` or `two-way:` followed by a text. |
| `error.output.<section>.unclosed_block` | `summary`, `decision`, `remaining` or `blocker` ends inside a block that is still open, for example a code fence, so the sections after it are read as its text (R85 of slice 1). Each section that it swallows is also `missing_section`. |
| `error.output.verdict.blocker`, `error.output.verdict.remaining`, `error.output.verdict.incorrect` | The error of an execution that the worker ends by the verdict (R27). `validate-output` never prints them. |

## How the agent comes to write it (R28)

The worker says it in its prompt first: the path, the form above, and the rule to write the file before the last answer. A client tool that takes the parts and writes the file comes when the numbers show that the agent forgets the file or breaks its form. This is the recommendation of #34. The former recommendation of this plan, an option of `agent prompt` that adds the text to the system prompt, falls away with R21: the agent process no longer reads the file.

## The verdict and the hold time (R29)

From #34, with the verdict of R27 in the place of `claim`: with `finished`, the worker runs the verification at once and does not wait. The hold time of R4 of slice 5 is for `blocker` and `remaining`. `incorrect` gets no hold time: the worker sends the errors back at once (R24). The flows of a handoff, defined later, can narrow it. This is work of slice 3. This layer only records it. R34 of slice 3 removes the hold time: `blocker` and `remaining` end the execution at once.

## Tests, written first

`e2e/agent-output.test.ts` runs the real commands with the shared setup of 2a. The fake reports a usage for each answer, as `fake-usage.ts` of T16 does.

| # | Case | Expected |
| - | ---- | -------- |
| 1 | Happy case: the models file gives the model a price. The prompt names the path of the output file. The fake scripts a `bash` call, a `write` of the output file of the first example, and a final text. | Exit 0. The first line is the session header of pi. The lines hold `tool_execution_start` and `tool_execution_end` for each call, one `turn_end` for each answer with the tokens that the fake sent and the cost from the price, and `agent_settled` with `aborted: false`. `validate-output` prints `finished` and exits with 0. |
| 2 | Edge case, a command that streams its output: a `bash` call prints a marker text twice, 0.5 seconds apart | The lines hold the `tool_execution_update` of pi with the marker, as pi gives it (R25). The contract passes every event, and this case fails when a filter drops one. The test splits the output into lines on a line feed only: a JSON text can hold U+2028 and U+2029, and a reader that splits on them cuts a line in two (`docs/rpc.md` of pi). |
| 3 | Edge case, `validate-output` refuses a file that breaks the schema: no frontmatter, a column in the frontmatter that the schema does not know, a missing section, an empty `summary`, an item of `decision` with no door, a wrong `version` | `incorrect` and exit 1, and one error code for each, with the column in its detail. |
| 4 | Edge case, `validate-output` with no file at the path, and a path that it must not read (R75): a symbolic link to a valid output file, a directory, a file over 1 MiB | `incorrect` and exit 1, with the error code of each: `missing`, `symbolic_link`, `not_a_file` and `too_large`. A file of exactly 1 MiB is read. |
| 5 | Edge case, an agent run that does not end normally: the fake answers with an HTTP error, a signal stops the agent run during a `bash` call that sleeps, a frozen container is killed | The HTTP error: exit 1 and `error.agent.prompt.failed` on the standard error. The signal: the last line is `agent_settled` with `aborted: true`, exit 1 and `error.agent.prompt.stopped`. The kill: no `agent_settled`, and `error.container.command.killed`. |
| 6 | Edge case, a model with no price in the models file | Each `turn_end` holds the tokens and a cost of 0. |
| 7 | Edge case, each verdict that is not `finished` (R27): a file with a blocker, a file with remaining work, a file with both, and a file with a suggestion only | `validate-output` exits with 0 each time and prints `blocker`, `remaining`, `blocker` and `finished`. |
| 8 | Edge case, a command of the agent writes a line with an error code to `/proc/1/fd/2`, the standard error of the session entry (R74, F34): once before the text `done`, once without a line feed before an HTTP error, from a process in its own session that writes the line in a loop before an HTTP error, and 64 MiB without a line feed before an HTTP error, with `agent run` under a heap limit of 32 MB | After `done`: exit 0 and nothing on the standard error. After the HTTP error: exit 1, and the standard error is exactly one line, `error.agent.prompt.failed` with its detail. |

The suite runs one agent run at a time, and `e2e/agent.test.ts` and `e2e/agent-mount.test.ts` now run at most 4 each, as `e2e/agent-secret-guard.test.ts` does since #49. With every test of those two suites at once, about 30 agent containers ran together: the gate reached 3840 MB of the 3894 MB of the Podman VM on the Mac, where its OOM killer ended a container, and on the runner of GitHub Actions a test with a limit of 10 seconds went over it in 3 of 4 runs. With the limit the gate peaks at about 3000 MB and takes the same time, about 72 seconds on the Mac. Case 5 shares the setup of cases 8 to 10 of 2a. The stop stays tested in `e2e/agent.test.ts`. This file only asserts on the lines.

### What changes in `e2e/agent.test.ts`

Each change below is a level 2 decision, because it changes an expectation in `e2e/` (rule 5). The pull request lists each one. Written after 2a, from the test on `main` at `1839d7c`.

- Case 1, the happy case: the standard output held the last text. It holds the event lines, and the last `message_end` of the role `assistant` holds the text.
- The case of R72, the memory limit: the same change as case 1.
- Case 4, a failed agent run: the standard output was empty for each failure. For the HTTP error it holds the event lines, the session header first. For the three failures of the models file it stays empty: no session opens.
- Cases 8, 9 and 10 assert nothing on the standard output, so they do not change.

`e2e/agent-mount.test.ts` of 2b read the standard output too. Each change is a level 2 decision of the same kind:

- Its happy case, `assertAccepted`, and the case of a credential from a variable: the standard output was `done`. The last `message_end` of the role `assistant` holds `done`.
- `assertRefused` keeps an empty standard output: no container starts.

No unit test and no integration test is planned, so `checks/e2e-first.json` gains no entry.

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ------ |
| `contracts/src/v1/output.ts` | New: the output file, the output verdict and its three error codes, and the events of pi that the contract relies on. Its own commit. |
| `contracts/src/v1/agent.ts` | No change. The standard output of `run` is the event lines that `contracts/src/v1/output.ts` lists, and the standard error keeps its one error line (R74). |
| `contracts/src/command.ts` | The subcommand `validate-output`. |
| `contracts/src/v1/convention.test.ts` | With R26: the list of record entities gains `output`, and the assertion that a record has `id` keeps to the tables. A change of a check, level 2. |
| `e2e/agent.test.ts`, `e2e/agent-mount.test.ts` | The expectations above. |
| `docs/vocabulary.md` | `output` and `output file`, from "New terms" of `5-dogfooding.md`, `event line`, `output verdict` and `finished` (R27). `claim` does not enter (R26). |
| `.agents/plans/kanthord/2-agent.md` | The findings of the DbC run, R74 and R75. |
| `.agents/plans/kanthord/2a-agent-in-container.md` | The output of exit code 0 is the event lines of 2e. |

## Steps

1. **After 2a and 2b.** Run the `dbc` skill on the contract of 2a and 2b, because this layer changes it. Raise any clause that is broken (rule 2). → Done: F34, ruled as R74. The plan of this layer gained R75 at the same time.
2. **After 2a.** Write the exact list of the 2a cases whose expectation changes. → Done, above.
3. Open the issue and the branch `feat/#<issue>-agent-output` in a worktree under `.dev/`.
4. Write `e2e/agent-output.test.ts` and change the expectations of `e2e/agent.test.ts`. The tests fail. Commit nothing yet.
5. Change `agent prompt` and add `validate-output` until every case passes.
6. Commit `contracts/src/v1/output.ts` and the change of `contracts/src/v1/agent.ts` on their own, then the tests with the code that makes them pass. No commit holds a test that fails.
7. If 2d merged first, check that no line but `tool_execution_update` holds what the guard of 2d took out. If 2d did not merge first, the pull request says that 2d must check it. → 2d did not merge first: the pull request of 2d checks it.
8. Report in the shape of rule 7 and open the pull request. Its first line says that it touches a contract.

## Done when

- `node --run check` passes locally and in GitHub Actions.
- The human approved the contract.
- The pull request is merged.

## Known cost

The event lines follow the version of pi. A release of pi that changes an event changes this contract. The version of pi is exact (R1), so the change comes with a pull request that raises it, and the tests of this layer fail first.

## Known limit

A command of the agent can add an event line or break one, because it runs as root next to the session entry and can write to `/proc/1/fd/1` (F34). The human accepts it (R74). The event lines are what the agent process reports. A limit of cost that holds against the agent counts the usage outside the container, at a proxy of the model provider, in slice 4 or later.

`tool_execution_update` holds the output of a command before the secret guard of 2d runs (T12). The human accepts it (R25). So the file of the events can hold a secret that the model and the session file never saw. The check before a publication of slice 3 (plan ruling 47) is what keeps it from being published. A reader that watches the events while the agent runs, for example the orchestrator, sees it.
