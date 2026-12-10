# Slice 2c: secret guard on `read`

Status: planned, detailed on 2026-12-09. R33 rules D18, and R35 rules D32. R36 places the detection in a contract. The review of this plan added R40, R43 to R47 and R50. No decision of this layer is open. Built, in issue #47. It needs 2a, and it runs in wave 2 next to 2b (R19).

`2-agent.md` holds the trials and the rulings of slice 2. R5 and R11 rule this layer.

## Result

The agent refuses to read a file that holds a secret, and reads a clean file. The model receives the reason, never the value.

## Scope

In scope:

- `contracts/src/v1/secret.ts` (R36): the detection, shared by every program that asks whether a text holds a secret. `SecretKind`, the 13 kinds as codes. `secretMatchListOf(text)`, which returns each match with its kind and its line. The error codes of the guard. Layer 2d adds the place of the value of a match and `redactSecret` (R45): no case of this layer can read them (T25). It needs no agent, no pi and no file, so the worker of slice 3 checks a file before a publication with it (plan ruling 47), and dogfooding too. A contract file, in its own commit.
- `agent/src/extension/secret-guard.ts`: the pi part only. The path that pi reads and its real path (R35), the exemptions of a path, the worker thread that runs the scan (R46), and the `tool_call` handler that refuses a `read` when the detection finds a secret in the file.
- `agent/src/extension/secret-guard.test.ts`, one unit test for the limit of a scan (R46).- The loading of the extension in `agent prompt`, as an inline extension of the SDK. It always loads, and no option turns it off.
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
| `test.sh` | 169 | 93 checks, 112 cases once its two loops expand | 101 cases. The other 11 are for the output of a command, and 2d takes them. |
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
| 6 | `private_key` | `Private key` | The line `-----BEGIN <kind> PRIVATE KEY-----`, with or without a kind. The port finds more (R40): see below. | line 37 |
| 7 | `github_token` | `GitHub token` | A token of the forms `ghp_`, `gho_`, `ghu_`, `ghs_`, `ghr_` with 36 characters, or `github_pat_` with 60 or more | line 38 |
| 8 | `slack_token` | `Slack token` | `xoxa-`, `xoxb-`, `xoxp-`, `xoxr-` or `xoxs-` and 10 or more characters | line 39 |
| 9 | `stripe_live_key` | `Stripe live key` | `sk_live_` or `rk_live_` and 24 or more characters | line 40 |
| 10 | `google_api_key` | `Google API key` | `AIza` and 35 characters | line 41 |
| 11 | `anthropic_or_openai_api_key` | `Anthropic or OpenAI API key` | `sk-`, then `ant-` or `proj-` or nothing, and 32 or more characters | line 42 |
| 12 | `password_literal` | `Password or secret literal` | `password`, `passwd`, `secret`, `api_key`, `access_token` or `auth_token` in their spellings, `:` or `=`, and a quoted value of 8 or more characters with no space (`-i`) | line 43 |
| 13 | `env_file_secret` | `Password or secret in env file` | At the start of a line, an upper-case name that ends with `PASSWORD`, `PASSWD`, `SECRET`, `TOKEN`, `API_KEY` or `PRIVATE_KEY`, `=`, and 8 or more characters. The port finds more (R43): see below. | line 44 |

What the port finds beyond `scan.sh`, each ruled after a trial of `2-agent.md`:

- **Kind 6, any private key** (R40, T21). A marker line is `-----BEGIN <label>-----` or `-----END <label>-----`, where the label is capitals, digits and spaces and holds `PRIVATE KEY`. So `PGP PRIVATE KEY BLOCK` and `TSS2 PRIVATE KEY` are found, and a certificate or a public key is not. A marker of either kind is a find, on its own line: a text that holds only the end of a key is refused too.
- **Kind 13, where the name starts** (R43, T23). At the start of the line, or after whitespace, `:`, `|`, `>`, `+`, `-`, `"`, `'` or a backquote. So a secret behind a line number, a `+` of a diff or the time of a log line is found. The same holds for the mask of a fixture variable.
- **Kind 13, a second form** (R43, T23): `NAME : value` and `NAME = value`.
  1. The sign is `:` followed by whitespace, or `=` with whitespace on at least one side. `NAME=value` stays the first form.
  2. The value is one value of 8 or more characters, with or without quotes. It is the last thing on the line, or a comment after `#` or `//` follows it.
  3. A value without quotes is dropped when it is code: a word of letters and `_` only, a number, names joined by `.`, `::` or `->`, a path or a URL, or a value that holds `(`, `[`, `{`, `$`, `<`, `,` or `;`.
  4. The mask of a fixture variable and the values that start with `debug_` or `test_` hold as for the first form.
- **The decoded view** (R47, T27). Before the scan, each double-quoted string that holds a backslash is decoded in place, as JSON does. A decoded string that holds such a string is decoded again, to a depth of 6. A match is found in the view, and its line is the line of the text. So a secret inside a JSON line, or inside a JSON text inside a JSON line, is found.
- **A NUL byte ends a line for the patterns** (R50, T30), as a line feed does. The line number of a match counts line feeds only. So a secret between two variables of `/proc/self/environ` is found, and the mask of a fixture variable ends at the next NUL byte.

### The exemptions

| Exemption | How `scan.sh` does it | Where |
| --------- | --------------------- | ----- |
| A path with a directory named `e2e`, `test`, `tests`, `testdata` or `__tests__` | The path as the adapter gives it, with `/` in front, matches `*/<name>/*`. `pi.ts` gives the absolute path, so a directory anywhere above the file counts, the working directory included. | line 6 The port checks the real path instead (R35): a symbolic link under `e2e/` to a secret is not exempt (T19). |
| A file named `*.test.*`, `*.spec.*` or `*_test.go` | The last part of the path | line 7 |
| A variable whose name starts with `E2E_`, `TEST_` or `DEBUG_` | Before any pattern runs, `sed` removes its value: at the start of a line, after an optional `- ` or `export `, then `=` or `:` with a space. Only the first one on a line. The port lets the name start where a name of kind 13 may start (R43), and it puts a sign that no pattern accepts in the place of the value. | lines 11, 12 |
| A value that starts with `debug_` or `test_` | A find of kind 12 or 13 is dropped when its value starts so. A find of kind 4 or 5 is dropped when its password starts so. It is checked for each find, so a second value on the same line still counts. The port reads the value of the find itself (R43). | lines 23, 24 |
| A DSN on `localhost`, `127.0.0.1` or `192.168.x.x` | A find of kind 4 or 5 is dropped when its host is exactly one of them | line 22 |
| A placeholder such as `${NAME}`, `$NAME` or `<password>` | Not an exemption: the patterns of kinds 4, 5, 12 and 13 do not take `$`, `<` or `{` where a value starts | lines 35, 36, 43, 44 |
| A JSON Web Token | Not an exemption: no pattern matches one | none |
| A file that is not there, not a regular file or not readable | Exit 0, so the read goes on. For the port, a file is not there when none of the five names of pi finds it (R44). | line 5 |
| A binary file | `grep -I` skips a file with a NUL byte. The port does not keep this exemption (R33, T15). | line 18 |

### The reason

`pi.ts` gives the reason `secret-guard: read blocked because <file> contains possible sensitive data:` and then one line for each kind: `<label> (lines <n>,<n>)`. The lines of a kind are the first five distinct lines. When the scan fails, the reason is `secret-guard: read blocked because the scan failed.`

The port gives an error code instead (R36, plan ruling 44), in the form of the error line of 2a: the code, then its detail as JSON. The model reads it as well as the text.

| Error code | When | Detail |
| ---------- | ---- | ------ |
| `error.secret.read.refused` | The file holds a secret | `path`: the real path. `secret`: one item for each kind, in the order of the table above, with `kind` and `line`, the first five distinct lines. |
| `error.secret.scan.failed` | The path is empty, the session is aborted, the path is not a regular file, the file is larger than 32 MiB (R71), the scan throws, or the scan takes more than 10 seconds (R46) | `path`, when there is one |

The detail never holds a value. The codes are in `contracts/src/v1/secret.ts`, so a test asserts on them, and the worker of slice 3 can read them.

## What the port keeps

- The 13 kinds and their order. Their names become codes (R36).
- Every exemption of the table above but the binary file (R33), with the result of each case of `test.sh`.
- The limit of five lines for each kind in the reason. The reason never holds the value. Its form becomes an error code (R36).
- **It fails closed.** A path that is empty or not a text, a session that is aborted, a path that is not a regular file, a file larger than 32 MiB (R71), a scan that throws and a scan that takes more than 10 seconds each refuse the read with `error.secret.scan.failed`. The 10 seconds are the limit that `pi.ts` gives `scan.sh` (line 34). T13 shows that pi refuses the call by itself when a `tool_call` handler throws. The extension still catches its own error, so that the reason is its own code and not the message of a stack.
- **The path that pi reads.** `pi.ts` turns the path into the file that the `read` tool of pi opens: Unicode spaces become spaces, a leading `@` goes, `~` and `~/` become the home directory, a `file://` URL becomes a path, and a relative path resolves against the working directory. The scanner then reads that file. **pi tries four more names when that path does not exist** (R44, T24), in this order: the narrow space of macOS, U+202F, before `AM.` or `PM.`, the name in the NFD form, `’` for `'`, and the last two together (`resolveReadPathAsync` in `core/tools/path-utils.js` of pi 1.8.0). The port tries the same five names in the same order and scans the first one that exists. pi 1.8.0 exports no function for it, so the names are a copy.

## What the port changes

- The scanner is TypeScript, not `bash` with `grep` and `sed`. It runs inside the agent process, so the image needs no extra program.
- **The scan runs in a worker thread, with a limit of 10 seconds** (R46, T26). The main thread of the agent never runs a pattern, so it answers a stop and writes its events while a scan runs. The guard ends the thread at the limit, and when the session is aborted. `pi.ts` does the same with a process of its own.
- The 17 regular expressions of `scan.sh` stay regular expressions, by the grant of the human (R11), but for kinds 4 and 5. Each one sits under the marker comment `// allow-regex: <reason>` of plan ruling 45. Four of them are helpers (lines 11, 22, 23, 24), and 13 are the kinds.
- **Kinds 4 and 5 are walks, not regular expressions** (R46, T26). Kind 4 starts from each `://` and kind 5 from each `@tcp(` or `@unix(`, and each walks back and forth from there. They return what the two regular expressions return, in linear time.
- The code follows the other lints: linear branches, no comment, every parameter checked with zod.
- The detection is in `contracts/src/v1/secret.ts` and takes a text (R36). Reading the file is the work of `secret-guard.ts`.
- **The scanner returns each match** with its kind and its line in the original text. The reason is built from that list. Layer 2d adds the place of the value of each match and redacts it (R41, R45), so the guard and the redaction detect the same thing. The mask of a fixture variable keeps the positions, where `scan.sh` removes the value.
- A file that is not there: `pi.ts` throws from `stat`, so pi refuses the call with the message of the error. The port lets the call go on instead, and the `read` tool of pi fails with its own error. The model sees a failed call in both. Level 3.
- A text with a NUL byte is scanned like any other text (R33), and a NUL byte ends a line for the patterns (R50).
- The exemptions of a path check the real path, with every symbolic link, `.` and `..` resolved (R35, T19).
- The reason is an error code, not the text of `pi.ts` (R36).
- These are the nine points where the port leaves the behaviour that R11 keeps: the NUL byte (R33), the real path (R35), the error code (R36), the label of kind 6 (R40), where kind 13 starts and its second form (R43), the walks of kinds 4 and 5 (R46), the decoded view (R47), and the NUL byte as the end of a line (R50).

### Traps of the port

`grep -E` and the regular expressions of JavaScript differ. Each trap below changes a result if the port misses it.

- **A line at a time.** `grep` matches inside one line. In JavaScript `[^...]` also matches a line feed. The scanner splits the text into lines first, and a line number counts from 1.
- **`[[:space:]]` is not `\s`.** In JavaScript `\s` also matches the Unicode spaces. The port writes `[ \t\n\v\f\r]`.
- **Each match, not each line.** `grep -o` prints each match, and the exemption of a value is checked for each one. A line counts when one match on it stays.
- **A match goes on after the end of the one before.** The port uses the flag `g` and `matchAll`, which do the same.
- **The case.** Kinds 2, 3 and 12 ignore case. The checks of `debug_` and `test_` do not, so `TEST_` in a value is a find.
- **The mask first.** The values of `E2E_`, `TEST_` and `DEBUG_` are masked before any pattern runs, and only the first one of a line. The mask puts a sign that no pattern accepts in the place of the value. With spaces there, the second form of kind 13 took the word after a fixture variable as its value (T27).
- **The value of a match.** `scan.sh` runs the exemptions of lines 22 to 24 on `<line number>:<text of the match>`, as `grep -n -o` prints it. The port reads the value of the match itself, because a match of kind 13 can start in the middle of a line (R43).
- **The time.** `grep` runs in linear time, and a regular expression of JavaScript does not. As regular expressions, kinds 4 and 5 try each character of a line as a start and read to its end: a line of 50 KB with no secret took 4.5 seconds, and a line of 1 MiB did not end (T26). The same trap is in any loop that builds a text again for each match.
- **A part with no room for a match.** With a NUL byte as the end of a line, a text of NUL bytes is a million empty lines. The port skips a part that is shorter than the shortest match, which is 9 characters.
- **The quotes of the view.** The view is for the patterns only. The line of a match is counted in the text, where a `\n` inside a string is two characters and no line feed.

## Tests, written first

`e2e/agent-secret-guard.test.ts` runs the real `agent run` and `agent prompt`, with the shared setup of 2a (after 2a). For each test the test writes the files of its cases into the working directory, and the fake scripts one `read` for each file and then a final text. One agent run covers one test. The test then reads the requests that the fake received: each `read` comes back either as the content of the file, or as a failed tool result with the reason.

Rules for the test file:

- **No secret in a document.** The input of each case is the input of `test.sh` at the line named below. It is not written in this plan: this plan is published, and the scanner would refuse to read it.
- **Split the values.** As `test.sh` does, the test writes a value in two parts that it joins, for example `"AKIA" + "…"`, so that no scanner of a forge refuses the push.
- **The working directory.** Its target in the container holds no exempt directory name, for example `/work`. The test file itself sits under `e2e/` and is exempt by its own rule.

| # | Case | Source | Expected |
| - | ---- | ------ | -------- |
| 1 | Happy case: one file with an AWS access key id on line 1, and one clean file | `pi.test.mjs`, `test.sh` lines 115, 116 | The first read is refused with `error.secret.read.refused`, and its detail names `aws_access_key_id` on line 1 and does not hold the value. The second read returns the content. |
| 2 | Edge case, each kind is refused: the 14 cases of `test.sh` for a kind, and one new case for each kind that has none: an AWS session token, a Slack token, a Stripe live key, a Google API key, and an OpenAI key with `sk-proj-`. Then the forms that the review added. For R40: a `PGP PRIVATE KEY BLOCK`, and a text with an `END` marker only. For R43: a secret of kind 13 behind `12:` and behind the time of a log line, and the forms `NAME: value`, `NAME : value`, `NAME = value` and a quoted value after `NAME: `. For R47: a JSON text inside a string of a JSON text, a JSON log line with a quoted message, and a secret on the second line of a text inside a JSON line. | `test.sh` lines 30 to 43, 5 new cases, and T21, T23 and T27 | Each read is refused with the code of its kind: the 19 first ones, and 11 more. |
| 3 | Edge case, a fixture value is allowed and an ordinary value next to it is not: the prefixes `debug_` and `test_` in a literal, a JSON value, an env value and a DSN, and the 11 lines that mix them with an ordinary value | `test.sh` lines 45 to 62, `pi.test.mjs` | 7 reads return their content, 11 are refused. |
| 4 | Edge case, a fixture variable is allowed and an ordinary one is not: `E2E_`, `TEST_` and `DEBUG_` in an env file, quoted, exported, indented, in a YAML map and a YAML list, and the lines that put an ordinary secret next to one or under one | `test.sh` lines 64 to 87 | 13 reads return their content, 11 are refused. |
| 5 | Edge case, a text that is not a secret: a JSON Web Token, plain source, a DSN on each local host, a DSN with no password, each placeholder, a lookup of an env variable, a constant named like a token. Then the texts that the review added. For R43: a constant with spaces around `=` and a number, a lookup of a variable behind `NAME = `, a word of letters behind `NAME: `, a path behind `NAME = `, and a fixture variable with a long word after its value. For R47: a line with a password name and a quoted value of two escaped characters. For R46: a file with one base64 line of 1 MiB. | `test.sh` lines 89 to 102, and T23, T26 and T27 | Each read returns its content: the 14 first ones, and 7 more. For the base64 line, pi returns its note on a long line. As regular expressions, kinds 4 and 5 do not end on that file. |
| 6 | Edge case, an exempt path is allowed and a path that only looks exempt is not: the same AWS key under each exempt directory and file name, and under each name that only looks so | `test.sh` lines 152 to 164 | 12 reads return their content (11, and the relative path of line 164). 10 reads are refused. |
| 7 | Edge case, the form of the reason: a file with the same key on 7 lines and a private key on line 8 | new, from `scan.sh` lines 18 and 48 | The detail names `aws_access_key_id` on lines 1 to 5 and then `private_key` on line 8, in that order, and holds no value. |
| 8 | Edge case, the guard fails closed: a directory, a FIFO, a path that is an empty text, and a file of 32 MiB and one byte (R71). A file of exactly 32 MiB is read. | `test.sh` line 107, `pi.ts` lines 18 and 28 | Each read but the last is refused with `error.secret.scan.failed`. The FIFO does not hang the agent run. |
| 9 | Edge case, the guard reads the file that pi reads: the file with a secret named by `@<path>`, by `~/<path>` with the home directory of the container, by a `file://` URL, with a Unicode space in its name, and by a relative path. Then one file for each of the four more names of pi (R44): the file exists under the second name only, and the read asks for the first. | `pi.ts` lines 22 to 26, and T24 | Each read is refused. |
| 10 | Edge case, a file that is not there | `test.sh` line 109 | The read fails with the error of the `read` tool, not with the reason of the guard. |
| 11 | Edge case, a file with a NUL byte and a secret (R33), a secret of kind 13 between two variables with NUL bytes, and one behind a fixture variable and a NUL byte (R50) | T15, T30 | Each read is refused. |
| 12 | Edge case, a symbolic link that hides a secret behind an exempt path (R35): `e2e/notes.md` that points at `.env` with an AWS key, and a link outside `e2e/` that points at a real fixture under `e2e/` | T19 | The first read is refused, and the second returns its content. |

What is not ported, and why:

- `test.sh` line 110, invalid input: the input of a `tool_call` in pi is an object that pi checked against the schema of the tool. A `read` with no path never reaches the extension.
- `test.sh` lines 149 to 151 and 165, the exit codes and the output of `scan.sh` and a call without an argument: the port has no script and no exit code. Case 1 and case 7 assert on the same facts through the reason.
- The 11 cases of `test.sh` lines 129 to 145 are for the output of a command. Layer 2d takes them.

So 96 of the 101 cases of `test.sh` are ported: 92 reads in cases 2 to 6, the 2 assertions on the reason in case 1, the failure of a scan in case 8, and the missing file of case 10. The 5 others are not ported, for the reasons above. The file adds 5 kinds that had no case, 1 case of the reason, 5 forms of a path and 2 more ways to fail. The review added the forms of R40, R43, R44, R46, R47 and R50 to cases 2, 5, 9 and 11. The count is checked again when the test is written.

One unit test is planned (R46): `agent/src/extension/secret-guard.test.ts`. It gives the scan a limit of its own and a text that needs longer, and expects `error.secret.scan.failed` at the limit. It does the same with an abort. No E2E test can reach this path at a fair cost: with the limit of 10 seconds the file must be about 90 MiB, and the size depends on the machine (T26). `checks/e2e-first.json` gains the entry of this file, which is a level 2 change. Layer 2d adds its paths to the same file (R37).

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ------ |
| `contracts/src/v1/secret.ts` | New (R36): `SecretKind`, `secretMatchListOf`, the error codes of the guard, and the regular expressions under `// allow-regex:`. Layer 2d adds `redactSecret` (R45). A change of what counts as a secret is a level 2 change from now on. Its own commit. |
| `checks/e2e-first.json` | One entry (R46): `agent/src/extension/secret-guard.test.ts`, kind `unit`, with the reason that no input of a program reaches the limit of a scan at a fair cost. |
| `docs/vocabulary.md` | `secret guard`: the extension of the agent that keeps a secret from the model and from the session file. `secret kind`: one of the 13 kinds, by its code. `scanner`: the function that finds the secret kinds in a text. The scanner reports a `match`, never a `finding`: `finding` is a term of DbC already. |

`AGENTS.md`, the other files of `checks/`, `package.json` and the workflows do not change. A marker comment of plan ruling 45 is allowed by the check that exists.

## Steps

1. **After 2a.** Read where `agent prompt` builds its resource loader, and where the shared test setup of 2a is.
2. Open the issue and the branch `feat/#<issue>-secret-guard-on-read` in a worktree under `.dev/`.
3. Write `e2e/agent-secret-guard.test.ts` and the unit test of R46. The tests fail. Commit nothing yet.
4. Write `secret-guard.ts`, then load the extension in `agent prompt`, until every case passes. Touch nothing of the mount checks and of `contracts/src/v1/agent.ts`.
5. Commit `contracts/src/v1/secret.ts` on its own, then the tests with the code that makes them pass. No commit holds a test that fails.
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
- **A key that kind 6 does not find** (R40): an OpenVPN static key, the form of ssh.com with four dashes, a PuTTY `.ppk` file, and a key with no marker line at all.
- **A value that kind 13 does not find** (R43): a value of letters only behind `NAME: `, a value that is not the last thing on its line, and a lower-case name with no quotes around its value. One wrong find stays: a name with a digit in it as the value of `NAME = `, in code.
- **Minified code** (R43): a line such as `var CHARS_PER_TOKEN=3.5,` with more code behind it is a find of kind 13, so the read of that file is refused. T23 found one such line in 16,602 real files.
- **A form that the patterns of `scan.sh` never found** (T22): a quoted value with a space in it, a URL password with `$` or `/`, and a GitHub token with 4 more characters.
- **A string that the view does not decode** (R47): a single-quoted string with a backslash, and a string that is escaped more than 6 times. A text with an odd number of quotes pairs them wrongly from there on.
- **A text in UTF-16** (R50): it holds a NUL byte after each letter, and no pattern finds anything in it.
- **A file that needs more than 10 seconds** (R46) is refused, whether it holds a secret or not. In T26 that was a log of about 90 MiB.
- **A file larger than 32 MiB** (R71) is refused without being read, whether it holds a secret or not, so that the memory of a scan stays bounded. An exempt file is not read, so the limit does not apply to it.
- **The five names are a copy of pi 1.8.0** (R44). When a later pi tries a sixth name, the guard of this layer lets that read through, and the guard of 2d redacts its result.

## A second use, not in this layer

Plan ruling 47 says that code checks a file before it is published. In slice 3 a worker publishes the session file and other files as evidence. The detection of this layer is in `contracts/src/v1/secret.ts` (R36), so the worker uses the same definition of a secret as the guard. The decoded view of R47 is what lets it check a session file and a file of events, which are JSON lines: read as plain lines, 4 of 6 lines with a secret passed (T27). The plan of slice 5 names the same use: a session file and a record of dogfooding pass this scanner before they leave the machine.
