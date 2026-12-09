# Slice 2b: mount rules and explicit variables

Status: planned, detailed on 2026-12-09. R20 rules D16, R23 rules D15, and R31 rules D17. Not ruled: D29 of `2-agent.md` is open. Not started. It needs 2a, and it runs in wave 2 next to 2c (R19).

`2-agent.md` holds the trials and the rulings of slice 2.

## Result

The run command refuses a mount that would show the container the home directory, the root directory or a directory that contains them. Code enforces plan ruling 22. It also refuses a credential directory of the host (R23), and a target that would replace a system directory of the agent (R31).

A credential reaches the container only when the caller names it (R20): a file by its exact path, as a mount of that one file, or an environment variable by its name. 2a passes no variable of the host, so this layer adds the option of D29. On the machine of a developer the credential is the `auth.json` of pi. In CI it is a variable that pi reads already, for example `ANTHROPIC_API_KEY` (T17).

## Scope

In scope:

- The checks of `--mount` in `agent run`, before any container starts.
- The option `--env <name>` of `agent run` (D29).
- New error codes under `error.container.mount` and `error.container.env` in `contracts/src/v1/agent.ts`. This layer changes a contract.
- `e2e/agent-mount.test.ts`, a test file of its own.

Out of scope:

- Any other command, option or check of 2a. Layer 2c runs at the same time and owns the extension and the loading of it in `agent prompt`.
- The option `--credential` of `agent prompt` (plan ruling 56). Layer 4a adds it. This layer only makes sure that the mount of the exact file is accepted (R20).
- A list of the variables of each model provider. The caller names the variable, and pi reads it (T17). KanthorD adds no credential format of its own (R20).
- The mounts that a worker gives. That is slice 3.

## Rules of `--mount`, after this layer

The rules of 2a still hold: nothing is mounted by default, a mount is read-only unless it ends with `:rw`, the source exists, the target is absolute. This layer adds:

1. **The real path first.** `run` resolves the source of every mount to its real path before any other check: every symbolic link, `.`, `..`, a repeated `/` and a `/` at the end. A check never looks at the text that the caller gave. Plan ruling 48 still applies first: whitespace at both ends is removed.
2. **The root directory.** A source whose real path is `/` is refused.
3. **The home directory.** A source whose real path is the home directory, or a directory that contains it, is refused. A directory or a file inside the home directory is accepted.
4. **A credential directory of the host** (R23). A directory source that is one of the listed directories, is inside one, or contains one, is refused. A file source named by its exact path is accepted wherever it is, `~/.pi/agent/auth.json` included: to name one file is the explicit act of R20. Rule 3 still refuses the home directory and what contains it.
5. **The target `/`** is refused.
6. **Two mounts with the same target** are refused. The targets are compared after the same normalization: `/work` and `/work/` are the same target.
7. **A system directory of the agent** (R31): a target that is the directory of the code of the agent in the image, the state directory of pi, or a directory that contains one of them, is refused. The paths come from the image of 2a, so the list is written after 2a. A path that the agent also needs outside these two, for example the directory of Node, is raised then (rule 2).

The home directory is both the value of `HOME` and the home directory of the user in the user database (`os.userInfo().homedir`), when they differ. Both are refused. A caller cannot widen the rule by a change of `HOME`, and a test can still give `run` a home directory of its own. Level 3.

The order of the checks decides which code a source gets when it breaks two rules. `/` contains the home directory, and it gets the code of the root directory. The order is the order of the list above.

## Rules of `--env`, new in this layer (D29, as recommended)

- `agent run --env <name>` passes one variable of the environment of `agent run` into the container, under the same name. It can repeat. Nothing is passed without it, as in 2a.
- The option takes the name only. `agent run` gives Podman `--env <name>`, which reads the value from its own environment, so the value is in no command line and in no output.
- A name has the form of a variable of the shell: a letter or `_` first, then letters, digits and `_`. Plan ruling 48 applies first.
- A name that is not set in the environment of `agent run` is refused. An empty value is accepted.
- The same name twice is refused.
- A variable in the container is readable by every command of the agent, as a mounted file is (T5, T17). The guard of 2d takes out a key whose form it knows. It is not a boundary: the agent can read what it can use (plan ruling 56).

## Error codes

Proposed. The names are part of the contract, so the human approves them with the pull request (rule 4). Each code has three parts after `error` (R45 of slice 1).

| Error code | When |
| ---------- | ---- |
| `error.container.mount.root_source` | The real path of the source is `/` |
| `error.container.mount.home_source` | The real path of the source is the home directory, or a directory that contains it |
| `error.container.mount.credential_source` | The real path of the source is a credential directory of R23, is inside one, or contains one |
| `error.container.mount.root_target` | The target is `/` |
| `error.container.mount.duplicate_target` | Two mounts have the same target |
| `error.container.mount.system_agent_target` | The target is or contains a system directory of the agent (R31) |
| `error.container.env.malformed` | A name of `--env` breaks the form of a name |
| `error.container.env.missing` | A name of `--env` is not set in the environment of `agent run` |
| `error.container.env.duplicate` | A name of `--env` repeats |

The detail of the error names the source or the target as the caller gave it, and the real path. Neither is a secret. Exit code 1, and no container starts, as for the mount errors of 2a.

## Tests, written first

`e2e/agent-mount.test.ts` runs the real `agent run`. It uses the shared setup that 2a leaves for later test files (after 2a). Every refused case asserts the exit code 1, the error code, and that no container started, by the same method as case 6 of 2a.

A refused source never reaches Podman, so most cases need no image and no fake. A refused case points the source at the real home directory of the machine and at `/`, and nothing is read or written there. The accepted cases use a home directory of the test: `HOME` points at a temporary directory.

| # | Case | Expected |
| - | ---- | -------- |
| 1 | Happy case: the source is a directory inside the home directory, mounted `:rw` as the working directory. The fake scripts a `write` of `hello.txt` and a final text. | Exit 0. `hello.txt` is in that directory. |
| 2 | Edge case, a refused source: `/`, the home directory of `HOME`, the home directory of the user database, the parent of the home directory, each one with and without `:rw` | Exit 1 with `root_source` for `/`, and `home_source` for each other one. |
| 3 | Edge case, a path that hides a refused source: a symbolic link to the home directory, a chain of two symbolic links to `/`, a path with `..` that reaches the home directory, a path with `/` at the end and a repeated `/`, whitespace at both ends | Exit 1 with the code of the real path. |
| 4 | Edge case, a credential directory (R23): each listed directory, a directory inside one, a directory that contains one inside the home directory, and a symbolic link to one | Exit 1 with `credential_source`. |
| 5 | Edge case, an accepted path near a refused one: a file inside the home directory, a directory whose name starts with the name of a listed directory (`.sshx`), a directory next to the home directory with a name that starts the same (`/home/runner2` next to `/home/runner`), and an `auth.json` named by its exact path inside a `.pi/agent` directory of the home directory of the test (R20) | Exit 0 for each. |
| 8 | Edge case, a credential from a variable (R20, D29): `ANTHROPIC_API_KEY` set to a made-up key for `agent run`, passed by `--env`, with a models file that points the provider `anthropic` at the fake and holds no key | Exit 0. The fake received the key. No line of the output of `agent run` holds it. |
| 9 | Edge case, a refused variable: a name that is not set, a name that starts with a digit, a name with `=`, the same name twice, and a variable of the host that `--env` does not name | Exit 1 with `env.missing`, `env.malformed` and `env.duplicate`. The variable that was not named is not in the container: a scripted `bash` call prints the environment, and the fake receives no such name. |
| 6 | Edge case, a refused target: `/`, two mounts with the same target, two targets that are the same after normalization, and each system directory of the agent (R31) | Exit 1 with `root_target`, `duplicate_target` and `system_agent_target`. |
| 7 | Edge case, two broken rules in one call: the source `/` with the target `/`, and a mount list where the second mount breaks a rule | Exit 1 with the code of the first rule in the order of the list above, for the first broken mount. |

Case 5 is there because a check of a prefix of a text would refuse it. Case 7 fixes the order, so that the error code of a call does not change between two releases.

No unit test and no integration test is planned, so `checks/e2e-first.json` gains no entry.

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ------ |
| `contracts/src/v1/agent.ts` | The option `--env` and the nine error codes. The list of credential directories of R23. The system directories of the agent (R31). Its own commit. |
| `docs/plan.md` | Plan ruling 22 grows by R20, R23 and R31. |
| `docs/vocabulary.md` | `real path`: the path of a file after every symbolic link, `.` and `..` are resolved. `credential directory`: a directory of the list of R23. |
| `docs/slices/2-agent.md` | The ruling of D29, and the findings of the DbC run. |

`AGENTS.md`, `checks/`, `package.json` and the workflows do not change.

## Steps

1. **After 2a.** Run the `dbc` skill on the contract of 2a (`contracts/src/v1/agent.ts`), because this layer changes it. Write each finding into this plan. Raise a clause that is broken (rule 2).
2. **After 2a.** Read the paths of the agent in the image of 2a, and write them into rule 7 and into R31.
3. Open the issue and the branch `feat/#<issue>-mount-rule` in a worktree under `.dev/`.
4. Write `e2e/agent-mount.test.ts`. The tests fail.
5. Commit the error codes in `contracts/src/v1/agent.ts` on their own.
6. Change the checks of `--mount` and add `--env` in `agent run` until every case passes. Touch nothing else of `agent/`.
7. Report in the shape of rule 8 and open the pull request. Its first line says that it touches a contract.

## Done when

- `node --run check` passes locally and in GitHub Actions.
- The human ruled D29, and approved the error codes.
- The pull request is merged.
