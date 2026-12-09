# Slice 2c: secret guard on `read`

Status: planned, detailed on 2026-12-09. R33 rules D18, and R35 rules D32. R36 places the detection in a contract. No decision of this layer is open. Not started. It needs 2a, and it runs in wave 2 next to 2b (R19).

`2-agent.md` holds the trials and the rulings of slice 2. R5 and R11 rule this layer.

## Result

The agent refuses to read a file that holds a secret, and reads a clean file. The model receives the reason, never the value.

## Scope

In scope:

- `contracts/src/v1/secret.ts` (R36): the detection, shared by every program that asks whether a text holds a secret. `SecretKind`, the 13 kinds as codes. `secretMatchListOf(text)`, which returns each match with its kind, its line, and where it starts and ends in that line. `redactSecret(text)`, which 2d uses. The error codes of the guard. It needs no agent, no pi and no file, so the worker of slice 3 checks a file before a publication with it (plan ruling 47), and dogfooding too. A contract file, in its own commit.
- `agent/src/extension/secret-guard.ts`: the pi part only. The path that pi reads and its real path (R35), the exemptions of a path, and the `tool_call` handler that refuses a `read` when the detection finds a secret in the file.
- The loading of the extension in `agent prompt`, as an inline extension of the SDK. It always loads, and no option turns it off.
- `e2e/agent-secret-guard.test.ts`, a test file of its own.
- New terms in `docs/vocabulary.md`.

Out of scope:

- The output of a tool call. Layer 2d uses the same scanner in `tool_result`.
- The mount checks of `agent run` and `contracts/src/v1/agent.ts`. Layer 2b owns them at the same time.

## Source

The working example is `dotagents/hooks/secret-guard` at commit `8f4da4e`, read on 2026-12-09:

| File | Lines | What it is | What the port takes |
| ---- | ----- | ---------- | ------------------- |
| `scan.sh` | 49 | The scanner: one file in, one line for each kind out, exit 1 on a find, 2 on a failure | All of it |
| `pi.ts` | 45 | The pi adapter: blocks `read` in `tool_call` | All of it |
| `test.sh` | 169 | 92 checks, 112 cases once its two loops expand | 101 cases. The other 11 are for the output of a command, and 2d takes them. |
| `pi.test.mjs` | 41 | One test of the pi adapter with a fake `exec` | Its four assertions, as E2E cases |
| `claude.sh`, `claude-bash.sh` | 18, 22 | The adapters of Claude Code | `claude-bash.sh` is the model of 2d |
| `opencode.js`, `opencode.test.mjs` | 32, 58 | The adapter of OpenCode | Nothing |

### The 13 kinds of secret

In the order of `scan.sh`, which is the order of the kinds in the reason. The code is the name of the kind in `SecretKind`, in the reason and in the marker of a redaction (R36). The label is the text of `scan.sh`, which the port no longer prints. `-i` marks a pattern that ignores case.

| # | Code | Label in `scan.sh` | What it finds | `scan.sh` |
| - | ---- | ------------------ | ------------- | --------- |
| 1 | `aws_access_key_id` | `AWS access key ID` | A word that starts with `AKIA`, `ASIA`, `ABIA` or `ACCA` and has 16 more capitals or digits | line 32 |
| 2 | `aws_secret_access_key` | `AWS secret access key` | `aws_secret_access_key` in its spellings, `:` or `=`, and 40 characters of base64 (`-i`) | line 33 |
| 3 | `aws_session_token` | `AWS session token` | `aws_session_token` in its spellings, `:` or `=`, and 100 or more characters of base64 (`-i`) | line 34 |
| 4 | `url_password` | `URL or DSN with password` | `<scheme>://<user>:<password>@<host>` | line 35, `scan_dsn` |
| 5 | `go_mysql_dsn_password` | `Go MySQL DSN with password` | `<user>:<password>@tcp(<host>` or `@unix(` | line 36, `scan_dsn` |
| 6 | `private_key` | `Private key` | The line `-----BEGIN <kind> PRIVATE KEY-----`, with or without a kind | line 37 |
| 7 | `github_token` | `GitHub token` | A token of the forms `ghp_`, `gho_`, `ghu_`, `ghs_`, `ghr_` with 36 characters, or `github_pat_` with 60 or more | line 38 |
| 8 | `slack_token` | `Slack token` | `xoxa-`, `xoxb-`, `xoxp-`, `xoxr-` or `xoxs-` and 10 or more characters | line 39 |
| 9 | `stripe_live_key` | `Stripe live key` | `sk_live_` or `rk_live_` and 24 or more characters | line 40 |
| 10 | `google_api_key` | `Google API key` | `AIza` and 35 characters | line 41 |
| 11 | `anthropic_or_openai_api_key` | `Anthropic or OpenAI API key` | `sk-`, then `ant-` or `proj-` or nothing, and 32 or more characters | line 42 |
| 12 | `password_literal` | `Password or secret literal` | `password`, `passwd`, `secret`, `api_key`, `access_token` or `auth_token` in their spellings, `:` or `=`, and a quoted value of 8 or more characters with no space (`-i`) | line 43 |
| 13 | `env_file_secret` | `Password or secret in env file` | At the start of a line, an upper-case name that ends with `PASSWORD`, `PASSWD`, `SECRET`, `TOKEN`, `API_KEY` or `PRIVATE_KEY`, `=`, and 8 or more characters | line 44 |

### The exemptions

| Exemption | How `scan.sh` does it | Where |
| --------- | --------------------- | ----- |
| A path with a directory named `e2e`, `test`, `tests`, `testdata` or `__tests__` | The path as the adapter gives it, with `/` in front, matches `*/<name>/*`. `pi.ts` gives the absolute path, so a directory anywhere above the file counts, the working directory included. | line 6 The port checks the real path instead (R35): a symbolic link under `e2e/` to a secret is not exempt (T19). |
| A file named `*.test.*`, `*.spec.*` or `*_test.go` | The last part of the path | line 7 |
| A variable whose name starts with `E2E_`, `TEST_` or `DEBUG_` | Before any pattern runs, `sed` removes its value: at the start of a line, after an optional `- ` or `export `, then `=` or `:` with a space. Only the first one on a line. | lines 11, 12 |
| A value that starts with `debug_` or `test_` | A find of kind 12 or 13 is dropped when its value starts so. A find of kind 4 or 5 is dropped when its password starts so. It is checked for each find, so a second value on the same line still counts. | lines 23, 24 |
| A DSN on `localhost`, `127.0.0.1` or `192.168.x.x` | A find of kind 4 or 5 is dropped when its host is exactly one of them | line 22 |
| A placeholder such as `${NAME}`, `$NAME` or `<password>` | Not an exemption: the patterns of kinds 4, 5, 12 and 13 do not take `$`, `<` or `{` where a value starts | lines 35, 36, 43, 44 |
| A JSON Web Token | Not an exemption: no pattern matches one | none |
| A file that is not there, not a regular file or not readable | Exit 0, so the read goes on | line 5 |
| A binary file | `grep -I` skips a file with a NUL byte. The port does not keep this exemption (R33, T15). | line 18 |

### The reason

`pi.ts` gives the reason `secret-guard: read blocked because <file> contains possible sensitive data:` and then one line for each kind: `<label> (lines <n>,<n>)`. The lines of a kind are the first five distinct lines. When the scan fails, the reason is `secret-guard: read blocked because the scan failed.`

The port gives an error code instead (R36, plan ruling 44), in the form of the error line of 2a: the code, then its detail as JSON. The model reads it as well as the text.

| Error code | When | Detail |
| ---------- | ---- | ------ |
| `error.secret.read.refused` | The file holds a secret | `path`: the real path. `secret`: one item for each kind, in the order of the table above, with `kind` and `line`, the first five distinct lines. |
| `error.secret.scan.failed` | The path is empty, the session is aborted, the path is not a regular file, or the scan throws | `path`, when there is one |

The detail never holds a value. The codes are in `contracts/src/v1/secret.ts`, so a test asserts on them, and the worker of slice 3 can read them.

## What the port keeps

- The 13 kinds and their order. Their names become codes (R36).
- Every exemption of the table above but the binary file (R33), with the result of each case of `test.sh`.
- The limit of five lines for each kind in the reason. The reason never holds the value. Its form becomes an error code (R36).
- **It fails closed.** A path that is empty or not a text, a session that is aborted, a path that is not a regular file and a scan that throws each refuse the read with `error.secret.scan.failed`. T13 shows that pi refuses the call by itself when a `tool_call` handler throws. The extension still catches its own error, so that the reason is its own code and not the message of a stack.
- **The path that pi reads.** `pi.ts` turns the path into the file that the `read` tool of pi opens: Unicode spaces become spaces, a leading `@` goes, `~` and `~/` become the home directory, a `file://` URL becomes a path, and a relative path resolves against the working directory. The scanner then reads that file.

## What the port changes

- The scanner is TypeScript, not `bash` with `grep` and `sed`. It runs inside the agent process, so the image needs no extra program.
- The 17 regular expressions of `scan.sh` stay regular expressions, by the grant of the human (R11). Each one sits under the marker comment `// allow-regex: <reason>` of plan ruling 45. Four of them are helpers (lines 11, 22, 23, 24), and 13 are the kinds.
- The code follows the other lints: linear branches, no comment, every parameter checked with zod.
- The detection is in `contracts/src/v1/secret.ts` and takes a text (R36). Reading the file is the work of `secret-guard.ts`.
- **The scanner returns each match** with its kind, its line, and where it starts and ends in that line of the original text. The reason is built from that list. Layer 2d redacts the same spans in `details` (R34), so the guard and the redaction detect the same thing. The mask of a fixture variable marks its value as masked and keeps the positions, where `scan.sh` removes it.
- A file that is not there: `pi.ts` throws from `stat`, so pi refuses the call with the message of the error. The port lets the call go on instead, and the `read` tool of pi fails with its own error. The model sees a failed call in both. Level 3.
- A text with a NUL byte is scanned like any other text (R33).
- The exemptions of a path check the real path, with every symbolic link, `.` and `..` resolved (R35, T19).
- The reason is an error code, not the text of `pi.ts` (R36).
- These three are the points where the port leaves the behaviour that R11 keeps.

### Traps of the port

`grep -E` and the regular expressions of JavaScript differ. Each trap below changes a result if the port misses it.

- **A line at a time.** `grep` matches inside one line. In JavaScript `[^...]` also matches a line feed. The scanner splits the text into lines first, and a line number counts from 1.
- **`[[:space:]]` is not `\s`.** In JavaScript `\s` also matches the Unicode spaces. The port writes `[ \t\n\v\f\r]`.
- **Each match, not each line.** `grep -o` prints each match, and the exemption of a value is checked for each one. A line counts when one match on it stays.
- **A match goes on after the end of the one before.** The port uses the flag `g` and `matchAll`, which do the same.
- **The case.** Kinds 2, 3 and 12 ignore case. The checks of `debug_` and `test_` do not, so `TEST_` in a value is a find.
- **The mask first.** The values of `E2E_`, `TEST_` and `DEBUG_` are removed before any pattern runs, and only the first one of a line.
- **The text of a match.** The exemptions of lines 22 to 24 run on `<line number>:<text of the match>`, as `grep -n -o` prints it. The port builds the same text, or writes the same rule without the number.

## Tests, written first

`e2e/agent-secret-guard.test.ts` runs the real `agent run` and `agent prompt`, with the shared setup of 2a (after 2a). For each test the test writes the files of its cases into the working directory, and the fake scripts one `read` for each file and then a final text. One agent run covers one test. The test then reads the requests that the fake received: each `read` comes back either as the content of the file, or as a failed tool result with the reason.

Rules for the test file:

- **No secret in a document.** The input of each case is the input of `test.sh` at the line named below. It is not written in this plan: this plan is published, and the scanner would refuse to read it.
- **Split the values.** As `test.sh` does, the test writes a value in two parts that it joins, for example `"AKIA" + "…"`, so that no scanner of a forge refuses the push.
- **The working directory.** Its target in the container holds no exempt directory name, for example `/work`. The test file itself sits under `e2e/` and is exempt by its own rule.

| # | Case | Source | Expected |
| - | ---- | ------ | -------- |
| 1 | Happy case: one file with an AWS access key id on line 1, and one clean file | `pi.test.mjs`, `test.sh` lines 115, 116 | The first read is refused with `error.secret.read.refused`, and its detail names `aws_access_key_id` on line 1 and does not hold the value. The second read returns the content. |
| 2 | Edge case, each kind is refused: the 14 cases of `test.sh` for a kind, and one new case for each kind that has none: an AWS session token, a Slack token, a Stripe live key, a Google API key, and an OpenAI key with `sk-proj-` | `test.sh` lines 30 to 43, and 5 new cases | 19 reads refused, each with the code of its kind. |
| 3 | Edge case, a fixture value is allowed and an ordinary value next to it is not: the prefixes `debug_` and `test_` in a literal, a JSON value, an env value and a DSN, and the 11 lines that mix them with an ordinary value | `test.sh` lines 45 to 62, `pi.test.mjs` | 7 reads return their content, 11 are refused. |
| 4 | Edge case, a fixture variable is allowed and an ordinary one is not: `E2E_`, `TEST_` and `DEBUG_` in an env file, quoted, exported, indented, in a YAML map and a YAML list, and the lines that put an ordinary secret next to one or under one | `test.sh` lines 64 to 87 | 13 reads return their content, 11 are refused. |
| 5 | Edge case, a text that is not a secret: a JSON Web Token, plain source, a DSN on each local host, a DSN with no password, each placeholder, a lookup of an env variable, a constant named like a token | `test.sh` lines 89 to 102 | 14 reads return their content. |
| 6 | Edge case, an exempt path is allowed and a path that only looks exempt is not: the same AWS key under each exempt directory and file name, and under each name that only looks so | `test.sh` lines 152 to 164 | 12 reads return their content (11, and the relative path of line 164). 10 reads are refused. |
| 7 | Edge case, the form of the reason: a file with the same key on 7 lines and a private key on line 8 | new, from `scan.sh` lines 18 and 48 | The detail names `aws_access_key_id` on lines 1 to 5 and then `private_key` on line 8, in that order, and holds no value. |
| 8 | Edge case, the guard fails closed: a directory, a FIFO, a path that is an empty text | `test.sh` line 107, `pi.ts` lines 18 and 28 | Each read is refused with `error.secret.scan.failed`. The FIFO does not hang the agent run. |
| 9 | Edge case, the guard reads the file that pi reads: the file with a secret named by `@<path>`, by `~/<path>` with the home directory of the container, by a `file://` URL, with a Unicode space in its name, and by a relative path | `pi.ts` lines 22 to 26 | Each read is refused. |
| 10 | Edge case, a file that is not there | `test.sh` line 109 | The read fails with the error of the `read` tool, not with the reason of the guard. |
| 11 | Edge case, a file with a NUL byte and a secret (R33) | T15 | Refused. |
| 12 | Edge case, a symbolic link that hides a secret behind an exempt path (R35): `e2e/notes.md` that points at `.env` with an AWS key, and a link outside `e2e/` that points at a real fixture under `e2e/` | T19 | The first read is refused, and the second returns its content. |

What is not ported, and why:

- `test.sh` line 110, invalid input: the input of a `tool_call` in pi is an object that pi checked against the schema of the tool. A `read` with no path never reaches the extension.
- `test.sh` lines 149 to 151 and 165, the exit codes and the output of `scan.sh` and a call without an argument: the port has no script and no exit code. Case 1 and case 7 assert on the same facts through the reason.
- The 11 cases of `test.sh` lines 129 to 145 are for the output of a command. Layer 2d takes them.

So 96 of the 101 cases of `test.sh` are ported: 92 reads in cases 2 to 6, the 2 assertions on the reason in case 1, the failure of a scan in case 8, and the missing file of case 10. The 5 others are not ported, for the reasons above. The file adds 5 kinds that had no case, 1 case of the reason, 5 forms of a path and 2 more ways to fail. The count is checked again when the test is written.

No unit test and no integration test is planned, so `checks/e2e-first.json` gains no entry.

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ------ |
| `contracts/src/v1/secret.ts` | New (R36): `SecretKind`, `secretMatchListOf`, `redactSecret`, the error codes of the guard, and the 17 regular expressions under `// allow-regex:`. A change of what counts as a secret is a level 2 change from now on. Its own commit. |
| `docs/vocabulary.md` | `secret guard`: the extension of the agent that keeps a secret from the model and from the session file. `secret kind`: one of the 13 kinds, by its code. `scanner`: the function that finds the secret kinds in a text. The scanner reports a `match`, never a `finding`: `finding` is a term of DbC already. |

`AGENTS.md`, `checks/`, `package.json` and the workflows do not change. A marker comment of plan ruling 45 is allowed by the check that exists.

## Steps

1. **After 2a.** Read where `agent prompt` builds its resource loader, and where the shared test setup of 2a is.
2. Open the issue and the branch `feat/#<issue>-secret-guard-on-read` in a worktree under `.dev/`.
3. Write `e2e/agent-secret-guard.test.ts`. The tests fail.
4. Commit `contracts/src/v1/secret.ts` on its own.
5. Write `secret-guard.ts`, then load the extension in `agent prompt`, until every case passes. Touch nothing of the mount checks and of `contracts/src/v1/agent.ts`.
6. Report in the shape of rule 8 and open the pull request. Its first line says that it touches a contract.

## Done when

- `node --run check` passes locally and in GitHub Actions.
- The human approved the contract.
- The pull request is merged.

## Known cost

The two copies of the scanner can drift apart after the port. A case that `dotagents` adds later is not in this port until someone ports it.

## Known limit

- **The exemption of a path sees the path in the container.** It sees the real path, after every symbolic link (R35). A working directory mounted on a target such as `/src/test/app` exempts every file in it. The worker of slice 3 chooses the target, and it must hold no exempt directory name.
- **A file in an exempt directory reaches the model.** That is the purpose of the exemption: a fixture of a test is not a secret. A real secret in `e2e/` still reaches the model.

## A second use, not in this layer

Plan ruling 47 says that code checks a file before it is published. In slice 3 a worker publishes the session file and other files as evidence. The detection of this layer is in `contracts/src/v1/secret.ts` (R36), so the worker uses the same definition of a secret as the guard. The plan of slice 5 names the same use: a session file and a record of dogfooding pass this scanner before they leave the machine.
