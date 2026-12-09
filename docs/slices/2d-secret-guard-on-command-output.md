# Slice 2d: secret guard on command output

Status: planned, detailed on 2026-12-09. R33 to R37 rule it. No decision of this layer is open. Not started. It needs 2c, and it runs in wave 3 next to 2e (R19).

`2-agent.md` holds the trials and the rulings of slice 2. R12 rules that this layer is built.

## Result

The output of a `bash` call that holds a secret reaches neither the model nor the session file. The same holds for the result of every tool call, `read` included (R34). `details` keep their form, with each secret redacted, because the self-improvement reads them.

## Why

In trial T5 a scripted `bash` call printed the file that `read` had refused. A guard on `read` alone does not hold. The session file of an agent run becomes an evidence in slice 3, and an evidence is published (plan ruling 47). A secret in the session file would be published with it.

The trials of 2026-12-09 add three facts (T12 to T14):

- **The content of a result is not all of it.** A result also has `details`, which pi writes to the session file and never sends to the model. A `bash` output that pi cut holds its kept part a second time in `details.truncation.content`. An `edit` holds a diff and a patch in `details`, with the lines around the change. A guard that replaces the content alone leaves the secret in the session file in both cases (T14).
- **pi passes the output on when the guard throws.** A `tool_result` handler that throws leaves the result as it was, and it reaches the model, the session file and every event (T13). So the guard catches its own error, and the fail-closed rule is in our code, not in pi.
- **The change reaches everything after it.** What a `tool_result` handler returns is what `tool_execution_end`, `message_end`, `turn_end`, `agent_end`, the session file and the next request hold (T12). Only `tool_execution_update` comes before, with the output as it streams. That one is a known limit of the events of 2e (R25).

## Scope

In scope:

- A `tool_result` handler in `agent/src/extension/secret-guard.ts`, next to the `tool_call` handler of 2c. It uses the scanner of 2c on the text of the result.
- `redactSecret` in `contracts/src/v1/secret.ts`, which 2c creates (R36). It replaces exactly the matches that the scanner reports, so the redaction and the guard detect the same thing (R34). This layer adds the error code `error.secret.output.redacted` to that contract file.
- `e2e/agent-secret-guard-output.test.ts`, a test file of its own.
- `agent/src/extension/secret-guard.test.ts`, a unit test of the three failure paths, and its entry in `checks/e2e-first.json` (R37).

Out of scope:

- The events of 2e. Layer 2e runs at the same time. The event lines of 2e pass every event of pi, and `tool_execution_update` carries the output of a command before this guard runs (R25). That is a known limit, accepted by the human. The other events hold the output after this guard (T12). Neither layer waits for the other.
- A secret that a command encodes, for example with `base64`. See "Known limit".

## What the guard does

1. It runs on every tool result, `read` included (R34). The guard of 2c still refuses a read before it runs. The guard of 2d checks the text that the read returned, because a file can change between the two (T18).
2. It gives the scanner of 2c each text of the result: each text part of the content, and each string inside `details`, at any depth. Each one is scanned as a text of its own, so that a line stays a line. The JSON of `details` is not scanned as one text: it holds a line feed as `\n` and a quote as `\"`, and the kinds that need the start of a line or a quote would miss. The exemptions of a variable and of a value hold, as for a file. The exemptions of a path hold only for `read`, on the real path of its input (R35), so that a fixture that 2c lets through is not taken out here. Any other output has no path.
3. When the scanner finds a secret in the content, the guard replaces the content with one text, the reason: `error.secret.output.redacted` with its detail (R36). `isError` stays. The model knows that the call ran and that its output was taken out.
4. When the scanner finds a secret in a string of `details`, the guard redacts that string: each match that the scanner reports becomes `redacted.secret.<kind>`, and the rest of the string stays (R36). Every other field of `details` stays as pi wrote it. A redacted `patch` is for reading, not for applying.
5. After the redaction, the guard scans each string of `details` again. When a match is left, or when the redaction throws, it removes `details` entirely. So a session file never holds a match of the scanner, and a fault of the redaction fails closed.
6. When the scan of the content throws, the content gets `error.secret.scan.failed`, and `details` are removed.
7. When the scanner finds nothing, the guard returns nothing, and pi keeps the result.

### The redaction (R34)

The human ruled that the redaction matches the detection of the guard. So the two share one function:

- **`secretMatchListOf` of the contract returns each match**, not only the kinds and the lines: its kind, its line, and where it starts and ends in that line of the original text. The reason of 2c is built from that list.
- **The redaction replaces those spans** and nothing else. A match that an exemption drops is not replaced, for example a value that starts with `test_`.
- **The mask of the fixture variables keeps the positions.** `scan.sh` removes the value of an `E2E_`, `TEST_` or `DEBUG_` variable before it matches. The port marks it as masked instead, so that a position in the masked line is a position in the original line.
- **The marker is a code, never the value** (R36): `redacted.secret.<kind>`, for example `aws_key=redacted.secret.aws_access_key_id` in a diff. A reader can search for it, and no pattern of the scanner matches it, which the scan of step 5 checks. The form is in the contract.
- **The content stays replaced by the reason**, as the human ruled for the content. Only `details` are redacted.

The reason is an error code with its detail as JSON, as in 2c (R36). `claude-bash.sh` gave an English text, which the port no longer prints.

| Error code | When | Detail |
| ---------- | ---- | ------ |
| `error.secret.output.redacted` | The content of a tool result holds a secret | `tool`: the name of the tool. `secret`: one item for each kind, with `kind` and `line`. |
| `error.secret.scan.failed` | The scan of the content throws | `tool` |

A `bash` output that pi cut is also kept whole in a temporary file, and `details.fullOutputPath` names it. The path is not a secret, and it stays. The model can ask to read that file, and the guard of 2c scans it like any file.

## Tests, written first

`e2e/agent-secret-guard-output.test.ts` runs the real commands with the shared setup of 2a. For each test the fake scripts the calls and a final text. Each case asserts on two places: the request that the fake receives after the call, and the session file. The values are split in the test file, as in 2c.

| # | Case | Source | Expected |
| - | ---- | ------ | -------- |
| 1 | Happy case: a `bash` call prints a file that holds a private key, and a second `bash` call prints a clean text | `test.sh` lines 129, 132 | The fake receives the reason for the first call and the clean text for the second. The session file holds no value. The reason names `Private key` and holds no value. |
| 2 | Edge case, each way a command prints a secret: on the standard error, an AWS key on the standard output, a command that exits with 3 after it printed the secret | `test.sh` lines 130, 131, 134, 140, and T12 | The reason in each case, with no value. The call that exited with 3 is still a failed call. |
| 3 | Edge case, a fixture variable is kept: `E2E_PASSWORD` with a value | `test.sh` line 133 | The output reaches the fake as it is. |
| 4 | Edge case, a cut output: a command prints 5000 lines and the secret on the last one, and a second command prints the secret on the first line and then 5000 lines. Then the fake scripts a `read` of the file that `details.fullOutputPath` names. | T14, and the cut of pi | The first output is replaced. In the session file, `details.truncation.content` holds `redacted.secret.aws_access_key_id` where the key was, and the rest of the kept lines. The second output reaches the model without the secret. The `read` of the full output is refused by the guard of 2c. |
| 5 | Edge case, a tool other than `bash` (R34): an `edit` of a file that holds an AWS key on the line above the change | T14 | The fake receives the reason. In the session file, the `diff` and the `patch` of `details` hold `redacted.secret.aws_access_key_id` where the key was, and every other line of the change. The file on the mount holds the change. |
| 6 | Edge case, an output with a NUL byte and a secret (R33) | T15 | The reason. |
| 7 | Edge case, a `read` that the guard of 2c let through (R34): a `read` of a symbolic link under `e2e/` that points at a file with an AWS key (T19), and a `read` of a real fixture under `e2e/` with a key | T19, R35 | 2c refuses the first read. The fixture reaches the fake as it is. The race of T18 has no case: no test can order two calls that pi runs at the same time. The guard of 2d covers it whatever the order. |
| 8 | Edge case, the redaction matches the detection (R34): one file for each case of groups 2 to 5 of 2c, each with the line of the case and a line `x=1` under it. The fake scripts one `edit` of `x=1` for each file, so that each diff holds the line of the case. | 2c, cases 2 to 5 | In the session file, the diff of each case that 2c refuses holds a marker in the place of each value, and the diff of each case that 2c allows holds its line as it is. No string of `details` holds a value. |

What is not ported, and why:

- `test.sh` line 137, the other fields stay: pi has no such field. Case 2 asserts that a failed call stays failed.
- `test.sh` lines 144 and 145, invalid input and a missing response: the input of a `tool_result` handler is an object that pi built.
- `test.sh` line 141, the scan fails: no input makes the scan of a text throw, because pi cuts an output to 50 KB before the handler sees it. See R37.

So 8 of the 11 cases of `test.sh` are ported as E2E cases, and the failure of a scan is a unit test (R37).

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ------ |
| `checks/e2e-first.json` | One entry (R37): `agent/src/extension/secret-guard.test.ts`, kind `unit`, for the three failure paths of the guard (a scan that throws, a redaction that throws, a match left after the redaction), with the reason that no input of a program reaches them. |
| `contracts/src/v1/secret.ts` | The error code `error.secret.output.redacted`. Its own commit. |
| `docs/vocabulary.md` | Nothing new: 2c adds the terms. |

`AGENTS.md`, `contracts/`, `package.json` and the workflows do not change.

## Steps

1. Check that 2c is merged.
2. Open the issue and the branch `feat/#<issue>-secret-guard-on-command-output` in a worktree under `.dev/`.
3. Write `e2e/agent-secret-guard-output.test.ts` and `agent/src/extension/secret-guard.test.ts`. The tests fail. Commit the error code of `contracts/src/v1/secret.ts` on its own.
4. Add the `tool_result` handler until every case passes. Touch only `agent/src/extension/` and the test files.
5. If 2e merged first, check that no event line but `tool_execution_update` holds what the guard took out.
6. Report in the shape of rule 8 and open the pull request.

## Done when

- `node --run check` passes locally and in GitHub Actions.
- The human approved the error code.
- The pull request is merged.

## Known limit

- A command that encodes its output passes, for example with `base64`. The guard lowers the chance that a secret leaks by accident. It is not a boundary. The boundary is the mount list.
- A kind that needs the start of a line can miss inside a diff. The diff of an `edit` puts a line number in front of each line, and its patch puts `+` or `-` there. Kind 13, a secret in an env file, then does not match the changed line. The other kinds do not need the start of a line.
