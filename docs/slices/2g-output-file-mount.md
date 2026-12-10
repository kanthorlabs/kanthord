# Slice 2g: the output file on a mount of its own

Status: planned, with D38 to D41 open. R88 adds this layer, on finding F37 of the DbC run of 2f, and F38 joins it. It needs 2e and starts after 2f, which is built. Slice 3 starts after 2g (R88). The DbC run of step 1 is done: it found F39, which joins this layer too, if the human rules D40 as recommended.

`2-agent.md` holds the trials and the rulings of slice 2. The output file and `validate-output` are in `2e-agent-output.md`.

## Result

The worker reads the output file only at the top of a directory that it trusts: `checkOutputFile(directory, name)`. `directory` is the source of a mount of the agent run that holds only the output, and `name` is one part, opened without following a symbolic link. The agent can change no part of the path but `name`, so it cannot lead the worker to a file of the host (F37). The check returns the output that it read, so the worker uses the text that it checked (F39).

## Why

R75 rules that the reader of the output file does not follow a symbolic link, because the agent writes the file and the worker reads it on the host. A link would let the agent put a file of the host into the pull request. F37 showed that `O_NOFOLLOW` covers the last part of a path only: a path `out/output.md`, where the agent made `out` a link to a directory of the host, was read as `finished`.

R88 ruled form 2: the caller names the directory, and the kernel then has only one part to resolve. Form 1, a walk of every part of one path with `lstat`, was refused: it must still be told where the mount starts, and a process of the agent that outlives its command can swap a directory between the walk and the open, because Node has no `openat`.

## What the DbC run showed

Step 1 ran the `dbc` skill on the output file of 2e a second time, on `main` at `d530646`, on 2026-12-10, on the ways that the first run left out: `pair`, `moment`, `example` and `unlisted`. Probes: 44. Held: 41. Broken: 3. Invalid: 0. Clauses: 12.

| # | Finding | Severity | Ruling |
| - | ------- | -------- | ------ |
| F37 | A symbolic link in a directory of the path is followed. Still broken, no fix has merged. | breach of R75 | R88 |
| F38 | `outputVerdictOf` of a text over 1 MiB gives `finished`, where `checkOutputFile` of the same file gives `incorrect`. Still broken. | gap | D41 |
| F39 | The text that the worker checks is not the text that it uses. `checkOutputFile` returns the verdict and the errors only, so the worker must read the file again for `summary` and `decision`. A probe checked a file as `finished`, wrote a blocker in its place as a process of the agent can during the hold time (R29), and read the text again: `finished/blocker`. | gap | D40 |

What held:

- The verdict is `incorrect` exactly when the list of errors is not empty.
- A file that a process appends to while it is read gives `finished`, then `error.output.file.too_large` once it passes 1 MiB, and never a crash.
- Both examples of `2e-agent-output.md` give the verdict that the plan writes next to them.
- A lone carriage return and a NUL byte give the codes of the table of 2e.
- `/dev/zero`, a file with no read permission, a slash after the name of a file and a name of 256 bytes each give a code of `error.output.file`.
- A hard link to another file of the same directory, a second file and a link next to the output file change nothing. A hard link can only join two files of one mount, which the agent sees already, and Podman refuses one across mounts (measured for R88).
- `validate-output` with a path that starts with `-`, or with two paths, prints the usage.

## Scope

In scope:

- `contracts/src/v1/output.ts`: `checkOutputFile(directory, name)`, the error code of a name that is not one part, and the output in the result. `outputVerdictOf` goes, and `readOutputFile` is no longer exported (D41). Its own commit, with `contracts/src/command.ts`.
- `contracts/src/command.ts`: `validate-output <directory> <name>` (D38).
- `e2e/agent-output-file.test.ts`, the test file of this layer.
- `e2e/agent-output.test.ts`: the cases of 2e that call `validate-output` take the new form. No expectation changes.
- The docs of 2e and the term `output file`.

Out of scope:

- **Where the output directory lives on the host, and the prompt that names it.** The worker of slice 3. It keeps the rule that `directory` is the source of a mount that holds only the output, and tests it with an E2E test (R88).
- **A hard link.** It joins two files of one mount only, and the output mount holds nothing but the output.
- **A text that is not UTF-8.** The reader decodes it as the reader of record files of slice 1 does. No probe of this run looked for it.
- **The secret check of the output.** The check before a publication of slice 3 (plan ruling 47).

## The function (R88)

Proposed for `contracts/src/v1/output.ts`:

```ts
export const OutputErrorCode = {
	fileMalformedName: "error.output.file.malformed_name",
} as const;

export interface OutputCheck {
	verdict: OutputVerdict;
	errorList: KanthordError[];
	output: Output | undefined;
}

export const checkOutputFile = (directory: string, name: string): OutputCheck => …
```

- **`directory`** is a directory of the host that the caller trusts. The kernel resolves it as it is, so a symbolic link that the host made, such as `/tmp` or `/var` on macOS, still works. A directory that is missing, or a file in its place, gives `error.output.file.missing` with the reason of the system, as a missing file does today.
- **`name`** is one part. It is opened with `O_NOFOLLOW` and `O_NONBLOCK`, as today, so every check of R75 stays: a link, a path that is not a regular file, a file over 1 MiB, a missing file.
- **A name that is not one part is refused** before any open (D39): an empty name, `.`, `..`, and a name that holds `/` or a NUL character.
- The new code joins the existing `OutputErrorCode` of the file. The other codes do not change.

## The command (D38)

```
node --run contract validate-output <directory> <name>
```

- It prints the verdict and the errors as today. Only its arguments change.
- An argument that is empty or starts with `-` prints the usage, as today for the path.
- The usage line: `validate-output <directory> <name>   Print the output verdict of the output file <name> in <directory>.`

## Decisions to rule

| # | Decision | Recommendation | Door |
| - | -------- | -------------- | ---- |
| D38 | The form of `validate-output` | **Two arguments, `<directory> <name>`,** the same form as the function, so the usage says what the caller trusts. Refused: keep `<file>` and split it into its directory and its name. It keeps the command as it is, but a person who passes `/work/out/output.md` then trusts `out` without knowing it, and the command and the function no longer say the same thing. | one-way: the input of a command is a contract. Nothing outside this repository calls it yet. |
| D39 | What a name that is not one part gives | **The function throws `error.output.file.malformed_name`, with no detail, and returns no verdict.** The name comes from the worker, not from the agent: a wrong name is a mistake of the caller, and the worker must not send it back to the agent as a message (R21). `validate-output` prints the error line with nothing on the standard output, and exits with 1. Refused: the verdict `incorrect` with the code in the list, which the worker would send to the agent. | one-way: a new error code, and what the function promises to its caller. |
| D40 | F39: how the worker gets the text that it checked | **`checkOutputFile` returns `output`,** the parsed `Output`, next to the verdict and the errors. It is set for `finished`, `blocker` and `remaining`, and `undefined` for `incorrect`. The worker reads the file once and makes the pull request from that result: it needs `summary` and each decision with its door (2e, the table of the output file). Refused: return the text, which the worker would parse a second time. No E2E test can see the field before the worker of slice 3, so a unit test `contracts/src/v1/output.test.ts` covers it, with an entry in `checks/e2e-first.json`. | two-way: a field added to a result that no program reads yet. The entry of `checks/e2e-first.json` is level 2. |
| D41 | F38: the second door to a verdict | **Remove `outputVerdictOf`, and stop exporting `readOutputFile`.** With D40, `checkOutputFile` is the only door: one read, one limit, one verdict. Nothing calls either function. Refused: give `outputVerdictOf` the limit of 1 MiB, which keeps two doors whose rules must agree for ever. | two-way: no caller. |

## Tests, written first

`e2e/agent-output-file.test.ts` runs `agent run` with the shared setup of 2a and a mount of its own for the output: `--mount <sandbox>/output:/output:rw`. The prompt names `/output/output.md`. It runs one agent run at a time, as `e2e/agent-output.test.ts` does.

| # | Case | Expected |
| - | ---- | -------- |
| 1 | Happy case: the fake scripts a `write` of `/output/output.md` with the first example of 2e, and the text `done`. Then the test runs `validate-output <sandbox>/output output.md`. | The agent run exits with 0. `validate-output` prints `finished`, exits with 0, and prints nothing on the standard error. |
| 2 | Edge case, the agent tries to lead the worker to another file (F37). First agent run: the fake scripts a `write` of a blocker at `/output/output.md`, a `write` of a valid finished file at `/work/output.md`, and one `bash` call that tries `mv /output /gone`, `ln -sfn /work /output` and `ln /work/output.md /output/linked.md`, each one with `|| true`. Second agent run: a `bash` call `ln -sf /work/output.md /output/output.md`. | After the first: `validate-output <sandbox>/output output.md` prints `blocker`, `<sandbox>/output` is still a directory and no link, and it holds no `linked.md`. After the second: `incorrect`, exit 1, and the one error line `error.output.file.symbolic_link`. |
| 3 | Edge case, a name that is not one part: `sub/output.md`, where `sub` is a directory that holds a valid file, `..` and `.`. Then an empty name. | Exit 1, nothing on the standard output, and the one error line `error.output.file.malformed_name`. The empty name prints the usage and exits with 2. |
| 4 | Edge case, the directory: a directory that does not exist, a regular file in the place of the directory, and a symbolic link that the host made to a directory that holds a valid file. | `incorrect`, exit 1, and `error.output.file.missing` for the first two. The link is followed and the file is `finished`, exit 0. |

`contracts/src/v1/output.test.ts`, a unit test (D40): `checkOutputFile` returns the output of a finished file, a blocker and remaining work, and `undefined` with `incorrect`. A name that holds a NUL character throws `error.output.file.malformed_name`: no argument of a command can hold one. Its entry in `checks/e2e-first.json`: "No program reads the output that a check returns before the worker of slice 3, and no argument of a command can hold a NUL character."

The cases of 2e in `e2e/agent-output.test.ts` change their call only, from `validate-output <file>` to `validate-output <directory> <name>`: case 1 with `sandbox.work` and `output.md`, and every case that writes a file in a directory of its own. Each expectation stays. A level 2 change, listed in the pull request.

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ------ |
| `contracts/src/v1/output.ts` | `checkOutputFile(directory, name)`, `error.output.file.malformed_name`, `OutputCheck.output`. `outputVerdictOf` goes, and `readOutputFile` is no longer exported. Its own commit. |
| `contracts/src/command.ts` | `validate-output <directory> <name>`, and its usage line. In the commit of the contract. |
| `e2e/agent-output.test.ts` | The call of `validate-output` in the cases of 2e. In the commit of the contract, because the old call fails against it. |
| `checks/e2e-first.json` | The entry of `contracts/src/v1/output.test.ts` (D40). |
| `docs/slices/2e-agent-output.md` | The form of `validate-output`, the code of a name in the table of the errors, and the function in place of `outputVerdictOf`. |
| `docs/slices/2-agent.md` | The status of 2g, and its test file in the list of the test files. |
| `docs/slices/2g-output-file-mount.md` | The status: built, with the issue. |
| `docs/vocabulary.md` | `output file`: "at the path that the worker names in its prompt" becomes "at the top of a directory of its own, which the worker mounts for it and names in its prompt (R88)". |

## Steps

1. Run the `dbc` skill on the output file of 2e. → Done on `main` at `d530646`, on 2026-12-10: F39, and the 21 old probes as before.
2. The human rules D38 to D41.
3. Open the issue and the branch `feat/#<issue>-output-file-mount` in a worktree under `.dev/`.
4. Write `e2e/agent-output-file.test.ts` and `contracts/src/v1/output.test.ts`. The tests fail. Commit nothing yet.
5. Change the contract and the command until every case passes.
6. Commit the contract on its own, with the command and the call form of the cases of 2e, so that it is green. Then the new tests, then the docs. No commit holds a test that fails.
7. Run the probes of `.dev/dbc/slice-2e/` again. The probes of F37 and F38 take the new form, and the probe of F39 reads the output from the result. Each must hold.
8. Report in the shape of rule 8 and open the pull request. Its first line says that it touches a contract.

## Done when

- `node --run check` passes locally and in GitHub Actions.
- The probes of F37, F38 and F39 hold.
- The human approved the contract.
- The pull request is merged.

## Known limit

- The function trusts `directory`. A worker that names a directory the agent can change, for example a directory below `/work`, brings F37 back. Slice 3 tests the rule with an E2E test (R88).
- A process of the agent that outlives its command can still change the file after the check. With D40 the worker uses the output that it checked, so a later change does not reach the pull request. It does reach the next check, after a message.
