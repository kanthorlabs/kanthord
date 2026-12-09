# Slice 2d: secret guard on command output

Status: planned, detailed on 2026-12-09. R33 rules D18. Not ruled: D19 and D20 of `2-agent.md` are open. Not started. It needs 2c, and it runs in wave 3 next to 2e (R19).

`2-agent.md` holds the trials and the rulings of slice 2. R12 rules that this layer is built.

## Result

The output of a `bash` call that holds a secret reaches neither the model nor the session file. With D19 ruled as recommended, the same holds for the result of every tool call, `read` included.

## Why

In trial T5 a scripted `bash` call printed the file that `read` had refused. A guard on `read` alone does not hold. The session file of an agent run becomes an evidence in slice 3, and an evidence is published (plan ruling 47). A secret in the session file would be published with it.

The trials of 2026-12-09 add three facts (T12 to T14):

- **The content of a result is not all of it.** A result also has `details`, which pi writes to the session file and never sends to the model. A `bash` output that pi cut holds its kept part a second time in `details.truncation.content`. An `edit` holds a diff and a patch in `details`, with the lines around the change. A guard that replaces the content alone leaves the secret in the session file in both cases (T14).
- **pi passes the output on when the guard throws.** A `tool_result` handler that throws leaves the result as it was, and it reaches the model, the session file and every event (T13). So the guard catches its own error, and the fail-closed rule is in our code, not in pi.
- **The change reaches everything after it.** What a `tool_result` handler returns is what `tool_execution_end`, `message_end`, `turn_end`, `agent_end`, the session file and the next request hold (T12). Only `tool_execution_update` comes before, with the output as it streams. That one is a known limit of the events of 2e (R25).

## Scope

In scope:

- A `tool_result` handler in `agent/src/extension/secret-guard.ts`, next to the `tool_call` handler of 2c. It uses the scanner of 2c on the text of the result.
- `e2e/agent-secret-guard-output.test.ts`, a test file of its own.
- With D20 ruled as recommended, one unit test and its entry in `checks/e2e-first.json`.

Out of scope:

- The events of 2e. Layer 2e runs at the same time. The event lines of 2e pass every event of pi, and `tool_execution_update` carries the output of a command before this guard runs (R25). That is a known limit, accepted by the human. The other events hold the output after this guard (T12). Neither layer waits for the other.
- A secret that a command encodes, for example with `base64`. See "Known limit".
- `contracts/`. No program reads the reason.

## What the guard does

1. It runs on every tool result, `read` included (D19). The guard of 2c still refuses a read before it runs. The guard of 2d checks the text that the read returned, because a file can change between the two (T18). With D19 ruled for `bash` alone, it runs on `bash` only, and cases 5 and 7 below leave the plan.
2. It gives the scanner of 2c each text of the result: each text part of the content, and each string inside `details`, at any depth. Each one is scanned as a text of its own, so that a line stays a line. The JSON of `details` is not scanned as one text: it holds a line feed as `\n` and a quote as `\"`, and the kinds that need the start of a line or a quote would miss. The exemptions of a variable and of a value hold, as for a file. The exemptions of a path hold only for `read`, on the real path of its input (D32), so that a fixture that 2c lets through is not taken out here. Any other output has no path.
3. When the scanner finds a secret, the guard returns a new content with one text, the reason, and `details` as an empty object. `isError` stays. The model knows that the call ran and that its output was taken out.
4. When the scan throws, it does the same with the reason of a failure.
5. When the scanner finds nothing, it returns nothing, and pi keeps the result.

The reasons keep the text of `claude-bash.sh` (R11):

- `secret-guard: command output contains possible sensitive data: <label> (lines <n>); <label> (lines <n>). Output redacted.`
- `secret-guard: output redacted because the scan failed.`

For a tool other than `bash`, `command output` becomes `tool output`. Level 3.

A `bash` output that pi cut is also kept whole in a temporary file, and `details.fullOutputPath` names it. The model can ask to read that file, and the guard of 2c scans it like any file. On a find the guard of this layer drops `details`, and the path with it.

## Tests, written first

`e2e/agent-secret-guard-output.test.ts` runs the real commands with the shared setup of 2a. For each test the fake scripts the calls and a final text. Each case asserts on two places: the request that the fake receives after the call, and the session file. The values are split in the test file, as in 2c.

| # | Case | Source | Expected |
| - | ---- | ------ | -------- |
| 1 | Happy case: a `bash` call prints a file that holds a private key, and a second `bash` call prints a clean text | `test.sh` lines 129, 132 | The fake receives the reason for the first call and the clean text for the second. The session file holds no value. The reason names `Private key` and holds no value. |
| 2 | Edge case, each way a command prints a secret: on the standard error, an AWS key on the standard output, a command that exits with 3 after it printed the secret | `test.sh` lines 130, 131, 134, 140, and T12 | The reason in each case, with no value. The call that exited with 3 is still a failed call. |
| 3 | Edge case, a fixture variable is kept: `E2E_PASSWORD` with a value | `test.sh` line 133 | The output reaches the fake as it is. |
| 4 | Edge case, a cut output: a command prints 5000 lines and the secret on the last one, and a second command prints the secret on the first line and then 5000 lines. Then the fake scripts a `read` of the file that `details.fullOutputPath` names. | T14, and the cut of pi | The first output is replaced, and the session file holds the value in no place, `details` included. The second output reaches the model without the secret. The `read` of the full output is refused by the guard of 2c. |
| 5 | Edge case, a tool other than `bash` (D19): an `edit` of a file that holds an AWS key on the line above the change | T14 | The fake receives the reason. The session file holds the value in no place, `details` included. The file on the mount holds the change. |
| 6 | Edge case, an output with a NUL byte and a secret (R33) | T15 | The reason. |
| 7 | Edge case, a `read` that the guard of 2c let through (D19): a `read` of a symbolic link under `e2e/` that points at a file with an AWS key (T19), and a `read` of a real fixture under `e2e/` with a key | T19, D32 | With D32 as recommended, 2c refuses the first read. The fixture reaches the fake as it is. The race of T18 has no case: no test can order two calls that pi runs at the same time. The guard of 2d covers it whatever the order. |

What is not ported, and why:

- `test.sh` line 137, the other fields stay: pi has no such field. Case 2 asserts that a failed call stays failed.
- `test.sh` lines 144 and 145, invalid input and a missing response: the input of a `tool_result` handler is an object that pi built.
- `test.sh` line 141, the scan fails: no input makes the scan of a text throw, because pi cuts an output to 50 KB before the handler sees it. See D20.

So 8 of the 11 cases of `test.sh` are ported as E2E cases, and the failure of a scan is a unit test when D20 is ruled as recommended.

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ------ |
| `checks/e2e-first.json` | With D20: one entry, the unit test of the failure of a scan, kind `unit`, with the reason that no input of a program makes the scan of a text throw. |
| `docs/slices/2-agent.md` | The rulings of D19 and D20. |
| `docs/vocabulary.md` | Nothing new: 2c adds the terms. |

`AGENTS.md`, `contracts/`, `package.json` and the workflows do not change.

## Steps

1. Check that 2c is merged.
2. Open the issue and the branch `feat/#<issue>-secret-guard-on-command-output` in a worktree under `.dev/`.
3. Write `e2e/agent-secret-guard-output.test.ts`. The tests fail. With D20, write the unit test too.
4. Add the `tool_result` handler until every case passes. Touch only `agent/src/extension/` and the test files.
5. If 2e merged first, check that no event line but `tool_execution_update` holds what the guard took out.
6. Report in the shape of rule 8 and open the pull request.

## Done when

- `node --run check` passes locally and in GitHub Actions.
- The human ruled D19 and D20.
- The pull request is merged.

## Known limit

- A command that encodes its output passes, for example with `base64`. The guard lowers the chance that a secret leaks by accident. It is not a boundary. The boundary is the mount list.
- A kind that needs the start of a line can miss inside a diff. The diff of an `edit` puts a line number in front of each line, and its patch puts `+` or `-` there. Kind 13, a secret in an env file, then does not match the changed line. The other kinds do not need the start of a line.
