# Slice 2d: secret guard on command output

Status: planned, detailed on 2026-12-09. R33 to R37 rule it. The review of this plan added R39 to R42, R44 to R47 and R50, and the DbC check of 2c added R76 and R77. No decision of this layer is open. Built, in issue #53. It needs 2c, and it runs in wave 3 next to 2e (R19).

`2-agent.md` holds the trials and the rulings of slice 2. R12 rules that this layer is built.

## Result

The output of a `bash` call that holds a secret reaches neither the model nor the session file. The same holds for the result of every tool call, `read` included (R34). The guard redacts a result and does not take it away (R42): the content, `details` and `structuredContent` keep their form, with a mark in the place of each secret. The model still reads the rest of the output, and the self-improvement still reads `details`. The guard of 2c refuses a read, and the guard of this layer redacts a result.

## Why

In trial T5 a scripted `bash` call printed the file that `read` had refused. A guard on `read` alone does not hold. The session file of an agent run becomes an evidence in slice 3, and an evidence is published (plan ruling 47). A secret in the session file would be published with it.

The trials of 2026-12-09 add three facts (T12 to T14):

- **The content of a result is not all of it.** A result also has `details`, which pi writes to the session file and never sends to the model. A `bash` output that pi cut holds its kept part a second time in `details.truncation.content`. An `edit` holds a diff and a patch in `details`, with the lines around the change. A guard that replaces the content alone leaves the secret in the session file in both cases (T14).
- **pi passes the output on when the guard throws.** A `tool_result` handler that throws leaves the result as it was, and it reaches the model, the session file and every event (T13). So the guard catches its own error, and the fail-closed rule is in our code, not in pi.
- **The change reaches everything after it.** What a `tool_result` handler returns is what `tool_execution_end`, `message_end`, `turn_end`, `agent_end`, the session file and the next request hold (T12). Only `tool_execution_update` comes before, with the output as it streams. That one is a known limit of the events of 2e (R25).

The trials of the review add four more (T20, T21, T24, T27):

- **A result has a third part.** `structuredContent` of a `bash` result holds the output up to 1 MiB, where the content holds the last 2000 lines or 50 KB. pi drops `structuredContent` when a handler replaces the content and does not return it. So the guard handles the three parts, and returns each one that it changed (T20).
- **A redacted content keeps what the model needs.** With the content replaced by a reason, the model lost the whole output for one secret in it. Redacted, the content kept 4 of the 4 lines that are no secret (T20).
- **In the container, two calls of one answer do leak past the guard of 2c.** A `bash` call that writes a key and a `read` of that file gave the key in 25 of 50 runs. With this guard on the result of `read`, in 0 of 530 (T24).
- **A JSON output hides a secret behind a backslash.** The output of a secret manager, a JSON log and an old session file held 4 secrets that the patterns did not see as plain lines. The decoded view of 2c finds them, and the mark goes on the place of the value, so the output is still JSON (T27).

## Scope

In scope:

- A `tool_result` handler in `agent/src/extension/secret-guard.ts`, next to the `tool_call` handler of 2c. It uses the scanner of 2c on the text of the result.
- In `contracts/src/v1/secret.ts`, which 2c creates (R36): the place of the value of each match, the end of a private key, and `redactSecret` (R45). The redaction replaces exactly the values that the scanner reports, so the redaction and the guard detect the same thing (R34). This layer changes a contract, and it adds no error code (R42).
- `e2e/agent-secret-guard-output.test.ts`, a test file of its own.
- Three more paths in `agent/src/extension/secret-guard.test.ts`, the unit test file that 2c creates (R37, R46).

Out of scope:

- The events of 2e. Layer 2e runs at the same time. The event lines of 2e pass every event of pi, and `tool_execution_update` carries the output of a command before this guard runs (R25). That is a known limit, accepted by the human. The other events hold the output after this guard (T12). Neither layer waits for the other.
- A secret that a command encodes, for example with `base64`. See "Known limit".

## What the guard does

1. It runs on every tool result, `read` included (R34). The guard of 2c still refuses a read before it runs. The guard of 2d checks the text that the read returned, because a file can change between the two (T18, T24).
2. It gives the scanner of 2c each text of the result: each text part of the content, each string inside `details`, and each string inside `structuredContent` (R39), at any depth. Each one is scanned as a text of its own, so that a line stays a line. The exemptions of a variable and of a value hold, as for a file. The exemptions of a path hold only for `read`, on the real path of its input (R35), so that a fixture that 2c lets through is not taken out here. Any other output has no path.
3. When the scanner finds a secret in one of these texts, the guard redacts that text (R42): each value that the scanner reports becomes `redacted.secret.<kind>`, and the rest of the text stays (R36, R41). Every other field stays as pi wrote it, and `isError` stays. The model reads the output with a mark in the place of each secret. A redacted `patch` is for reading, not for applying.
4. After the redaction, the guard scans each text again. When a match is left, or when the redaction throws, the content becomes one text, `error.secret.scan.failed` with its detail, `details` becomes the same code and detail, `{"code":"error.secret.scan.failed","detail":{"tool":<name>}}` (R79), `isError` becomes `true` (R80), and `structuredContent` is removed. So a session file never holds a match of the scanner, and a fault of the redaction fails closed.
5. The scan and the redaction run in the worker thread of 2c, with its limit of 10 seconds of CPU time (R46, R81). At the limit, and when the session is aborted, the result gets `error.secret.scan.failed` as in step 4.
6. The guard returns each of the three parts that it changed. pi drops `structuredContent` when a handler returns a new content without it (T20).
7. When the scanner finds nothing, the guard returns nothing, and pi keeps the result.

### The redaction (R34)

The human ruled that the redaction matches the detection of the guard. So the two share one function:

- **`secretMatchListOf` of the contract returns each match with the place of its value** (R41, R45): its kind, its line, and where its value starts and ends in the original text. Layer 2c ships the kind and the line, and this layer adds the place, because only a redacted text shows whether a place is right (T25).
- **The redaction replaces those values** and nothing else. A match that an exemption drops is not replaced, for example a value that starts with `test_`.
- **The mask of the fixture variables keeps the positions.** `scan.sh` removes the value of an `E2E_`, `TEST_` or `DEBUG_` variable before it matches. The port puts a sign that no pattern accepts in its place, so that a position in the masked line is a position in the original line.
- **The marker is a code, never the value** (R36): `redacted.secret.<kind>`, for example `aws_key=redacted.secret.aws_access_key_id` in a diff. A reader can search for it, and no pattern of the scanner matches it, which the scan of step 4 checks. The form is in the contract.
- **The place is a place in the text, not in the view** (R47). The scanner finds a match in the decoded view of 2c and reports where its value stands in the text as pi gave it. So a mark inside a JSON string replaces the escaped value, and the line is still JSON.
- **One pass.** The redaction builds each text once, from its parts. A loop that builds the text again for each mark took 13.7 seconds on one line of 1 MiB with many matches, and 75 ms in one pass (T26).

What one mark replaces (R41, T22):

1. **The value only.** Not the name before it, and not the host after it: `STRIPE_SECRET=redacted.secret.env_file_secret`, and `postgres://app:redacted.secret.url_password@db.internal:5432/app`.
2. **To the end of the value.** A quoted value runs to its closing quote. A value with no quote runs to the next whitespace, quote, comma or semicolon, or to the end of its line. A password in a URL or a DSN ends at `@`. A private key follows the rule below.
3. **One mark for one value.** When two kinds match the same value, the mark names the kind that the table of 2c lists first.
4. **A mark is no secret.** The scanner drops a match whose value starts with `redacted.secret.`, so a text that was redacted once does not change when it is redacted again.

How much of a private key one mark replaces (R40, T21). The guard redacts the whole key and keeps the rest of the result:

1. **Both markers.** With a `BEGIN` marker and the `END` marker after it, the mark replaces everything from the first to the second.
2. **One marker, and its form.** A result can hold one marker only: `head`, `tail` and `grep` cut a key. What stands before and after the marker on its line is the form of the line. In a form, a word or a number stands for any word, `:` and `-` stand for each other, and a space, `+` or `-` in front is optional. So when `grep -n` puts `12:` in front of the marker, the form is a number and `:` in front, and the line `13:` with a body line follows it.
3. **The walk.** From a `BEGIN` marker the walk goes down, and from an `END` marker it goes up. It takes a line that follows the form, or a line that holds 40 or more base64 characters in a row.
4. **The header of a key.** Right after a `BEGIN` marker, the walk also takes a line of the form `Name: value` and an empty line.
5. **A gap.** The walk passes over up to three other lines when a line that it takes follows them.
6. **A long line.** A line of more than 512 characters is judged by the 40 characters only.

The walk is a parser that reads the text line by line. Built as one regular expression from the marker line, it did not end on a line of 1 MiB (T21). Two limits are accepted, and "Known limit" names them.

When the redaction cannot be trusted, the content is an error code with its detail as JSON, as in 2c (R36). `claude-bash.sh` gave an English text, which the port no longer prints.

| Error code | When | Detail |
| ---------- | ---- | ------ |
| `error.secret.scan.failed` | A match is left after the redaction, the scan or the redaction throws, the scan takes more than 10 seconds, or the session is aborted | `tool`: the name of the tool |

`error.secret.output.redacted` of R36 is gone (R42): no reason replaces a content that holds a secret.

A `bash` output that pi cut is also kept whole in a temporary file, and `details.fullOutputPath` names it. The path is not a secret, and it stays. The model can ask to read that file, and the guard of 2c scans it like any file.

## Tests, written first

`e2e/agent-secret-guard-output.test.ts` runs the real commands with the shared setup of 2a. For each test the fake scripts the calls and a final text. Each case asserts on two places: the request that the fake receives after the call, and the session file. The values are split in the test file, as in 2c.

| # | Case | Source | Expected |
| - | ---- | ------ | -------- |
| 1 | Happy case: a `bash` call prints a file that holds a private key between two other lines, and a second `bash` call prints a clean text | `test.sh` lines 129, 132, and T21 | For the first call the fake receives the two other lines and one `redacted.secret.private_key` between them, and no line of the key. For the second it receives the clean text. The session file holds no line of the key, in the content, in `details` and in `structuredContent`. |
| 2 | Edge case, each way a command prints a secret: on the standard error, an AWS key on the standard output, a command that exits with 3 after it printed the secret | `test.sh` lines 130, 131, 134, 140, and T12 | In each case the output with the mark of its kind in the place of the value, and the rest of the output. The call that exited with 3 is still a failed call. |
| 3 | Edge case, a fixture variable is kept: `E2E_PASSWORD` with a value | `test.sh` line 133 | The output reaches the fake as it is. |
| 4 | Edge case, a cut output: a command prints 5000 lines and the secret on the last one, and a second command prints the secret on the first line and then 5000 lines. Then the fake scripts a `read` of the file that `details.fullOutputPath` names. | T14, T20, and the cut of pi | For the first command the fake receives the kept lines with `redacted.secret.aws_access_key_id` where the key was. In the session file, `details.truncation.content` and `structuredContent.output` hold the same mark, and the rest of their lines. For the second command the content holds no secret, because pi cut the first line off, and `structuredContent.output` still holds that line: it has the mark there (R39). The `read` of the full output is refused by the guard of 2c. |
| 5 | Edge case, a tool other than `bash` (R34): an `edit` of a file that holds an AWS key on the line above the change | T14 | The fake receives the content of pi as it is: it holds no secret. In the session file, the `diff` and the `patch` of `details` hold `redacted.secret.aws_access_key_id` where the key was, and every other line of the change. The file on the mount holds the change. |
| 6 | Edge case, an output with a NUL byte and a secret (R33), and a command that prints three variables with a NUL byte between them, the second one a secret of kind 13 (R50) | T15, T30 | Each output with the mark in the place of the value. The second output keeps the two other variables. |
| 7 | Edge case, a `read` that the guard of 2c let through (R34): a `read` of a symbolic link under `e2e/` that points at a file with an AWS key (T19), a `read` of a real fixture under `e2e/` with a key, and one answer with a `write` of a key line into a file and a `read` of that file (R44) | T19, R35, T24 | 2c refuses the first read. The fixture reaches the fake as it is. For the answer with two calls, the result of the read holds no value, for the fake and in the session file. The test does not expect the mark, because pi does not fix the order of the two calls: in T24 the read saw the key in 1057 of 1060 runs. So the case never fails by mistake, and it fails in nearly every run when the guard skips `read`. It reads only the result of the read: the `write` call of the fake holds the key line itself. |
| 8 | Edge case, the redaction matches the detection (R34). First, one file for each case of groups 2 to 5 of 2c, each with the line of the case and a line `x=1` under it. The fake scripts one `edit` of `x=1` for each file, so that each diff holds the line of the case behind a line number. Second, one `bash` call `cat` for each text of two lists: the texts of R41, each with its value and the words around it, and the texts of R40, each a key that is whole, cut at the top, cut at the end, behind a prefix, or with other lines inside it (R45). Third, a `cat` of the three JSON files of case 2 of 2c (R47). | 2c, cases 2 to 5, and T21, T22, T25, T27 | In the session file, the diff of each case that 2c refuses holds a marker in the place of each value, and the diff of each case that 2c allows holds its line as it is. No string of `details` holds a value. For each `cat`, the fake receives exactly the redacted text that the test names. Each JSON output is still JSON and holds no value. |

What is not ported, and why:

- `test.sh` line 137, the other fields stay: pi has no such field. Case 2 asserts that a failed call stays failed.
- `test.sh` lines 144 and 145, invalid input and a missing response: the input of a `tool_result` handler is an object that pi built.
- `test.sh` line 141, the scan fails: no input makes the scan of a text throw. See R37.

So 7 of the 11 cases of `test.sh` are ported as E2E cases, 3 are not ported, and the failure of a scan is a unit test (R37).

The unit test file is the one that 2c creates for the limit of a scan (R46). This layer adds the three paths of R37: a scanner that throws, a redaction that throws, and a match left after the redaction. It also adds a scan that answers for fewer texts than it got, before and after the redaction, because the guard read a missing answer as a clean text, and the order of the calls that wait for the worker: a call that waits gets its whole limit, a call that waits past its limit without CPU returns and a call that computes past it fails, through a stub worker in `agent/src/extension/scan-worker-stub.ts` that the pool takes in place of the scanner, and a call that stops at its limit or on an abort fails alone. Each one expects `error.secret.scan.failed` in the content, the same code and detail in `details` (R79), `isError: true` (R80), and no `structuredContent`.

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ------ |
| `checks/e2e-first.json` | The entry of `agent/src/extension/secret-guard.test.ts` is the one of 2c (R46). Its reason grows by the failure paths of this guard (R37): no input of a program reaches them. |
| `contracts/src/v1/secret.ts` | The place of the value of a match, the end of a private key, and `redactSecret` (R45). No error code (R42). Its own commit. |
| `docs/vocabulary.md` | Nothing new: 2c adds the terms. |

`AGENTS.md`, `package.json` and the workflows do not change.

## Steps

1. Check that 2c is merged.
2. Run the `dbc` skill on the contract of 2c (`contracts/src/v1/secret.ts`), because this layer changes it (R45). Write each finding into this plan. Raise a clause that is broken (rule 2).
3. Open the issue and the branch `feat/#<issue>-secret-guard-on-command-output` in a worktree under `.dev/`.
4. Write `e2e/agent-secret-guard-output.test.ts` and the three paths of `agent/src/extension/secret-guard.test.ts`. The tests fail. Commit nothing yet.
5. Add the `tool_result` handler until every case passes. Touch only `agent/src/extension/`, that contract file and the test files.
6. Commit the change of `contracts/src/v1/secret.ts` on its own: the place of the value, the end of a key and `redactSecret`. Then commit the tests with the code that makes them pass. No commit holds a test that fails.
7. If 2e merged first, check that no event line but `tool_execution_update` holds what the guard took out.
8. Report in the shape of rule 7 and open the pull request. Its first line says that it touches a contract.

## Done when

- `node --run check` passes locally and in GitHub Actions.
- The human approved the change of the contract.
- The pull request is merged.

## Known limit

- A command that encodes its output passes, for example with `base64`. The guard lowers the chance that a secret leaks by accident. It is not a boundary. The boundary is the mount list.
- **A private key with no marker line** is not found: a text that is all body lines has nothing that says it is a key (R40).
- **A key whose marker line and body lines differ in their fields** can keep a body line at the cut edge. In T21 that was 24 of 632 texts, with at most 2 lines of at most 36 characters each (R40).
- **A Go MySQL DSN behind `grep -n`**: the line number and its `:` read as the user of the DSN, so the password of a fixture is found, and one refused form is not (T23).
- **What 2c does not find, this layer does not redact.** The limits of the plan of 2c hold here too: a value of letters only behind `NAME: `, a quoted value with a space, a single-quoted string with a backslash, a text in UTF-16.
- **An output that needs more than 10 seconds** to scan is replaced by `error.secret.scan.failed` (R46). The longest output that pi hands over is 1 MiB, and the slowest text of that size took 0.8 seconds in T27.
- **The case of two calls in one answer depends on the order of pi** (R44). When a later pi runs a `write` after a `read` of the same answer, case 7 still passes and tests nothing.

## The DbC check of 2c

Step 2 ran the `dbc` skill on the contract of 2c (`contracts/src/v1/secret.ts` and `2c-secret-guard-on-read.md`), on `main` at `1839d7c`, on 2026-12-09. Probes: 55. Held: 51. Broken: 4. Invalid: 0. Clauses: 15. The probes and the findings are under `.dev/dbc/slice-2c/` and `.dev/findings/`. No value is written in them.

| # | Finding | Severity | Door of the fix | Ruling |
| - | ------- | -------- | --------------- | ------ |
| F35 | A text that starts with a byte order mark hides a secret of kind 13 on its first line, in both forms. A `.env` file saved as "UTF-8 with BOM" is read with its secret. U+FEFF is neither the start of a line nor a separator of R43. | breach | one-way: the detection finds more | R76 |
| F36 | One line of 1 MiB of `-----BEGIN ` and `PRIVATE KEY ` again and again, with no closing dashes, takes more than 12 seconds. The label of R40 backtracks with the square of the length. No value leaks: 2c refuses the read, and 2d would give `error.secret.scan.failed`. | breach | two-way: the same matches, in linear time | R77 |

Both fixes are in `contracts/src/v1/secret.ts`, which this layer changes anyway (R45), so they are in the contract commit of this layer, each with a case: F35 in case 2 and F36 in case 4 of `e2e/agent-secret-guard-output.test.ts`.

What held: a value that is not a text is refused, each match with its kind and its line, the order of the kinds, the line counts line feeds only, a NUL byte and an escaped NUL byte end a line for the patterns, a URL of 9 characters between NUL bytes, the label of kind 6 against a certificate and a public key, the depth of 6 of the view, a `\u` escape, the mask of the first fixture variable only, the exact local hosts, the strict `SecretMatch`, the error codes, and the sign and the end of the second form of kind 13.

## What the build found

Each point below changed a test or the code, not a ruling.

- **The session file holds no `structuredContent`.** pi 1.8.0 writes the content and `details` of a tool result, and never `structuredContent`. Only a `codemode` script reads it, as the return value of `tools.bash`. So case 4 checks `structuredContent.output` through a script that returns whether the output holds the mark and whether it holds the value.
- **pi drops a byte order mark at the start of an output.** Case 2 prints a line first, so that the mark of F35 stands in the middle of the output, where pi keeps it.
- **`details` cannot be removed, so it holds the code** (R79). pi keeps the old `details` when a handler returns none or `null` (`afterResult.details ?? result.details` in `pi-agent-core`). On `error.secret.scan.failed` the guard returns `details` as `ScanFailedDetail` of the contract: the code and the name of the tool. The content alone is no signal for a worker, because a command can print the same text. pi drops `structuredContent` by itself, because the guard returns a new content without it.
- **Case 7 needs the file before the answer.** With no file, the `read` ran before the `write` and failed with `ENOENT` in 3 of 3 runs, and the case passed without the guard. As in T18 and T24, the test writes `leak.txt` with a clean text first. Then, without the guard, the `read` returned the key in 3 of 3 runs.
- **The line of the edit in case 8 is `x = 1`.** In the diff of a case with one marker, `x=1` follows the form of the marker line and is all base64 characters, so the walk of R40 takes it as a body line. A line with spaces is never a body line.
- **A value is never cut short.** The pattern of kind 13 takes `,` and `;` into its value, so `STRIPE_SECRET=<value>; echo ok` becomes `STRIPE_SECRET=redacted.secret.env_file_secret echo ok`. The redaction extends a value to its end, as the trial code of T22 did, and never shortens what the pattern found, so no part of a value stays. R78 rules it.
- **A marker line with 24 base64 characters in a row** after a `BEGIN` marker, or before an `END` marker, is taken to the edge of its line, as the trial code of T21 did. It covers a key on one line.
- **One limit for each call to the worker, on the CPU time it spends** (R81). The guard gives the worker thread all the texts of a result at once: one call to scan, one to redact, and one to scan again. Each call has the limit of 10 seconds of R46, counted as the CPU time of the worker thread from the moment it takes the call, with `worker.cpuUsage()`. A clock counted from the start of the result failed a result that waited behind other results: in the container, 32 results of a slow output of 1 MiB in one answer lost 3 or 4 of them, each of which took 0.4 seconds alone. A clock counted from the moment the worker took the call still failed under load: the read of a line with 1,000,000 AWS keys took 1.5 seconds alone and passed 10 seconds next to busy loops. The guard of 2c keeps a limit of 10 seconds on the clock for reading the file, which is input and output and not a scan.
- **One worker thread for an agent process, and a queue in front of it.** A new worker thread for each call took about 115 ms of CPU in the container, and the guard now runs on every tool result: case 8 alone started about 235. The guard keeps one worker thread and sends it one call at a time, in the order of the calls. pi runs the calls of one answer at the same time, and a `codemode` script can too, so their results wait in that queue. A call over its limit, or a call whose session is aborted while it runs, ends the thread and fails alone: the next call starts a new thread. A call that is aborted while it waits leaves the queue. Before the queue, one call over its limit ended the thread and failed every call sent to it: 48 results in one answer lost all 48 at the limit, and 8 results sent behind a call over its limit lost all 8. The suite took 7 seconds in the place of 22.
- **The guard keeps only whether a text holds a match.** The matches of a result stayed in memory until its redaction, and with the queue all the results of an answer are scanned before the first one is redacted. In the container of 1 GiB, 32 results of 1 MiB with many matches peaked at 665 MiB, and at 415 MiB once the guard kept one flag for each text.
- **At most 8 agent sandboxes at a time.** With a fourth agent suite, the gate ran out of the 4 GiB of the Podman VM: the kernel killed containers, and the tests failed with `error.container.command.killed`. `withSandbox` of `e2e/support/agent.ts` now takes one of 8 slot directories under the temporary directory, across all test processes, and frees it at the end. A slot whose process is dead is taken back. With it the gate passed in 61 seconds, as on `main`. A test waits at most 5 minutes for a slot, and then fails with the processes that hold the slots, in the place of waiting forever. Measured with one gate: 51 sandboxes, the longest wait 34 seconds, the longest hold 24 seconds. With two gates at once: 102 sandboxes, the longest wait 89 seconds. Since #138 the wait has no limit of its own, because two gates at once already waited 296 seconds: a test waits as long as the queue moves, and fails only when no slot was taken or given for 30 minutes.
- **Step 7, after 2e merged in pull request #54.** In case 1, with the guard, only `tool_execution_update` lines of the standard output of `agent run` hold a line of the key. Cases 1 and 2 assert that no other event line holds a value.
- **A short answer of the scanner is a failed scan.** The guard read a missing list of matches as a clean text, so a scanner that answered for fewer texts than it got let the output through. The guard now refuses an answer whose length differs from its question, before and after the redaction.
- **No quadratic walk.** The DbC shapes of 1 MiB, and 15 more shapes for the walk of a key and for the place of a value in the view, each redact in under 2 seconds.
