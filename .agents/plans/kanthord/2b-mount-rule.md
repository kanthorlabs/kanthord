# Slice 2b: mount rules and explicit variables

Status: built, in issue #46. R20 rules D16, R23 rules D15, R31 rules D17 and R32 rules D29. The review of this plan added R48 and R49. The session of 2b added R62 to R69, after 2a and after the DbC check of 2a. It needs 2a, and it runs in wave 2 next to 2c (R19).

`2-agent.md` holds the trials and the rulings of slice 2.

## Result

The run command refuses a mount that would show the container the home directory, the root directory or a directory that contains them. Code enforces plan ruling 22. It also refuses a credential directory of the host (R23), a target that would replace a system directory of the agent or one of the three targets of `agent run` (R31, R62 to R65), and a read-only source that a read-write mount reaches (R67).

A credential reaches the container only when the caller names it (R20): a file by its exact path, as a mount of that one file, or an environment variable by its name. 2a passes no variable of the host, so this layer adds the option of R32. The option refuses a name that would change how the agent itself runs (R49). On the machine of a developer the credential is the `auth.json` of pi. In CI it is a variable that pi reads already, for example `ANTHROPIC_API_KEY` (T17).

## Scope

In scope:

- The checks of `--mount` in `agent run`, before any container starts.
- The option `--env <name>` of `agent run` (R32).
- New error codes under `error.container.mount` and `error.container.env` in `contracts/src/v1/agent.ts`. This layer changes a contract.
- `e2e/agent-mount.test.ts`, a test file of its own.

Out of scope:

- Any other command, option or check of 2a. Layer 2c runs at the same time and owns the extension and the loading of it in `agent prompt`.
- The option `--credential` of `agent prompt` (plan ruling 56). Layer 4a adds it, to `agent run`, and it mounts the directory of the file at `/credential` (R33 of slice 4). This layer only makes sure that the mount of the exact file is accepted (R20).
- A list of the variables of each model provider. The caller names the variable, and pi reads it (T17). KanthorD adds no credential format of its own (R20).
- The mounts that a worker gives. That is slice 3.

## Rules of `--mount`, after this layer

The rules of 2a still hold: nothing is mounted by default, a mount is read-only unless it ends with `:rw`, the source exists, the target is absolute. The rules of a source hold for the three mounts of R60 too: `--models`, `--directory` and `--session` are sources. This layer adds:

1. **The real path first.** `run` resolves the source of every mount to its real path before any other check: every symbolic link, `.`, `..`, a repeated `/` and a `/` at the end. A check never looks at the text that the caller gave. Plan ruling 48 still applies first: whitespace at both ends is removed. A source with no real path is `source_missing`, and a models file with none stays `error.agent.model.unknown`.
2. **A directory for `--directory` and `--session`** (R68). Their real path is a directory, or the source is refused.
3. **The root directory.** A source whose real path is `/` is refused.
4. **The home directory.** A source whose real path is the home directory, or a directory that contains it, is refused. A directory or a file inside the home directory is accepted.
5. **A credential directory of the host** (R23). A directory source that is one of the listed directories, is inside one, or contains one, is refused. The list starts from both home directories, as rule 4 does (R48). A file source named by its exact path is accepted wherever it is, read-only or read-write, `~/.pi/agent/auth.json` included: to name one file is the explicit act of R20. A login that pi renews (R5 of slice 4) comes in as a directory of its own outside the listed ones, mounted read-write (E7 of slice 4). So `~/.pi` and what is inside it are refused as a directory, and that login directory is accepted. Rule 4 still refuses the home directory and what contains it.
6. **A read-only source that a read-write mount reaches** (R67). A read-only source, `--models` or a `--mount` with no mode or `:ro`, is refused when it is, or is inside, a read-write source: `--directory`, `--session` or a `--mount` with `:rw`. A read-write source inside a read-only one is accepted.
7. **The target `/`** is refused.
8. **Overlapping targets** (R65). A `--mount` target that is, is inside, or contains the target of another `--mount` is refused. The targets are compared after `posix.normalize` and with no `/` at the end: `/work` and `/work/` are the same target. So no target passes through another mount, and the text of a target is the path that Podman mounts.
9. **A system directory of the agent** (R31, R62 to R64, R73). A `--mount` target that is, is inside, or contains one of these is refused:
   - the code of the agent, `/kanthord`;
   - the state directory of pi, `/tmp/kanthord-agent-state-<random>`, new for each session: a target `/tmp` contains it, and a target whose first part under `/tmp` starts with `kanthord-agent-state-` is it;
   - the three targets of R60: `/config/models.json`, `/work` and `/session`;
   - the directories of Node, the loader, the shell, `git`, the certificates and `/run/.containerenv`: `/usr`, `/bin`, `/sbin`, `/lib`, `/etc` and `/run`, and the names of the image that lead into them, `/lib64`, `/lib32`, `/libx32`, `/var/run` and `/var/lock`.
   - the directories that the kernel and Podman give the container: `/proc`, `/dev` and `/sys` (R73).

   A target is read through the links of the image before the compare, one part at a time, so that `..` after a link goes where the container goes: `/bin`, `/sbin`, `/lib`, `/lib64`, `/lib32` and `/libx32` lead into `/usr`, and `/var/run` and `/var/lock` lead into `/run`. So `/var/run/../kanthord` is `/kanthord`, and `/var` is accepted: it holds the link `/var/run`, not `/run`.

`agent run` gives each mount to Podman as `--mount type=bind` with quoted fields (R69), so a source with `:`, `,` or `"` is mounted as it is.

The home directory is both the value of `HOME` and the home directory of the user in the user database (`os.userInfo().homedir`), when they differ. Both are refused. A caller cannot widen the rule by a change of `HOME`, and a test can still give `run` a home directory of its own. Level 3.

**The same directory, not the same text** (R48). Rules 3 to 6 decide "is", "is inside" and "contains" by the device and the inode number of each directory on the real path, never by a compare of two texts. A text does not say whether two paths are one directory. In T28 the text of `fs.realpathSync` accepted the home directory under a name in other capitals on macOS, `.SSH`, and a name with a letter in two code points. The text of `fs.realpathSync.native` still accepted a second path to the same directory: `/System/Volumes/Data/Users/<user>` on macOS, and a bind mount on Linux. Rule 1 stays: the real path is what the detail of an error names, and its parents are the directories that the rules walk. "Contains" asks whether the protected directory is found under the source by the last parts of its own path, and compares the device and the inode number of what it finds.

The order of the checks decides which code a call gets when it breaks two rules. The mounts are checked in the order `--mount` as given, then `--models`, `--directory` and `--session`. The first mount that breaks a rule gets the code of the first rule that it breaks, in the order of the list above. `/` contains the home directory, and it gets the code of the root directory.

## Rules of `--env`, new in this layer (R32)

- `agent run --env <name>` passes one variable of the environment of `agent run` into the container, under the same name. It can repeat. Nothing is passed without it, as in 2a.
- The usage is `agent run [--name <name>] [--mount <source>:<target>[:ro|:rw]]... [--env <name>]... [--network <name>] --model <provider>/<model> --models <file> --directory <directory> --session <directory> [--] <prompt>`. This is the form of 2b, before 2f added `--message` and 3a replaced `--models` with `--base-url` (F42 of slice 3). The form of today is in `2a-agent-in-container.md`.
- The option takes the name only. `agent run` gives Podman `--env <name>`, which reads the value from its own environment, so the value is in no command line and in no output.
- A name has the form of a variable of the shell: a letter or `_` first, then letters, digits and `_`. Plan ruling 48 applies first.
- A name that is not set in the environment of `agent run` is refused. An empty value is accepted.
- The same name twice is refused.
- **A reserved name is refused** (R49). `--env` passes a credential or a setting for the commands of the agent and for the model provider. It does not pass a switch of Node, of pi, of the loader or of the shell. A name is reserved when one of these holds:
  1. The image sets it. `agent run` reads these names from the image, so no list is kept. The image of 2a sets `PATH`, `NODE_VERSION`, `YARN_VERSION`, `PI_OFFLINE` and `COREPACK_ENABLE_DOWNLOAD_PROMPT`.
  2. It is `HOME` or `TMPDIR` (R66).
  3. It starts with `NODE_`, `PI_`, `LD_` or `BASH_`.
- In T29, 9 of 26 variables changed the agent or its commands while the run ended with 0. `NODE_OPTIONS` ran a file of the working directory inside the agent process, where the secret guard runs. `HOME` and `PI_CODING_AGENT_DIR` moved the state directory of pi, which goes around R31. The rule refuses the 9, and no name of a credential that pi reads.
- The mounts are checked before the variables. A call that breaks a rule of each gets the code of the mount. The names are checked in the order given, each by the order of the rules above: the form, the environment, a repeat, a reserved name. A name that the image sets is read from the image, so the variables are checked after the image is found.
- A variable in the container is readable by every command of the agent, as a mounted file is (T5, T17). The guard of 2d takes out a key whose form it knows. It is not a boundary: the agent can read what it can use (plan ruling 56).

## Error codes

The names are part of the contract, so the human approves them with the pull request (rule 4). Each code has three parts after `error` (R45 of slice 1).

| Error code | When |
| ---------- | ---- |
| `error.container.mount.source_not_directory` | The real path of `--directory` or `--session` is not a directory (R68) |
| `error.container.mount.root_source` | The real path of the source is `/` |
| `error.container.mount.home_source` | The real path of the source is the home directory, or a directory that contains it |
| `error.container.mount.credential_source` | The real path of the source is a credential directory of R23, is inside one, or contains one |
| `error.container.mount.writable_source` | A read-only source is, or is inside, a read-write source (R67) |
| `error.container.mount.root_target` | The target is `/` |
| `error.container.mount.overlapping_target` | A target is, is inside, or contains the target of another `--mount` (R65) |
| `error.container.mount.system_agent_target` | The target is, is inside, or contains a system directory of the agent (R31, R62 to R64, R73) |
| `error.container.env.malformed` | A name of `--env` breaks the form of a name |
| `error.container.env.missing` | A name of `--env` is not set in the environment of `agent run` |
| `error.container.env.duplicate` | A name of `--env` repeats |
| `error.container.env.reserved` | A name of `--env` is reserved (R49, R66) |

The detail of the error names the source or the target as the caller gave it, and the real path. Neither is a secret. The detail of a variable never holds a value (R70). For `env.malformed` and `env.missing` it holds no text of the option, only its place: `{"option":"env","position":<n>}`, where `<n>` counts the options `--env` from 1. A value given in the place of a name reaches one of these two codes: a key with `-` is malformed, and a token such as `ghp_…` has the form of a name and is not set. For `env.duplicate` and `env.reserved` it holds the name, which is set in the environment of `agent run` or is a reserved word. Exit code 1, and no container starts, as for the mount errors of 2a. Since 3a, `env.missing` and a name that the image sets are checked by `ContainerAgent.run()`, which reads the environment and the image after the platform created the container: the container is removed before `agent run` ends, and the session entry never starts.

## Tests, written first

`e2e/agent-mount.test.ts` runs the real `agent run`. It uses the shared setup that 2a leaves for later test files (after 2a). Every refused case asserts the exit code 1, the error code, and that no container started, by the same method as case 6 of 2a.

A refused source never reaches Podman, so most cases need no image and no fake. A refused case points the source at the real home directory of the machine and at `/`, and nothing is read or written there. The accepted cases use a home directory of the test: `HOME` points at a temporary directory.

| # | Case | Expected |
| - | ---- | -------- |
| 1 | Happy case: the source is a directory inside the home directory, mounted `:rw` as the working directory. The fake scripts a `write` of `hello.txt` and a final text. | Exit 0. `hello.txt` is in that directory. |
| 2 | Edge case, a refused source: `/`, the home directory of `HOME`, the home directory of the user database, the parent of the home directory, each one with and without `:rw` | Exit 1 with `root_source` for `/`, and `home_source` for each other one. |
| 3 | Edge case, a path that hides a refused source: a symbolic link to the home directory, a chain of two symbolic links to `/`, a path with `..` that reaches the home directory, a path with `/` at the end and a repeated `/`, whitespace at both ends, and the home directory and its `.ssh` under a name in other capitals (R48) | Exit 1 with the code of the real path. For a name in other capitals: `home_source` and `credential_source` where the file system finds that name, and the code of a missing source where it does not. The test asks the file system which one holds. |
| 4 | Edge case, a credential directory (R23): each listed directory, a directory inside one, a directory that contains one inside the home directory, a symbolic link to one, and the `.ssh` of the home directory of the user database while `HOME` points at the directory of the test (R48). The last one is tried only when that directory is there, and nothing in it is read. | Exit 1 with `credential_source`. |
| 5 | Edge case, an accepted path near a refused one: a file inside the home directory, a directory whose name starts with the name of a listed directory (`.sshx`), a directory next to the home directory with a name that starts the same (`/home/runner2` next to `/home/runner`), an `auth.json` named by its exact path inside a `.pi/agent` directory of the home directory of the test, read-only and with `:rw` (R20), and a login directory of its own in that home directory with `:rw` (E7 of slice 4) | Exit 0 for each. |
| 6 | Edge case, a refused target: `/`, two mounts with the same target, two targets that are the same after normalization, a target inside another one through a link (R65), each system directory of the agent and a path inside it (R31, R63, R64, R73), and each target of R60, a path inside it and a directory that contains it (R62) | Exit 1 with `root_target`, `overlapping_target` and `system_agent_target`. |
| 7 | Edge case, two broken rules in one call: the source `/` with the target `/`, a mount list where the second mount breaks a rule, and a refused mount with a reserved variable (R49) | Exit 1 with the code of the first rule in the order of the list above, for the first broken mount. The mount is checked before the variable. |
| 8 | Edge case, a credential from a variable (R20, R32): `ANTHROPIC_API_KEY` set to a made-up key for `agent run`, passed by `--env`, with a models file that points the provider `anthropic` at the fake and holds no key | Exit 0. The fake received the key. No line of the output of `agent run` holds it. |
| 9 | Edge case, a refused variable, and a value given in the place of a name, whose text is in no error line (R70): a name that is not set, a name that starts with a digit, a name with `=`, the same name twice, a variable of the host that `--env` does not name, and the reserved names `PATH`, `HOME`, `TMPDIR`, `NODE_OPTIONS`, `PI_CODING_AGENT_DIR`, `LD_PRELOAD`, `BASH_ENV` and `YARN_VERSION`, each set for `agent run` (R49, R66) | Exit 1 with `env.missing`, `env.malformed`, `env.duplicate` and `env.reserved`. The variable that was not named is not in the container: a scripted `bash` call prints the environment, and the fake receives no such name. |
| 10 | Edge case, a read-only source that a read-write mount reaches (R67): a read-only `--mount` source inside the working directory, the same directory read-only and with `:rw`, and a models file inside the session directory. Then a read-write source inside a read-only one, which is accepted. | Exit 1 with `writable_source`. The last one exits 0. |
| 11 | Edge case, a file as the working directory or the session directory, and a symbolic link to a directory as each, which is accepted (R68) | Exit 1 with `source_not_directory`. The links exit 0. |
| 12 | Edge case, a path that `podman --volume` cannot hold (R69): a working directory named `a:b`, and a read-only `--mount` source named `c,d"e` | Exit 0. The agent wrote its file into the working directory, and read the file of the source. |

Case 5 is there because a check of a prefix of a text would refuse it. Cases 10 to 12 and the additions to case 6 come from the DbC check of 2a (F28 to F31) and from R62 to R69. Case 7 fixes the order, so that the error code of a call does not change between two releases. The rows of R48 in cases 3 and 4 test the compare by inode number on macOS only: on Linux a name in other capitals does not exist, and a bind mount needs root. So CI does not test it, and the human accepted that.

No unit test and no integration test is planned, so `checks/e2e-first.json` gains no entry.

## Changes to level 1 and level 2 files

| File | Change |
| ---- | ------ |
| `contracts/src/v1/agent.ts` | The option `--env` and the twelve error codes. The reserved names of R49. The list of credential directories of R23. The system directories of the agent (R31). Its own commit. |
| `.agents/plans/kanthord.md` | Plan ruling 22 grows by R20, R23, R31 and R48. Plan ruling 56 grows by the variable of R20 and R32, and by R49. |
| `docs/vocabulary.md` | `real path`: the path of a file after every symbolic link, `.` and `..` are resolved. `credential directory`: a directory of the list of R23. |
| `.agents/plans/kanthord/2-agent.md` | The findings of the DbC run, and R62 to R69. |
| `e2e/agent.test.ts` | Case 6 mounts its directory on `/root/.profile`, because `/etc` is a system directory now (R64). |

`AGENTS.md`, `checks/`, `package.json` and the workflows do not change.

## Steps

1. **After 2a.** Run the `dbc` skill on the contract of 2a (`contracts/src/v1/agent.ts`), because this layer changes it. Write each finding into this plan. Raise a clause that is broken (rule 2).
2. **After 2a.** Read the paths of the agent in the image of 2a, and write them into rule 7 and into R31. Read the names that the image sets, and check that the rule of R49 reads the same ones.
3. Open the issue and the branch `feat/#<issue>-mount-rule` in a worktree under `.dev/`.
4. Write `e2e/agent-mount.test.ts`. The tests fail. Commit nothing yet.
5. Change the checks of `--mount` and add `--env` in `agent run` until every case passes. Touch nothing else of `agent/`.
6. Commit the error codes in `contracts/src/v1/agent.ts` on their own, then the tests with the code that makes them pass. No commit holds a test that fails.
7. Report in the shape of rule 7 and open the pull request. Its first line says that it touches a contract.

## Done when

- `node --run check` passes locally and in GitHub Actions.
- The human approved the error codes.
- The pull request is merged.
