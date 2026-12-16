# Slice 2g: the output file on a mount of its own

Status: built, in issue #72. D40 is ruled as R89, D38 as R90, the nested `pathname` as R91, D39 as R92 and D41 as R93. No decision is open. R88 adds this layer, on finding F37 of the DbC run of 2f, and F38 joins it. It needs 2e and starts after 2f, which is built. Slice 3 starts after 2g (R88). The DbC run of step 1 is done: it found F39, which joins this layer by R89.

`2-agent.md` holds the trials and the rulings of slice 2. The output file and `validate-output` are in `2e-agent-output.md`.

## Result

The worker reads the output file only below a directory that it trusts: `checkOutputFile(directory, pathname)`. `directory` is the source of a mount of the agent run that holds only the output. `pathname` is relative and can name a file in a nested directory, and no part of it may be a symbolic link (R91). The agent can change only what is below `directory`, and the reader refuses a link at every level of it, so the agent cannot lead the worker to a file of the host (F37). The check returns the output that it read, so the worker uses the text that it checked (F39).

## Why

R75 rules that the reader of the output file does not follow a symbolic link, because the agent writes the file and the worker reads it on the host. A link would let the agent put a file of the host into the pull request. F37 showed that `O_NOFOLLOW` covers the last part of a path only: a path `out/output.md`, where the agent made `out` a link to a directory of the host, was read as `finished`.

R88 ruled form 2: the caller names the directory that it trusts. Form 1, a walk of every part of one path with `lstat`, was refused: it must still be told where the mount starts, and a process of the agent that outlives its command can swap a directory between the walk and the open, because Node has no `openat`.

R91 lets `pathname` hold more than one part, with a walk that has no such race: the kernel refuses a link at any level in one call on macOS, and the walk holds each directory open on Linux. See "The open (R91)".

## What the DbC run showed

Step 1 ran the `dbc` skill on the output file of 2e a second time, on `main` at `d530646`, on 2026-12-10, on the ways that the first run left out: `pair`, `moment`, `example` and `unlisted`. Probes: 44. Held: 41. Broken: 3. Invalid: 0. Clauses: 12.

| # | Finding | Severity | Ruling |
| - | ------- | -------- | ------ |
| F37 | A symbolic link in a directory of the path is followed. Still broken, no fix has merged. | breach of R75 | R88 |
| F38 | `outputVerdictOf` of a text over 1 MiB gives `finished`, where `checkOutputFile` of the same file gives `incorrect`. Still broken. | gap | R93 |
| F39 | The text that the worker checks is not the text that it uses. `checkOutputFile` returns the verdict and the errors only, so the worker must read the file again for `summary` and `decision`. A probe checked a file as `finished`, wrote a blocker in its place as a process of the agent can during the hold time (R29), and read the text again: `finished/blocker`. | gap | R89 |

What held:

- The verdict is `incorrect` exactly when the list of errors is not empty.
- A file that a process appends to while it is read gives `finished`, then `error.output.file.too_large` once it passes 1 MiB, and never a crash.
- Both examples of `2e-agent-output.md` give the verdict that the plan writes next to them.
- A lone carriage return and a NUL byte give the codes of the table of 2e.
- `/dev/zero`, a file with no read permission, a slash after the name of a file and a name of 256 bytes each give a code of `error.output.file`.
- A hard link to another file of the same directory, a second file and a link next to the output file change nothing. A hard link can only join two files of one mount, which the agent sees already, and Podman refuses one across mounts (measured for R88).
- `validate-output` with a path that starts with `-`, or with two paths, prints the usage. This held for the form `<file>` of 2e. Since 2g the command takes two arguments: an argument that starts with `-`, or a third argument, prints the usage.

## Scope

In scope:

- `contracts/src/v1/output.ts`: `checkOutputFile(directory, pathname)`, the open with no link at any level, the error code of a pathname that breaks its form, and the output in the result. `outputVerdictOf` goes, and `readOutputFile` is no longer exported (R93). Its own commit, with `contracts/src/command.ts`.
- `contracts/src/command.ts`: `validate-output <directory> <pathname>` (R90, R91).
- `e2e/agent-output-file.test.ts`, the test file of this layer.
- `e2e/agent-output.test.ts`: the cases of 2e that call `validate-output` take the new form. No expectation changes.
- The docs of 2e and the term `output file`.

Out of scope:

- **Where the output directory lives on the host, and the prompt that names it.** The worker of slice 3. It keeps the rule that `directory` is the source of a mount that holds only the output, and tests it with an E2E test (R88).
- **A hard link.** It joins two files of one mount only, and the output mount holds nothing but the output.
- **A platform other than macOS and Linux.** The function refuses it (R91). The client runs on these two.
- **A text that is not UTF-8.** The reader decodes it as the reader of record files of slice 1 does. No probe of this run looked for it.
- **The secret check of the output.** The check before a publication of slice 3 (plan ruling 47).

## The function (R88, R91)

Proposed for `contracts/src/v1/output.ts`:

```ts
export const OutputErrorCode = {
	fileMalformedPathname: "error.output.file.malformed_pathname",
} as const;

export interface OutputCheck {
	verdict: OutputVerdict;
	errorList: KanthordError[];
	output: Output | undefined;
}

export const checkOutputFile = (
	directory: string,
	pathname: string,
): OutputCheck => …
```

- **`directory`** is a directory of the host that the caller trusts. The kernel resolves it as it is, so a symbolic link that the host made, such as `/tmp` or `/var` on macOS, still works. A directory that is missing, or a file in its place, gives `error.output.file.missing` with the reason of the system, as a missing file does today.
- **`pathname`** is relative, for example `output.md` or `report/output.md`. Each part is not empty, not `.` and not `..`. The file is opened with `O_NONBLOCK`, as today, so every check of R75 stays: a link, a path that is not a regular file, a file over 1 MiB, a missing file.
- **A pathname that breaks its form is refused** before any open (R92): an empty pathname, an absolute one, a part that is empty, `.` or `..`, and a NUL character. `..` must be refused: the walk of Linux would otherwise climb above `directory`. A change of a path is not sanitizing, so `a//b` and `./a` are refused too, and not rewritten.
- **A symbolic link at any level of `pathname`** is `error.output.file.symbolic_link`, as a link at the file is today. A part that is a file where a directory must be is `error.output.file.missing`, with the reason `ENOTDIR`. The open tells the two apart on both platforms: see "The open (R91)".
- The new code joins the existing `OutputErrorCode` of the file. The other codes do not change.

## The open (R91)

The kernel must refuse a link at each level of `pathname`, in a way that a process of the agent cannot race. Node has no `openat` and no `O_NOFOLLOW_ANY` constant, so the function has one branch for each platform, chosen by `process.platform`:

| Platform | How the file is opened | Why no race |
| -------- | ---------------------- | ----------- |
| `darwin` | `realpathSync(directory)`, joined with `pathname`, opened with `O_RDONLY \| O_NONBLOCK \| O_NOFOLLOW_ANY`. `O_NOFOLLOW_ANY` is `0x20000000` in `sys/fcntl.h` of macOS. | One call: the kernel resolves and refuses in the same step. |
| `linux` | `directory` opened with `O_DIRECTORY \| O_NOFOLLOW` after its real path. Each directory part opened through `/proc/self/fd/<fd>/<part>` with `O_RDONLY \| O_NOFOLLOW \| O_NONBLOCK`, with no `O_DIRECTORY`, then `fstat` of its descriptor: a part that is not a directory is `error.output.file.missing` with the reason `ENOTDIR`. The file is opened through the last descriptor with `O_NOFOLLOW \| O_NONBLOCK`. | Each directory stays open by its descriptor, so a rename after its open changes nothing. The `fstat` reads the descriptor that the walk holds, not a path. |
| other | refused | |

- **The real path of `directory` comes first,** on both. `directory` is trusted, and a link of the host such as `/var` or `/tmp` of macOS is resolved there. Without it, `O_NOFOLLOW_ANY` refused every file below `/var`.
- **The flag of macOS is never passed on Linux.** Measured: Linux ignores `0x20000000` and follows the link, with no error.
- **A directory part on Linux is opened without `O_DIRECTORY`.** Measured: with `O_DIRECTORY \| O_NOFOLLOW`, Linux gives `ENOTDIR` both for a link and for a regular file, so the code of the error could not tell a link from a file. Without `O_DIRECTORY`, a link gives `ELOOP`, as on macOS, and the `fstat` finds the file.
- Measured on 2026-12-10, on macOS 26.3.1 and in the image `kanthord-agent` on Linux 6.12, with Node 24.15. The scripts stay local, in `.dev/trial-slice-2/t32-nested-open-mac.mjs` and `t32-nested-open-linux.mjs`. The open of a directory part without `O_DIRECTORY` was measured in the review of the plan, in the image `kanthord-agent` with Node 24.23.

| Probe | macOS | Linux |
| ----- | ----- | ----- |
| `sub/output.md`, a regular file in a directory | opened | opened |
| `evil/output.md`, where the agent made `evil` a link to a directory of the host | `ELOOP` | `ENOTDIR` with `O_DIRECTORY`, `ELOOP` without it |
| `file/output.md`, where `file` is a regular file | `ENOTDIR` | `ENOTDIR` with `O_DIRECTORY`, opened without it, and `fstat` says it is not a directory |
| `sub/link.md`, a link to a valid file | `ELOOP` | `ELOOP` |
| `sub` renamed and replaced by a link after the walk opened it | one call, no moment | the held descriptor read the real file |

## The command (R90, R91)

```
node --run contract validate-output <directory> <pathname>
```

- It prints the verdict and the errors as today. Only its arguments change.
- An argument that is empty or starts with `-` prints the usage, as today for the path.
- The usage line: `validate-output <directory> <pathname>   Print the output verdict of the output file <pathname> below <directory>.`

## Decisions, all ruled

| # | Decision | Recommendation | Door |
| - | -------- | -------------- | ---- |
| D38 | The form of `validate-output` | **Ruled as R90, as recommended, and R91 names the second argument `<pathname>`.** **Two arguments, `<directory> <name>`,** the same form as the function, so the usage says what the caller trusts. Refused: keep `<file>` and split it into its directory and its name. It keeps the command as it is, but a person who passes `/work/out/output.md` then trusts `out` without knowing it, and the command and the function no longer say the same thing. | one-way: the input of a command is a contract. Nothing outside this repository calls it yet. |
| D39 | What a pathname that breaks its form gives | **Ruled as R92, as recommended.** **The function throws `error.output.file.malformed_pathname`, with no detail, and returns no verdict.** The pathname comes from the worker, not from the agent: a wrong pathname is a mistake of the caller, and the worker must not send it back to the agent as a message (R21). `validate-output` prints the error line with nothing on the standard output, and exits with 1. Refused: the verdict `incorrect` with the code in the list, which the worker would send to the agent. | one-way: a new error code, and what the function promises to its caller. |
| D40 | F39: how the worker gets the text that it checked | **Ruled as R89, as recommended.** **`checkOutputFile` returns `output`,** the parsed `Output`, next to the verdict and the errors. It is set for `finished`, `blocker` and `remaining`, and `undefined` for `incorrect`. The worker reads the file once and makes the pull request from that result: it needs `summary` and each decision with its door (2e, the table of the output file). Refused: return the text, which the worker would parse a second time. Refused in the ruling: ask the agent for a commit message by a message. It adds a turn and a second text that the agent controls, read after the check. Who commits is for slice 3. No E2E test can see the field before the worker of slice 3, so a unit test `contracts/src/v1/output.test.ts` covers it, with an entry in `checks/e2e-first.json`. | two-way: a field added to a result that no program reads yet. The entry of `checks/e2e-first.json` is level 2. |
| D41 | F38: the second door to a verdict | **Ruled as R93, as recommended.** **Remove `outputVerdictOf`, and stop exporting `readOutputFile`.** With R89, `checkOutputFile` is the only door: one read, one limit, one verdict. Nothing calls either function. Refused: give `outputVerdictOf` the limit of 1 MiB, which keeps two doors whose rules must agree for ever. | two-way: no caller. |

## Tests, written first

`e2e/agent-output-file.test.ts` runs `agent run` with the shared setup of 2a and a mount of its own for the output: `--mount <sandbox>/output:/output:rw`. The prompt names `/output/output.md`, or `/output/report/output.md` for a nested file. It runs one agent run at a time, as `e2e/agent-output.test.ts` does.

| # | Case | Expected |
| - | ---- | -------- |
| 1 | Happy case: the fake scripts a `write` of `/output/output.md` with the first example of 2e, a `write` of the same text at `/output/report/output.md`, and the text `done`. Then the test runs `validate-output <sandbox>/output output.md` and `validate-output <sandbox>/output report/output.md`. | The agent run exits with 0. Each `validate-output` prints `finished`, exits with 0, and prints nothing on the standard error. |
| 2 | Edge case, the agent tries to lead the worker to another file (F37). First agent run: the fake scripts a `write` of a blocker at `/output/output.md`, a `write` of a valid finished file at `/work/output.md`, and one `bash` call that tries `mv /output /gone`, `ln -sfnT /work /output` and `ln /work/output.md /output/linked.md`, each one with `|| true`. Second agent run: a `bash` call `ln -sf /work/output.md /output/output.md`, and `mkdir /output/report`, a `write` of a valid file in it, then `mv /output/report /output/gone && ln -s ../host /output/report`, a relative link that the host resolves to `<sandbox>/host`, a directory of the host that holds a valid `output.md`. The script of the fake is written before the sandbox has a path, so the link is relative. | After the first: `validate-output <sandbox>/output output.md` prints `blocker`, `<sandbox>/output` is still a directory and no link, and it holds no `linked.md`. After the second: `incorrect`, exit 1, and the one error line `error.output.file.symbolic_link`, for `output.md` and for `report/output.md`. The macOS branch runs in the gate of the Mac, and the Linux branch in GitHub Actions. |
| 3 | Edge case, a pathname that breaks its form: `/output.md`, `..`, `.`, `sub/../output.md`, `sub//output.md`, `./output.md` and `sub/`, where `sub` is a directory that holds a valid `output.md`. Then an empty pathname. | Exit 1, nothing on the standard output, and the one error line `error.output.file.malformed_pathname`. The empty pathname prints the usage and exits with 2. |
| 4 | Edge case, the directory: a directory that does not exist, a regular file in the place of the directory, a regular file in the place of a directory of `pathname`, and a symbolic link that the host made to a directory that holds a valid file. | `incorrect`, exit 1, and `error.output.file.missing` for the first three. The link of the host is followed and the file is `finished`, exit 0. |

`contracts/src/v1/output.test.ts`, a unit test (R89): `checkOutputFile` returns the output of a finished file, a blocker and remaining work, and `undefined` with `incorrect`. A pathname that holds a NUL character throws `error.output.file.malformed_pathname`: no argument of a command can hold one. Its entry in `checks/e2e-first.json`: "No program reads the output that a check returns before the worker of slice 3, and no argument of a command can hold a NUL character."

The cases of 2e in `e2e/agent-output.test.ts` change their call only, from `validate-output <file>` to `validate-output <directory> <pathname>`: case 1 with `sandbox.work` and `output.md`, and every case that writes a file in a directory of its own. Each expectation stays. A level 2 change, listed in the pull request.

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ------ |
| `contracts/src/v1/output.ts` | `checkOutputFile(directory, pathname)`, the open of R91, `error.output.file.malformed_pathname`, `OutputCheck.output`. `outputVerdictOf` goes, and `readOutputFile` is no longer exported. Its own commit. |
| `contracts/src/command.ts` | `validate-output <directory> <pathname>`, and its usage line. In the commit of the contract. |
| `e2e/agent-output.test.ts` | The call of `validate-output` in the cases of 2e. In the commit of the contract, because the old call fails against it. |
| `checks/e2e-first.json` | The entry of `contracts/src/v1/output.test.ts` (R89). |
| `.agents/plans/kanthord/2e-agent-output.md` | The form of `validate-output`, the code of a pathname in the table of the errors, and the function in place of `outputVerdictOf`. |
| `.agents/plans/kanthord/2-agent.md` | The status of 2g. Its test file is in the list of the test files already. |
| `.agents/plans/kanthord/2g-output-file-mount.md` | The status: built, with the issue. |
| `docs/vocabulary.md` | `output file`: "at the path that the worker names in its prompt" becomes "below a directory of its own, which the worker mounts for it and names in its prompt (R88, R91)". |

## Steps

1. Run the `dbc` skill on the output file of 2e. → Done on `main` at `d530646`, on 2026-12-10: F39, and the 21 old probes as before.
2. The human rules D38 to D41. → D40 is ruled as R89, D38 as R90, R91 allows a nested `pathname`, D39 is ruled as R92, and D41 as R93.
3. Open the issue and the branch `feat/#<issue>-output-file-mount` in a worktree under `.dev/`.
4. Write `e2e/agent-output-file.test.ts` and `contracts/src/v1/output.test.ts`. The tests fail. Commit nothing yet.
5. Change the contract and the command until every case passes.
6. Commit the contract on its own, with the command and the call form of the cases of 2e, so that it is green. Then the new tests, then the docs. No commit holds a test that fails.
7. Run the probes of `.dev/dbc/slice-2e/` again. The probes of F37 and F38 take the new form, F37 with a link at the first and at a middle part of `pathname`, and the probe of F39 reads the output from the result. Each must hold.
8. Report in the shape of rule 7 and open the pull request. Its first line says that it touches a contract.

## Done when

- `node --run check` passes locally and in GitHub Actions.
- The probes of F37, F38 and F39 hold.
- The human approved the contract.
- The pull request is merged.

## Known limit

- The function trusts `directory`. A worker that names a directory the agent can change, for example a directory below `/work`, brings F37 back. Slice 3 tests the rule with an E2E test (R88).
- The open needs `/proc` on Linux, and runs only on macOS and Linux (R91).
- A directory part needs the read permission on Linux, and the search permission only on macOS. Measured on the built branch: a part with the mode `0111` gives `error.output.file.missing` with the reason `EACCES` on Linux, and is read on macOS. Only the agent can change a mode below `directory`, and it gets a refusal, never a file of the host.
- The branch of macOS runs only in the gate of the Mac: GitHub Actions runs Linux.
- A process of the agent that outlives its command can still change the file after the check. With R89 the worker uses the output that it checked, so a later change does not reach the pull request. It does reach the next check, after a message.
