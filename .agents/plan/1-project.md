# Project

## Objective

KanthorD knows what it works on without a record written by hand.

## Key Results

- The commands read the repository and project records that were written by hand for the epics before this one.
- A project and its bindings are created from a plan file with commands only.
- Two processes that write the same record at the same time never lose a change.

## Supportive goals

| Key | Goal | Without it |
|---|---|---|
| `command` | The command line takes a command with arguments and options with values, and prints its result | No command of this epic can be called |
| `config` | The config decides the store and the worker | Commands don't know where to read or write |
| `store` | The file store is safe when two processes write | Records get lost or overwritten |
| `repository` | Manage repositories | A project has nothing to bind |
| `project` | Manage projects | A task has nowhere to belong |
| `binding` | Manage repository and LLM bindings | A task doesn't know its code, checks or model |

## Skill changes

The repository and project parts of `task create` become commands.

## Not in this epic

- `project start` and `project stop`, which do nothing without tasks: epic 2
- `project unbind`, which must refuse while a task uses the binding: epic 2
- `project update`, which no Key Result needs: epic 2, with `task update`
- `project delete`, `repository delete` and `repository update`, which no Key Result needs: when someone needs one
- Tasks in the output of `project list` and `project get`: epic 2
- The check of a model and its login when a worker claims a task: epic 3. `project bind` does the same check when the binding is made.
- A project name that stays unique when two processes create it in the same instant: epic 8, with the store that machines share. `project create` refuses a name that a record has.
- The S3 store: epic 8

## One-way decisions

| Decision | Reason | Held by |
|---|---|---|
| An option without its value ends with `error.cli.option.value_missing`, with `option` in its detail and the exit code 2. That is an option that nothing follows, and one with an empty value such as `--config=`. A next word that starts with `-` is the value. This error comes before the other errors of the command line. | `commander` 15.1.0 throws when nothing follows the option, and the program would report `error.cli.internal.unexpected`. It stops there, so no other error is known. `--retry -1` must work in epic 2. | The Requirement of `config-file` |
| The repository of a binding never changes. `project bind` can change every other property of a binding at any time. | `project unbind` refuses while an unfinished task uses the binding, so unbind and bind give what the old rule gave. A second check of the tasks adds nothing. | `docs/reference/entities/project.md` |
| `project bind` checks the form of a model, `<provider>/<model>:<thinking>`, and then asks pi whether the model is known and whether its provider has a login on this machine. It refuses when one of them is missing. The worker checks both again when it claims a task in epic 3. | An external resource is verified before it enters the system. The models and the logins are facts of a machine and can change after `bind`, so the claim checks again. pi 1.10.0 answers both without a call to the model, with `getModel` and `hasConfiguredAuth` of its `ModelRuntime`. It cannot tell whether a stored key is right or has credit. | `docs/reference/entities/project.md`, and "Open from earlier epics" of epic 3 |
| `project bind` does its whole work again when another process changed the project first: it reads, checks, applies and writes, up to 10 times. Only then it refuses with a conflict. | One command wins each round, so up to 10 commands at once all succeed. In a trial, 30 at once all succeeded in at most 5 rounds, and without a second try 16 to 20 of them had to be run again by hand. | `docs/reference/store.md`, "Two writers" |
| There is no `--store` option. The config file is the only place that names the store, and `store` takes only a URL. This epic accepts `file://` and refuses every other scheme. | A test names its store with its own config file, so nothing needs a second way. A plain path would be a second form of the same value. | `docs/reference/config.md` |
| A config file is always required: the default file, or the one that `--config` names. It must exist, be readable and be valid, or the command is refused. | One instance is one config file. A command that runs without one would use a store that nobody named. | `docs/reference/config.md` |
| The store is an `interface` with four methods: `list`, `get`, `upsert` and `locate`. `upsert` takes `params` with `ifVersion`, a version or `"absent"`, so nothing is written without it. The name is the one of Elasticsearch. `open` gives the store of a URL, and `load` reads a file that a person gives to a command. No command knows a path. | Every later story calls it, and the S3 store of epic 8 implements it. The owner chose the names, which are the ones of an ORM, and the `interface`. | `docs/reference/store.md`, "The interface" |
| A record has a version, as a document of Elasticsearch or a row of EF Core has: a read gives the record and its version, and a write is refused with a conflict when the version is not the one that was read. No caller takes a lock. The version is the hash of the text of the file, so no field is added, and `state.json` stays the one file that holds the state. The file store makes the check and the write one step with a lock file next to the record: it takes the lock, compares the hash, renames the new file over the old one and removes the lock. A command waits up to one second for a lock. A lock whose holder died stays: every later write of that record is refused with the name of the file, and a person deletes its lock file. | Two writers must never lose a change, and a file system has no write that depends on a version. The owner chose one `state.json` over one file for each version, which needs no lock, to keep a single source of truth. An S3 store compares the version with `If-Match` and has no lock file. Recovery from a dead holder cost `kanthord-2026-12` two late fixes of 787 lines, and `kanthord-2026` dropped its lock after eight defects, so there is none. The locked step takes about a millisecond. | `docs/reference/store.md` |
| An address is `git@github.com:<org>/<name>`, `ssh://git@github.com/<org>/<name>` or `https://github.com/<org>/<name>`, which give `github`, or `file://<path>/<name>`, which gives `local` and the name `local/<name>`. `.git` at the end is optional. A host that ends with `.github.com`, such as `kanthorlabs.github.com`, gives `github` too, and the same holds for each platform. Every other host and a plain path are refused. The refusals of `contracts/src/v1/repository.ts` of `kanthord-2026-12` apply. | The owner uses such a host as an alias of ssh for a second account. The platform comes from the text of the host alone: KanthorD does not read the ssh config, as `kanthord-2026` did until it removed that reading, 860 lines. | `docs/reference/entities/repository.md` |
| The name of a repository is in lower case, and each of its two parts has letters, digits, `-`, `_` and `.`. A part is never empty, `.` or `..`. | macOS made two names collide in `kanthord-2026-12`, and GitHub compares names without case | `docs/reference/entities/repository.md` |
| `repository create` asks git whether the address answers, before it stores the record: it runs `git ls-remote --heads <address>` once, and refuses with its own error code when git does not end with 0. No question of git or of ssh is answered, so a missing login is a refusal, at the latest after 30 seconds, when the call ends. The ssh settings of the user stay as they are. An empty repository is valid. | An external resource is verified before it enters the system, so a wrong one fails at once and not at the first clone. On the machine of the owner the call took 2.7 seconds for GitHub and 0.05 seconds for a folder. | `docs/reference/entities/repository.md` |
| `project bind` verifies in the same way that the branch of `--ref-base` exists in the repository, and refuses one that does not. | A branch is an external resource too | `docs/reference/entities/project.md` |
| `list` prints every record and ends with 0. A record that is invalid is one line of the list, on stdout: with `--json` the object `{"error": {"code", "message", "detail"}}`, whose detail has `file` and `property`. A valid line has no key `error`. `get` and `project bind` refuse a broken record with the same error and the exit code 1. A command that looks for a name skips a broken record. | One broken record must not hide the others, and a person needs the file and the property to repair it | `docs/reference/store.md`, "A broken record" |
| Only the JSON output of a command is a contract. The text for people can change. | `docs/reference/command.md` has this rule for the message of an error | Section 8 of `AGENTS.md` |
| The reference of the command line is rendered from the help text of `kanthord`, and nobody writes it by hand. A check `reference` refuses `docs/reference/command.md` when it differs from the rendering, and writes it with `--write`. This plan changes no line of that file: the story `command-reference` replaces it. | The owner decided it. A document that is written by hand repeats what each story builds, and it can differ from the program. | Section 8 of `AGENTS.md`, and the Requirement of `command-reference` |
| `repository create` refuses a `template_branch` without a character between `{project}` and `{task}` that a key cannot have, a `--name` with an upper-case letter, and an ssh address with another user than `git` or without one. With `--name`, no name is taken from the address. The frontmatter of a record is written with `yaml`, which puts a name in double quotes when YAML would not read it as text, and an item of the Key Results without text is refused. | The second review found each case open, and the owner decided it. Two tasks must never get one branch, and a name never changes. `yaml` 2.9.0 reads `2026`, `007`, `1e5`, `0x1f`, `true` and `null` as no text, and each is a valid key. | `entities/repository.md` and `entities/project.md` |
| The program depends on `yaml` 2.9.0 for the frontmatter and on `marked` 18.0.11 for the Markdown body of a record. | Node has no parser for either. Both are in the lock file through pi, and neither has a dependency of its own. They read the three kinds of record of epic 0, and `marked` did not take a heading inside a code fence for a section. | The story that reads the first record |
| The JSON output of a repository is its record. The JSON output of a project is its record with the keys `title`, `objective` and `key_results`, and its state under the key `state`. `list` prints one object on each line, and nothing for an empty list. `get` prints one object, and every command that writes prints the record as `get` does. | Scripts and the skills read it. Every key has the name that the stored file has. | "Output" in `entities/repository.md` and in `entities/project.md` |
| `project bind` is an upsert. It creates a binding that does not exist. For one that exists, an option that is given replaces its whole property, and an option that is not given keeps the stored value: `--setup` replaces the whole list, and `--regression` the whole map. `--ref-base` is required only for a new binding. The repository is always named and must be the stored one. `--regression` is `<key>=<command>`, split at the first `=`, and a command is one line that is not empty. Two bindings may name the same repository. | The owner decided it. One command can remove a setup command by naming the others. A merge of `--regression` key by key would leave no way to remove a key. A list is emptied with `project unbind` and `project bind`, in epic 2. | `docs/reference/entities/project.md` |
| The body of a project file has the title, `## Objective` and `## Key Results`, and nothing else. Another heading of level 1 or 2 and text after the list are refused, and a heading of level 3 or deeper can stand in the Objective. A Key Result is one line: an item with a second line, a list of its own or a checkbox is refused. | The review found that a Key Result with two lines became two when it was stored, and that `## Notes` had two readings | `docs/reference/entities/project.md` |
| A key has lowercase letters and digits, with single hyphens between them. | The review found three definitions: `project create` would accept `a--b`, and `create.ts` refuses it | `docs/reference/entities/task.md` |
| A `template_branch` must be a branch name when a word stands for each placeholder, and no template has a control character or a line end. | A template is stored for good, and `{project} {task}` could never give a branch | `docs/reference/entities/repository.md` |

## Two-way decisions

| Decision | Reason |
|---|---|
| Key Result 1 is proven by one E2E test that reads a copy of the records of epic 0: the repository `kanthorlabs/kanthord`, and the record and the state of the project `skeleton`. The assistant also runs the commands on the store of the owner when the epic ends. | A test in CI cannot read the store of the owner |
| A project is written as `state.json` first and `record.md` last. A folder without `record.md` is no project. | A reader never sees half a project. Both earlier versions made a record of two files visible in one step. |
| Reading is strict: an unknown key, another `version`, an id that differs from its folder and a duplicate YAML key are refused. A command validates what it writes with the schema that reads it. | Both earlier versions did. An invalid record is never read as absent. |
| A file is synced before it becomes visible. | `kanthord-2026` did. A loss of power must not leave an empty record. |
| The helper of the tests gives each child its own `HOME`, `XDG_CONFIG_HOME` and `XDG_DATA_HOME`. | A test with a default path would write into the store of the developer |
| A test makes its own repository on the disk. For an address of GitHub, the git config of the home of the test points `git@github.com:` to a folder with `insteadOf`. | Real git runs, and no test needs a network or a login. It was tried: 0.4 seconds. |
| A test gives pi a provider of its own: a `models.json` in the agent folder of the test, which `PI_CODING_AGENT_DIR` names, with one provider that has a key and one that has none. | No test needs a network or a login of the developer. It was tried. |
| An error never repeats the text of a file, and stays one line. | `kanthord-2026-12` did |
| Not taken from the earlier versions: a BOM or CRLF that is read as valid, private file modes, a scan for secrets, a weekly probe by a model, a write that changes nothing and writes nothing, the variable `KANTHORD_CONFIG`, a path relative to the config file, and a test that calls the program without a child process. | Nobody needs the first one now. The store holds no credential. A scan is a guess, and a probe costs money every week. `bind` always writes. `--config` is the one way to name a config. `test-fake` forbids the last one. |
| `repository create` has the options `--template-branch` and `--template-title`. Without them a record gets the two defaults of `repository.md`. | `repository.md` says that they are given to `repository create`, and no other command can set them |
| `create.ts` gets a mode that prints the file of `project create` from a plan file. It no longer writes a project or a binding, and it adds tasks to a project that exists. | Nobody writes that file by hand. The steps for epic 2 are: print the file, `project create`, `project bind` twice, then add the tasks. |
| `store-files` has only unit tests, in `src/store/`. `checks/test-place.json` names them with the reason "the store operations, which no command reaches one by one". | Section 6 of `AGENTS.md` asks for these tests from the start, and no command exists before the next story. The owner accepted a story without a Criterion that a user could see. |
| The config is read only when a command needs the store. `--version`, `--help` and an error of usage need no config file. | The tests of epic 0 run without one |
| The error codes of this epic and the keys of their detail are the table below. | The owner decided that an error code and the keys of its detail are two-way |

**Error codes**

A value with a wrong form is wrong usage and ends with 2. Everything that needs the store, a file, git or pi ends with 1. A command line with several errors of usage prints one: the three codes of today in their order, with `error.cli.option.value_missing` before them, then the others in the order of this table. `--help` and `--version` come after these four and before every other error. `error.cli.command.unknown` holds both words in `command` for an unknown second word. Since the story `refused-word`, `command` and the `argument` of `error.cli.argument.unexpected` are an empty text when a word is no name, the `option` of `error.cli.option.unknown` ends before its first `=`, and a `<file>` or a `--config` with `://` is a wrong form. An error never repeats an address that has a credential.

| Code | When | `detail` | Exit code |
|---|---|---|---|
| `error.cli.option.value_missing` | An option has no value | `option` | 2 |
| `error.cli.argument.missing` | A command lacks an argument | `argument`: its name | 2 |
| `error.cli.argument.unexpected` | A command got one argument too many | `argument`: the first extra word, or an empty text when the word is no name (story `refused-word`) | 2 |
| `error.cli.argument.invalid` | An argument has a wrong form: an address, a name, a kind, a model | `argument`: its name | 2 |
| `error.cli.option.invalid` | The value of an option has a wrong form, or a `--regression` key comes twice | `option` | 2 |
| `error.cli.option.missing` | A required option is not given: `--ref-base` for a binding that is new. Only the store can tell that, so it needs a config file and comes after every other error of the command line. | `option` | 2 |
| `error.config.file.missing` | The config file does not exist | `file` | 1 |
| `error.config.file.unreadable` | The config file cannot be read, or it is not a JSON object | `file` | 1 |
| `error.config.file.invalid` | A property of the config breaks the format, also a `store` that is not a `file://` URL | `file`, `property` | 1 |
| `error.store.connection.failed` | The store cannot be read or written | `store`: its URL | 1 |
| `error.store.repository.unknown` | No repository has that name | `repository` | 1 |
| `error.store.project.unknown` | No project has that id or name | `project` | 1 |
| `error.store.project.conflict` | `project bind` lost 10 rounds | `file`: the path of `state.json` | 1 |
| `error.store.project.locked` | A lock stays longer than one second | `file`: the path of the file that is locked | 1 |
| `error.repository.record.unreadable`, `error.project.record.unreadable` | A file is not in the form of a record at all: no frontmatter, YAML that cannot be read, no JSON object, or text below the frontmatter of a repository. Also a project without its `state.json`, and the file of `project create` when it does not exist. | `file`, always an absolute path | 1 |
| `error.repository.record.invalid`, `error.project.record.invalid` | A property of a record breaks the format. Also in the file that `project create` reads. | `file`, `property` | 1 |
| `error.repository.name.taken` | A repository with that name exists | `name` | 1 |
| `error.repository.platform.unsupported` | The host of the address is not `github.com` and does not end with `.github.com` | `host` | 1 |
| `error.repository.address.unreachable` | git does not end with 0 within 30 seconds | `address` | 1 |
| `error.repository.branch.unknown` | The branch of `--ref-base` is not in the repository | `repository`, `branch` | 1 |
| `error.project.name.taken` | A project with that name exists | `name` | 1 |
| `error.project.binding.immutable` | `project bind` names another repository for a binding that exists | `binding` | 1 |
| `error.agent.model.unknown` | pi does not know the model | `model` | 1 |
| `error.agent.login.missing` | pi has no login for the provider | `provider` | 1 |

## Not verified by a task

- Whether a test proves its task. The assistant reads the tests in each pull request.
- The text that a command prints without `--json`. Only the JSON output is a contract.
- The limit of 30 seconds for git, and a question of git or of ssh that nobody answers. No test waits that long, and no test has a login.
- The sync of a file before it becomes visible. No test can cut the power.
- `error.store.project.conflict`. No test can make a command lose 10 rounds.
- A lock that a killed command left. The test makes the lock file itself.
- A model and a login of a real provider. The tests give pi a provider of their own.

## By hand

| Who | What | When |
|---|---|---|
| Owner | Merge the pull request of this plan with its contracts | Before `store-files` |
| Assistant and owner | `submit.mjs` and `complete.mjs` take the project as an argument, as `run.ts` does. Today they take the first project of the store, which is `skeleton`. | Before `store-files` |
| Assistant | The records of this project, with the scripts of today | After the approval |
| Assistant | `repository list`, `repository get`, `project list` and `project get` on the store of the owner, for Key Result 1 | After `project-read` |
| Assistant | The project of epic 2 with `project create` and `project bind`, for Key Result 2 | When epic 2 is planned |

## Contracts

- `docs/reference/config.md`: `939179d8934e72e7dd48407ca6e886df956b9826ffee3fa9a7617b7ef0ead533`
- `docs/reference/entities/project.md`: `80d0c4e033e55ff9c0604d85c6fe864738b597d4e4dde1b37b1f7e0ce7324df4`
- `docs/reference/entities/repository.md`: `2c1a158117af4209663b2a85b11264ea586a4dc7c6c0623cd52323e3ddb241c8`
- `docs/reference/entities/task.md`: `ac14999a3e2284be0ae47cd758bb4b3cfbc6e568fd35809c30dbf2dc1a34c5eb`
- `docs/reference/store.md`: `a2c23fc35fa14d820295aa36b9d5494e81edbcf23f8dcb2e58cac74a96856a18`

## Stories

They run one at a time, in this order. Every story ends with: "Follow `AGENTS.md`. Your last message lists every two-way decision that you took, also each error code and each key of a detail that this story does not name."

### store-files

- title: add the file store with a version for each file
- goal: `store`
- type: feat
- dependencies: []

#### Requirement

**Today:** `src/` has `command.ts`, `command-line.ts` and `error.ts`. No code reads or writes a record. `checks/test-place.json` is the empty list `[]`. `docs/reference/store.md` has the interface of the store, which the owner settled, and describes the file store that this story builds. The check `parameters` asks for `params` as the third parameter of a function, and `names` accepts that word.

**Build:** `src/store/`, the only folder that reads or writes a record. `docs/reference/store.md` has its interface, and this story adds no name to it and changes none.

| File | Has |
|---|---|
| `src/store/store.ts` | The code block of "The interface" in `docs/reference/store.md`, character for character, and nothing else |
| `src/store/file-store.ts` | `export class FileStore implements Store`. Its constructor takes the `file://` URL of the store. |
| `src/store/open.ts` | `export const open = (url: string): Store`, which gives a `FileStore` |
| `src/store/load.ts` | `export const load = async (path: string): Promise<string>` |

Every method that reads or writes is async, and none blocks. This is what the file store does:

| Call | Does | Result |
|---|---|---|
| `list` | Reads `repository/<org>/<name>/` for the kind `repository`, where the key is `<org>/<name>`, and `project/<id>/` for the kind `project`, where the key is `<id>`. An entry that is not a folder, such as a `.DS_Store`, is skipped at each level. | The key of each folder that has a `record.md`, sorted by code unit. An empty list when the folder of the kind does not exist. |
| `get` | Reads `record.md` for the file `record` and `state.json` for the file `state`, in the folder of the key | `{ text, version }`, or `"not_found"` when the file does not exist. The version is the SHA-256 hash of the text, in hex. |
| `upsert` with `ifVersion` `"absent"` | Makes the folders above the file. Writes the whole text to a temporary file in the same folder, syncs it, and gives it its name with `link` of `node:fs/promises`, which fails when the name exists. Removes the temporary file in every case. | `"written"`, or `"conflict"` when the file exists |
| `upsert` with a version | When the file does not exist, also when its folder does not exist, the result is `"conflict"` and nothing is created. Otherwise it writes the text to a temporary file in the same folder and syncs it. Creates `<file>.lock` with the flag `wx`. Reads the file and compares its version with `ifVersion`. When it is the same, it renames the temporary file over the file. Removes the temporary file when it did not rename it, and the lock in every case. | `"written"`. `"conflict"` when the version is another one or the file does not exist. `"locked"`. |
| `locate` | Reads nothing | The absolute path of the file, such as `/srv/kanthord/project/<id>/state.json` |
| `load` | Reads the file of a path | Its text, or `"not_found"` when the file does not exist |

- **A lock that exists:** `upsert` tries again every few milliseconds, for one second in total. Then the result is `"locked"`. It never removes or repairs a lock that it did not create, and it changes nothing.
- **A temporary file** has a name that ends with `.tmp`.
- **A method throws** only for what none of its results covers, such as a folder without permission or a path that is a file. The caller turns a result into an error code.
- **Validate** each parameter with `zod`, as the check `inputs` asks. `store.ts` has the schemas of a kind and of a record file.

**Tests:** unit tests in `src/store/`, one file for each Criterion. Add each file to `checks/test-place.json` with the reason "the store operations, which no command reaches one by one". Each test makes its store with `open` in a folder of `mkdtemp` and removes the folder. A test uses no sleep and no timer: the test of a lock makes the lock file itself and waits for the result.

**Not in this story:** the format of a record, YAML, a command, an error code, a `delete` method, and recovery from a lock that was left.

**You may decide:** the time between two tries for a lock, and every name that is not exported. List such decisions in your last message.

#### Criterion

- **contract**: The text of `src/store/store.ts` is the code block of "The interface" in `docs/reference/store.md`, character for character. `open` gives a store for a `file://` URL, and its `locate` gives the path of `record.md` and of `state.json` below the folder of that URL, for a repository and for a project. → `node --test src/store/contract.test.ts`
- **get-list**: `get` gives the text and its version. The version is another one after the text changed, and the same for the same text. A file that does not exist gives `"not_found"`, and so does `load` for a path without a file. `list` gives the sorted keys of both kinds, skips a folder without a `record.md` and a file, and gives an empty list for a store folder that does not exist. → `node --test src/store/get.test.ts`
- **absent**: `upsert` with `"absent"` writes the file and the folders above it. A second call for the same file gives `"conflict"` and leaves the first text. Of 10 calls for one file that start together, exactly one gives `"written"`. No temporary file is left. → `node --test src/store/absent.test.ts`
- **version**: `upsert` with the version that `get` gave replaces the text. With an older version, for a file that does not exist and for one whose folder does not exist, it gives `"conflict"` and changes nothing. Of 10 calls with the same version that start together, exactly one gives `"written"`. No temporary file and no lock is left. → `node --test src/store/version.test.ts`
- **lock**: While `<file>.lock` exists, `upsert` with a version gives `"locked"`, leaves the file and the lock as they are, and leaves no temporary file. → `node --test src/store/lock.test.ts`

### config-file

- title: read the config file and list the repositories
- goal: `config`
- type: feat
- dependencies: [store-files]

#### Requirement

**Today:** `kanthord` has the options `--help`, `--version` and `--json`, and no command. `src/command-line.ts` reads the options with `parseOptions` of `commander` and finds the three errors of the command line itself. `--config` is an unknown option, and `e2e/command-error.test.ts` and `e2e/command-detail.test.ts` use `--config=config.json` as their example of one. `e2e/support/command.ts` starts the command with the environment of the developer. `src/store/` has `open`, `load` and the `FileStore` of `docs/reference/store.md`, and nothing calls them. `docs/reference/config.md`, `store.md` and `entities/repository.md` describe what this story builds. `docs/reference/command.md` is the one of epic 0, and this story does not change it.

**Build:**

1. **The option `--config <file>`,** the first option with a value. Without a value it ends with `error.cli.option.value_missing`, the detail `option` and 2: when nothing follows it, and when the value is empty, as in `--config=` and `--config ""`. A next word that starts with `-` is the value. `commander` 15.1.0 throws for the first case. This error comes before every other error of the command line.
2. **The config,** in `src/config/`, as `docs/reference/config.md` says.
   - The file is the one of `--config`, or `$XDG_CONFIG_HOME/kanthord/config.json`. When `XDG_CONFIG_HOME` is not set or is not an absolute path, it is `$HOME/.config`.
   - The schema is strict: `version` is 1. `store` is optional. `worker` is optional, with `name` a key, `labels` a map of text to text with the default `{}`, and `parallel` a whole number from 1 with the default 1. A key is what `entities/task.md` defines: lowercase letters and digits, with single hyphens between them.
   - `store` is a `file://` URL without a host and with an absolute path. Without it the store is `$XDG_DATA_HOME/kanthord`, and `$HOME/.local/share/kanthord` when `XDG_DATA_HOME` is not set or is not an absolute path.
   - The three errors are `error.config.file.missing`, `error.config.file.unreadable` for a file that cannot be read or is not a JSON object, and `error.config.file.invalid`. Each has `file`, an absolute path, and the last one has `property`, such as `store` or `worker.name`, and an unknown property by its own name. They end with 1.
   - The config is read only when a command needs the store. `--version`, `--help` and an error of the command line need no config file.
3. **The first command, `repository list`.** A command has two words.
   - `kanthord repository` prints the usage on stderr and ends with 2. `kanthord repository nope` ends with `error.cli.command.unknown` and `command` `repository nope`. A word after `repository list` ends with `error.cli.argument.unexpected`, `argument` that word, and 2.
   - The usage of `--help` and of `kanthord` lists the command and the four options.
   - It gets the store with `open` and the keys with `list` of the kind `repository`, then each record with `get`. A store folder that does not exist is an empty list. A method of the store that throws, such as for a store path that is a file, ends the command with `error.store.connection.failed`, `store` its URL, and 1. The `file` of a detail comes from `locate`.
   - A record is the frontmatter between two lines `---`, with no text below it. Read the YAML with `yaml` 2.9.0: add it as an exact dependency with `pnpm install --no-frozen-lockfile`, because `CI=1` is set here. A duplicate key and a warning of the parser are refused. The schema is strict, as `entities/repository.md` says: `version` 1, `name` `<org>/<name>` that is the same as its folders, `address` a text, `platform` `github` or `local`, and the two templates as text.
   - The output is in "Output" of `entities/repository.md`: with `--json` one object for each repository on its own line, with the six properties of the record under their names, sorted by name, and nothing for an empty list. It ends with 0.
   - A broken record is one line of the list, `{"error": {"code", "message", "detail"}}`, as `docs/reference/store.md` shows it, and the command still ends with 0. The code is `error.repository.record.unreadable` with `file` when the file has no frontmatter, its YAML cannot be read, or it has text below its frontmatter. It is `error.repository.record.invalid` with `file` and `property` when a property breaks the format. An unknown property is named by its own name. `file` is an absolute path.
4. **`--json`** now also prints a result as JSON.

**Tests:** a helper in `e2e/support/` makes a temporary folder with its own `HOME`, `XDG_CONFIG_HOME` and `XDG_DATA_HOME`, writes a config file, and starts the command with only these variables and `PATH`. No test of this epic reads a file of the developer. Later stories use this helper. This is the repository record of epic 0. Keep it byte for byte as text in a file of `e2e/support/`, and let the test write it into its store:

```markdown
---
version: 1
name: kanthorlabs/kanthord
address: git@github.com:kanthorlabs/kanthord.git
platform: github
template_branch: "{type}/{project}/{task}"
template_title: "{type}: {title}"
---
```

**This story repairs:** `e2e/command-error.test.ts` and `e2e/command-detail.test.ts`. They take another unknown option in place of `--config=config.json`, such as `--port=8080`.

**Not in this story:** a command with an argument, `repository get`, and every command that writes.

**You may decide:** the text of the usage, of a message and of the output without `--json`, and the files inside `src/`.

#### Criterion

- **value**: `--config` without a value and with an empty value ends with `error.cli.option.value_missing` and 2, also with another error on the same command line. `--config` with a value is no longer an unknown option. → `node --test e2e/config-option.test.ts`
- **file**: A config file that does not exist, one that is not JSON, one with an unknown property and one with a `store` that is no `file://` URL end with their code, their detail and 1. `--version` and `--help` work without a config file. → `node --test e2e/config-file.test.ts`
- **default**: Without `--config`, the command reads `$XDG_CONFIG_HOME/kanthord/config.json`, and `$HOME/.config/kanthord/config.json` without that variable or with a relative path in it. Without `store`, it lists the store of `$XDG_DATA_HOME/kanthord`, and of `$HOME/.local/share/kanthord` without that variable. → `node --test e2e/config-default.test.ts`
- **list**: `repository list` prints the record of epic 0 as one JSON object with its six keys, sorts two repositories by name, prints nothing for an empty store, and ends with 0. → `node --test e2e/repository-list.test.ts`
- **broken**: A record without frontmatter, one with a key that comes twice and one with a wrong property are each one line with `error`, their code and their detail, next to the line of a valid record, and the command ends with 0. A file `.DS_Store` in `repository/` changes nothing. A store that is a file ends with `error.store.connection.failed` and 1. → `node --test e2e/repository-broken.test.ts`
- **words**: `kanthord repository` prints the usage on stderr and ends with 2. An unknown second word and a word after `repository list` end with their code, their detail and 2. → `node --test e2e/command-words.test.ts`

### command-values

- title: take a command with an argument and show one repository
- goal: `command`
- type: feat
- dependencies: [config-file]

#### Requirement

**Today:** `kanthord` has one command, `repository list`, and the options `--config <file>`, `--json`, `--help` and `--version`. The command line knows these errors: `error.cli.option.value_missing`, `error.cli.command.unknown`, `error.cli.option.unknown`, `error.cli.option.repeated` and `error.cli.argument.unexpected`. A repository record is read and validated, and a broken one has its two error codes. The helper of `e2e/support/` gives each test its own folders and config.

**Build:**

1. **One list of the commands** in the code. Each entry has its two words, the names of its arguments, its options, and one line that says what the command does. The usage and the errors of the command line come from this list, so a later story adds a command by adding an entry.
2. **`repository get <repository>`.**
   - Without the argument it ends with `error.cli.argument.missing`, `argument` `repository`, and 2.
   - An argument that is not `<org>/<name>`, each part in lowercase letters, digits, `-`, `_` and `.`, and no part empty, `.` or `..`, ends with `error.cli.argument.invalid`, `argument` `repository`, and 2.
   - A name without a record ends with `error.store.repository.unknown`, `repository` the name, and 1.
   - A broken record ends with the error that `repository list` shows for it, on stderr, and 1.
   - A valid record is printed as one JSON object with `--json`, the same object as a line of `repository list`, and the command ends with 0.
3. **The order of the errors of the command line.** A command line with more than one prints the first of: `error.cli.option.value_missing`, `error.cli.command.unknown`, `error.cli.option.unknown`, `error.cli.option.repeated`, `error.cli.argument.missing`, `error.cli.argument.unexpected`.
4. **`--help` and `--version`** come after an option without its value, an unknown command, an unknown option and a repeated option, as today, and before every other error. So `kanthord repository get --help` prints the usage on stdout and ends with 0. The usage lists both commands with their arguments.

**Not in this story:** an option of one command, and every command that writes.

**You may decide:** the shape of the list of commands, the text of the usage and of a message, and the output without `--json`.

#### Criterion

- **get**: `repository get kanthorlabs/kanthord` prints the record of epic 0 as one JSON object and ends with 0. → `node --test e2e/repository-get.test.ts`
- **refused**: A name without a record ends with `error.store.repository.unknown` and 1. A broken record ends with its own code, its detail and 1, and nothing goes to stdout. → `node --test e2e/repository-unknown.test.ts`
- **argument**: A missing argument, a second argument and an argument with a wrong form, also `acme/..` and `../x`, end with their code, the detail `argument` and 2. → `node --test e2e/command-argument.test.ts`
- **order**: A command line with two errors prints the first one of each of these pairs: `error.cli.option.value_missing` and `error.cli.command.unknown`, `error.cli.command.unknown` and `error.cli.option.unknown`, `error.cli.option.unknown` and `error.cli.option.repeated`, `error.cli.option.repeated` and `error.cli.argument.missing`. → `node --test e2e/command-order.test.ts`
- **help**: `kanthord repository get --help` prints the usage on stdout with both commands and ends with 0. `--help` with an unknown option ends with that error. → `node --test e2e/command-usage.test.ts`

### command-reference

- title: render the reference of the command line from its help text
- goal: `command`
- type: feat
- dependencies: [command-values]

#### Requirement

**Today:** `kanthord --help` prints the usage: the commands `repository list` and `repository get <repository>` and the four options. It comes from the one list of the commands in the code, where each entry has one line that says what the command does. `docs/reference/command.md` was written by hand in epic 0. It shows a usage with three options and no command, the three exit codes, the two forms of an error and four error codes, and nothing compares it with the program. Section 8 of `AGENTS.md` says that this file is rendered from the help text, and section 2 has the check `reference`. Nothing does either. `e2e/command-help.test.ts` tests that the usage has every option and that `kanthord` alone prints it on stderr. It stays as it is.

**Build:**

1. **The help text** of `kanthord --help` is one text for all commands. It has:
   - every command with its arguments and its options, and its one line from the list of the commands
   - the four options of every command, each with one line
   - the three exit codes: 0 for done, 1 for refused or failed, 2 for wrong usage
   - the two forms of an error: the line `<code>: <message>` on stderr, and with `--json` one JSON object with `code`, `message` and `detail`
   - `kanthord` without a command, and a first word without its second, print the same text on stderr and end with 2, as today.
2. **The check `reference`,** in `checks/reference.ts`. `checks/run.ts` does not run it: the tests of the other checks run `checks/run.ts` in a temporary repository that has no `src/` and no `docs/`. The test of this story runs it on the repository itself, so `node --run check` and the job `check` refuse a file that differs.
   - It starts `node src/command.ts --help` and renders the Markdown file from that output and from nothing else. The file says at its top that it is rendered and not written by hand.
   - It compares the rendering with `docs/reference/command.md`. When they differ, or the file does not exist, it ends with 1 and names the command that writes the file. Otherwise it ends with 0.
   - `node checks/reference.ts --write` writes the file and ends with 0.
3. **The file.** Write `docs/reference/command.md` with the check. The table of error codes of the old file is gone: a code is named by the story that builds it and by its test. In `docs/README.md`, the line of this file says "the commands, the options, the exit codes and the forms of an error".

**Not in this story:** the error codes in the reference, and a help text for one command alone.

**You may decide:** the words and the layout of the help text and of the rendered file, and how a test gets a copy of the program to run the check on. List such decisions in your last message.

#### Criterion

- **help**: `kanthord --help` has both commands, each with its arguments and its line, the four options, the three exit codes and the two forms of an error, on stdout, and ends with 0. `kanthord` alone prints the same text on stderr and ends with 2. → `node --test e2e/help-text.test.ts`
- **reference**: `node checks/reference.ts` ends with 0 in the repository, and every line of the help text is in `docs/reference/command.md`. In a copy of the program and the file, it ends with 1 after one line of the file was changed and after the file was deleted, and each time `--write` gives the file of the repository again, byte for byte. → `node --test e2e/reference.test.ts`

### repository-create

- title: add a repository after git verified its address
- goal: `repository`
- type: feat
- dependencies: [command-reference]

#### Requirement

**Today:** `kanthord` reads repositories with `repository list` and `repository get <repository>`. No command writes a record, and no command has an option of its own. No code starts git: `src/git/` does not exist. `upsert` of the store writes a file that is `"absent"`, and no command calls it. `docs/reference/entities/repository.md` describes the record, the forms of an address, the platforms and the templates.

**Build:** `repository create <address> [--name <org>/<name>] [--template-branch <template>] [--template-title <template>]`.

1. **The address** has one of the forms of `entities/repository.md`. Every refusal that the document lists ends with `error.cli.argument.invalid`, `argument` `address`, and 2. Check the text as it was given, not what a URL parser made of it. No output repeats an address that was refused.
2. **The platform** is `github` for the host `github.com` and for a host that ends with `.github.com`, such as `kanthorlabs.github.com`, in each of the three forms. It is `local` for `file://`. Every other host, also `kanthorlabs.gitlab.com`, `github.com.example.org` and `notgithub.com`, ends with `error.repository.platform.unsupported`, `host` that host, and 1. Every error of the command line comes before it, also a wrong `--name`, and so does an error of the config.
3. **The name** is `<org>/<name>` of a GitHub address, and `local/<last part of the path>` of a `file://` address, each without `.git` at the end and in lower case. `--name` gives another name, as it is written: one with an upper-case letter is refused. With `--name`, no name is taken from the address, so an address that gives no valid name is accepted with it. A name whose parts have another character than a letter, a digit, `-`, `_` or `.`, and a name with a part that is empty, `.` or `..`, is refused: from the address as `error.cli.argument.invalid`, from `--name` as `error.cli.option.invalid` with `option` `--name`. Both end with 2. The name is also the path of the record, so `--name ../..` must never reach the store.
4. **The templates** have the defaults `{type}/{project}/{task}` and `{type}: {title}`. `--template-branch` and `--template-title` give others. Each refusal of a template in `entities/repository.md` ends with `error.cli.option.invalid`, `option` that option, and 2: a placeholder that is not allowed in that template, a `--template-branch` without `{project}` or without `{task}`, a `--template-branch` that is no branch name when `x` stands for each placeholder, a `--template-branch` without a character between `{project}` and `{task}` that a key cannot have, such as `{project}-{task}` and `{project}{task}`, and a control character or a line end in a template. The rule of a branch name is in `entities/repository.md`.
5. **An option of a command** is new. It is refused on another command as `error.cli.option.unknown`. Without its value it ends with `error.cli.option.value_missing`, and given twice with `error.cli.option.repeated`. `error.cli.argument.invalid` and then `error.cli.option.invalid` come after the other errors of the command line.
6. **A name that has a record** ends with `error.repository.name.taken`, `name`, and 1, before git is asked.
7. **git verifies the address,** in `src/git/`, the only folder that imports `node:child_process`. It runs `git ls-remote --heads -- <address>` once, without a shell and without blocking. git gets the environment of the command with `GIT_TERMINAL_PROMPT=0`, and no input. The ssh settings of the user stay as they are. The call ends after 30 seconds at the latest, so a question that nobody answers ends there. An exit code other than 0, and the limit, end with `error.repository.address.unreachable`, `address`, and 1. An empty repository is valid.
8. **The record** is written with `upsert` and `ifVersion` `"absent"`, in the form of `entities/repository.md`: the six properties in that order, between two lines `---`. Write the frontmatter with `yaml`, which puts a value in double quotes when YAML would not read it as text, as it does for the two templates. The address is stored as it was given. The result `"conflict"` means that a second command was faster, and the command ends with `error.repository.name.taken`. The command validates the record with the schema that reads it.
9. **The output** is the repository as `repository get` prints it. It ends with 0.

**Tests:** a helper makes a git repository on the disk with `git init --bare`. For an address of GitHub, it writes `.gitconfig` into the `HOME` of the test, with one `insteadOf` for each of the three forms and one for the alias `git@kanthorlabs.github.com:`, such as `[url "file://<folder>/"]` with `insteadOf = git@github.com:`. So real git runs and no test needs a network. The helper passes no `GIT_` variable of the developer to the command.

**The reference:** add one line of help for each new command, and write `docs/reference/command.md` again with `node checks/reference.ts --write`. `e2e/reference.test.ts` fails until the file is written.

**Not in this story:** `repository update` and `repository delete`. A test of the limit of 30 seconds and of ssh.

**You may decide:** the names and the files inside `src/git/`, the text of a message, and the output without `--json`.

#### Criterion

- **created**: `repository create` with the `file://` address of a repository on the disk stores `repository/local/<name>/record.md` with the six properties, prints it as one JSON object, ends with 0, and `repository get` shows it. An empty repository is accepted. → `node --test e2e/repository-create.test.ts`
- **github**: Each of the three forms of a GitHub address gives the platform `github` and the name in lower case, and the address is stored as it was given. So does `git@kanthorlabs.github.com:acme/api.git`. → `node --test e2e/repository-github.test.ts`
- **address**: Each refusal of an address in `entities/repository.md`, and an address whose name has another character, such as `git@github.com:acme/a+b.git`, ends with `error.cli.argument.invalid` and 2, stores nothing, and never prints a credential. Another host, also `kanthorlabs.gitlab.com`, `github.com.example.org` and `notgithub.com`, ends with `error.repository.platform.unsupported`, its `host` and 1. → `node --test e2e/repository-address.test.ts`
- **unreachable**: An address of a folder that is no repository, and one of a folder that does not exist, end with `error.repository.address.unreachable` and 1, and store nothing. → `node --test e2e/repository-unreachable.test.ts`
- **name**: A second `repository create` for the same name ends with `error.repository.name.taken` and 1 and leaves the first record. `--name` stores the repository under that name, also for an address that gives no valid name, such as `file:///srv/api/.git`. A `--name` with a wrong form, also `Acme/API`, `../..` and `acme/.`, and an address that gives such a name, such as `https://github.com/acme/..git`, end with their code and 2, and no file is written outside `repository/`. → `node --test e2e/repository-name.test.ts`
- **option**: `--name` on `repository list` ends with `error.cli.option.unknown`, `--name` without a value with `error.cli.option.value_missing`, and `--name` twice with `error.cli.option.repeated`, each with 2. → `node --test e2e/repository-option.test.ts`
- **template**: `--template-branch` and `--template-title` are stored. Each refusal of a template in `entities/repository.md`, also `--template-branch "{project} {task}"` and `--template-branch "{project}-{task}"`, ends with `error.cli.option.invalid`, its `option` and 2. → `node --test e2e/repository-template.test.ts`

### project-create

- title: add a project from a Markdown file
- goal: `project`
- type: feat
- dependencies: [repository-create]

#### Requirement

**Today:** `kanthord` has `repository create`, `repository list` and `repository get`. No command reads or writes a project. `src/store/` has `load`, which reads a file by its path, and it is the only folder besides `src/config/` that may import `node:fs`. `yaml` 2.9.0 reads the frontmatter of a repository. `docs/reference/entities/project.md` describes the two files of a project, and the JSON object of one under "Output".

**Build:** `project create <file>`.

1. **The file** is `record.md` of `entities/project.md` without `id`. The command reads it with `load` of `src/store/`, because the command may not import `node:fs`. `"not_found"` is a file that does not exist.
   - The frontmatter has `version` 1 and `name`, a key as `entities/task.md` defines it. The name must be text in YAML: `name: 2026` is a number and is refused as `name`, and `name: "2026"` is accepted. An unknown property, also `id`, is refused.
   - The body has one heading of level 1, the title, then `## Objective` with Markdown below it, then `## Key Results` with one list of 1 or more items, and nothing else. A heading of level 3 or deeper can stand in the Objective. An item is one line: an item with a second line, with a list of its own or with a checkbox is refused. Read the body with `marked` 18.0.11: add it as an exact dependency with `pnpm install --no-frozen-lockfile`. A heading inside a code fence is text, not a part.
   - `objective` is the Markdown below its heading, without the empty lines around it. `key_results` has the text of each item, without its list mark and without a space at its start or end.
   - A file that does not exist, has no frontmatter, or has YAML that cannot be read ends with `error.project.record.unreadable`, `file` its absolute path, and 1. So does a path that is a folder and a file without permission, where `load` throws. A property that breaks the format ends with `error.project.record.invalid`, `file` and `property`, and 1. The property is `version`, `name`, an unknown property by its own name, `title`, `objective` or `key_results`. For the body: a missing or second heading of level 1 and text before `## Objective` are `title`. A missing or empty Objective and another heading of level 2 after it are `objective`. A missing list, an item that is refused, an item without text, and everything after the list are `key_results`.
2. **The name** is unique. The command reads the records of all projects and ends with `error.project.name.taken`, `name`, and 1 when one of them has it. It skips a broken record.
3. **The project** gets the id `project_` and `crypto.randomUUIDv7()`. The command writes `project/<id>/state.json` first and `project/<id>/record.md` last, each with `upsert` and `ifVersion` `"absent"`. A folder without `record.md` is no project.
   - `state.json` is `{"status": "stopped", "bindings": {"repository": [], "llm": []}, "updated_at": <now in milliseconds>}`, with 2 spaces and a line end at its end, as the records of epic 0 are.
   - `record.md` is exactly the form of `entities/project.md`: the frontmatter with `version`, `id` and `name`, written with `yaml`, so that a name that YAML would not read as text has double quotes, an empty line, `# <title>`, `## Objective` with the text, and `## Key Results` with one line `- <text>` for each item. An empty line stands before and after each heading.
   - The command validates both files with the schema that reads them, before it writes.
4. **The output** is the project as "Output" of `entities/project.md` has it: `version`, `id`, `name`, `title`, `objective`, `key_results`, and `state` with the stored state. It ends with 0.

**The reference:** add one line of help for each new command, and write `docs/reference/command.md` again with `node checks/reference.ts --write`.

**Not in this story:** `project list`, `project get`, `project bind`, and a project name that two commands create in the same instant. Both can pass. That waits for epic 8.

**You may decide:** the text of a message, the output without `--json`, and the files inside `src/`.

#### Criterion

- **created**: `project create` with a valid file stores the two files in the form of `entities/project.md`, with the status `stopped` and no binding, prints the project as one JSON object, and ends with 0. A heading inside a code fence of the Objective stays text. A project with `name: "2026"` is stored with the quotes. → `node --test e2e/project-create.test.ts`
- **file**: A file that does not exist and one without frontmatter end with `error.project.record.unreadable`. A file with a broken property ends with `error.project.record.invalid` and that `property`: a name `a--b`, a `name: 2026` without quotes, a `## Notes` after the Objective, text after the list, a Key Result with a second line, and an item without text. Each ends with 1 and stores nothing. → `node --test e2e/project-file.test.ts`
- **name**: A second `project create` with the same name ends with `error.project.name.taken`, the `name` and 1, and stores no second project. A broken project in the store does not stop a `project create` with another name. → `node --test e2e/project-name.test.ts`

### project-read

- title: list the projects and show one
- goal: `project`
- type: feat
- dependencies: [project-create]

#### Requirement

**Today:** `project create <file>` stores a project and prints it as one JSON object. No command reads a project that exists. `repository list` prints a broken record as a line with `error`. `docs/reference/entities/project.md` describes `record.md` and `state.json`.

**Build:** `project list` and `project get <project>`.

1. **A project is read strictly.** `record.md`: `version` 1, `id` that is the name of its folder, `name` a key, and the body as `project create` reads it. `state.json`: `status` is `stopped` or `started`, `bindings.repository` and `bindings.llm` are lists of the bindings of `entities/project.md`, each name once in its list, and `updated_at` is a number. An unknown property is refused, in both files.
2. **A broken project.** A folder without `record.md` is no project: it is not listed, and by its id it is unknown. A `record.md` without frontmatter or with YAML that cannot be read, a `state.json` that is missing and one that is not a JSON object give `error.project.record.unreadable` with `file`, the absolute path of that file. A property that breaks the format gives `error.project.record.invalid` with `file` and `property`. For `state.json` the property is its path, such as `bindings.repository.0.name`.
3. **`project list`** prints one JSON object for each project on its own line, sorted by id, and nothing for a store without a project. A broken project is one line `{"error": {...}}`. It ends with 0.
4. **`project get <project>`.** An argument of the form `project_<uuidv7>` is an id. Every other argument is a name and must be a key. Another form, such as `project_nope` or one with a `/`, ends with `error.cli.argument.invalid`, `argument` `project`, and 2. A missing argument ends with `error.cli.argument.missing`.
   - By its id, the command reads that folder. By its name, it reads the records and skips a broken one.
   - No project ends with `error.store.project.unknown`, `project` the argument as it was given, and 1.
   - A broken project that was asked for by its id ends with its error and 1.
   - A valid project is printed as the object of "Output" in `entities/project.md`, and the command ends with 0.

**Tests:** these are the two files of the project of epic 0. Keep them byte for byte as text in a file of `e2e/support/`, and let the test write them into `project/project_01a2adaa-de38-7bde-97ca-644fbfac73c2/` of its store.

`record.md` is this text. It is written here as one JSON string, so that every line end is exact:

```json
"---\nversion: 1\nid: project_01a2adaa-de38-7bde-97ca-644fbfac73c2\nname: skeleton\n---\n\n# Skeleton\n\n## Objective\n\nA program refuses a bad change, so no reader has to find it.\n\n## Key Results\n\n- `kanthord --version` prints the version, and an unknown command ends with its error code and exit code.\n- Every check listed in section 2 of `AGENTS.md` refuses a bad example and accepts a good one.\n- A commit that breaks a check is refused without anyone starting the check.\n"
```

`state.json` is this text, with a line end at its end:

```json
{
  "status": "started",
  "bindings": {
    "repository": [
      {
        "name": "kanthord",
        "repository": "kanthorlabs/kanthord",
        "ref_base": "main",
        "setup": [
          "pnpm install --frozen-lockfile"
        ],
        "regression": {
          "check": "node --run check"
        }
      }
    ],
    "llm": [
      {
        "name": "sonnet",
        "model": "anthropic/claude-sonnet-5-6:high"
      }
    ]
  },
  "updated_at": 1798210783355
}
```

**The reference:** add one line of help for each new command, and write `docs/reference/command.md` again with `node checks/reference.ts --write`.

**Not in this story:** a task in the output of either command. The folder `task/` of a project is not read.

**You may decide:** the text of a message and the output without `--json`.

#### Criterion

- **read**: `project get` finds a project by its id and by its name and prints the same JSON object that `project create` printed, also for a project with the name `2026`. `project list` prints two projects sorted by id, and nothing for an empty store. → `node --test e2e/project-read.test.ts`
- **epic-0**: `project get skeleton` and `project list` print the project of epic 0 with its title, its Objective, its three Key Results, the status `started` and its two bindings. → `node --test e2e/project-epic-0.test.ts`
- **broken**: A project with a wrong property, one whose state has a binding name twice, one without `state.json` and one with a `state.json` that is not JSON are each one line with `error`, their code and their detail in `project list`, next to a valid project, and the command ends with 0. A folder without `record.md` is not listed, and `project get` by its id ends with `error.store.project.unknown`. `project get` by the id of each ends with that error and 1. `project get` by the name of the valid one still finds it. → `node --test e2e/project-broken.test.ts`
- **unknown**: An id and a name without a project end with `error.store.project.unknown`, the `project` as it was given, and 1. A missing argument and one with a wrong form end with their code and 2. → `node --test e2e/project-unknown.test.ts`

### bind-repository

- title: bind a repository to a project
- goal: `binding`
- type: feat
- dependencies: [project-read]

#### Requirement

**Today:** `project create` stores a project without a binding, and `project get` and `project list` read one. Nothing changes a `state.json`. `upsert` of the store takes a version as `ifVersion` and gives `"written"`, `"conflict"` or `"locked"`, and no command calls it with a version. `src/git/` runs `git ls-remote --heads -- <address>` for `repository create`. `docs/reference/entities/project.md` describes `project bind`, and `docs/reference/store.md` two writers and the lock file.

**Build:** `project bind <project> repository <binding> <repository> [--ref-base <branch>] [--setup <command>]... [--regression <key>=<command>]...`.

1. **The command line.** These end with 2:
   - A missing argument: `error.cli.argument.missing` with `argument` `project`, `kind`, `binding` or `repository`.
   - A wrong form: `error.cli.argument.invalid`. `project` is an id or a key, as for `project get`. `kind` is `repository` here, and every other word is refused until `bind-llm`. `binding` is a key. `repository` is `<org>/<name>`, as for `repository get`.
   - `--ref-base` is a branch name by the rule of `entities/repository.md`, which `repository create` already applies to a template. An empty value ends with `error.cli.option.value_missing`, as for every option. Each other refusal of that rule ends with `error.cli.option.invalid`.
   - `--setup` and `--regression` can repeat. A `--setup` command is one line that is not empty. A `--regression` value is `<key>=<command>`, split at the first `=`, with a key and such a command. An empty value of either option ends with `error.cli.option.value_missing`. Another form, and a key that comes twice, end with `error.cli.option.invalid` and that `option`.
2. **What the store must have.** These end with 1: no project, `error.store.project.unknown`. A broken project, its error. No record of the repository, `error.store.repository.unknown`. A binding with that name and another repository, `error.project.binding.immutable` with `binding`.
3. **An upsert,** as `entities/project.md` says.
   - A binding that is new needs `--ref-base`. Without it the command ends with `error.cli.option.missing`, `option` `--ref-base`, and 2. This error comes after every other error of the command line and after the checks of item 2, because only the store can tell that a binding is new. `setup` is `[]` and `regression` is `{}` without their options. The binding goes to the end of the list.
   - For a binding that exists, an option that is given replaces its whole property: `--ref-base` the branch, `--setup` the whole list, `--regression` the whole map. An option that is not given keeps the stored value. The binding keeps its place in the list.
4. **git verifies the branch** when `--ref-base` is given, before the binding is stored. `src/git/` runs `git ls-remote --exit-code --heads -- <address> refs/heads/<branch>` with the address of the repository record, with the environment and the limit of `repository create`. The exit code 2 ends with `error.repository.branch.unknown`, `repository` and `branch`, and 1. git also finds a ref that only ends with these words, such as `refs/heads/refs/heads/main`. So the branch exists only when a line of the output names exactly `refs/heads/<branch>`, and without such a line the command ends with `error.repository.branch.unknown` too. Every other exit code than 0, and the limit, end with `error.repository.address.unreachable`.
5. **The write.** The command reads `state.json` with `get`, applies the binding, sets `updated_at`, validates the state and writes it with `upsert` and the version that `get` gave, with 2 spaces and a line end at its end.
   - After "conflict" it does its work again from the read: it reads the new state, checks it and applies the binding. After 10 conflicts it ends with `error.store.project.conflict`, `file` the path of `state.json`, and 1.
   - After `"locked"` it ends with `error.store.project.locked`, `file` the path of `state.json` from `locate`, and 1.
6. **The output** is the project as `project get` prints it. It ends with 0.

**Tests:** the helper of `repository-create` makes the repositories, each with a commit on a branch, so that the branch exists. The test of the race starts 10 commands at the same moment, each as its own process and with its own binding name, and waits for all of them. It uses no sleep and no timer.

**The reference:** add one line of help for each new command, and write `docs/reference/command.md` again with `node checks/reference.ts --write`.

**Not in this story:** the kind `llm`, `project unbind`, and a list that is emptied. `error.store.project.conflict` has no test, because no test can make a command lose 10 rounds.

**You may decide:** the text of a message, the output without `--json`, and whether a round after a conflict asks git again.

#### Criterion

- **bound**: `project bind` with a new binding stores it in `state.json` with `name`, `repository`, `ref_base`, `setup` and `regression`, sets `updated_at`, prints the project as one JSON object, and ends with 0. `project get` shows it. → `node --test e2e/bind-repository.test.ts`
- **upsert**: For a binding that exists, each of `--ref-base`, `--setup` and `--regression` replaces its whole property and leaves the two others, and the binding keeps its place in the list. A second binding with the same repository is stored. Another repository for a binding that exists ends with `error.project.binding.immutable` and 1 and changes nothing. → `node --test e2e/bind-upsert.test.ts`
- **refused**: Each wrong form of an argument and of an option, a `--regression` key that comes twice, and a new binding without `--ref-base` end with their code, their detail and 2. A project and a repository that do not exist, and a broken project, end with their code and 1. Nothing is stored. → `node --test e2e/bind-refused.test.ts`
- **branch**: A `--ref-base` that the repository does not have ends with `error.repository.branch.unknown`, the `repository`, the `branch` and 1. A repository whose folder is gone ends with `error.repository.address.unreachable` and 1. Nothing is stored. → `node --test e2e/bind-branch.test.ts`
- **race**: 10 `project bind` commands for one project that start at the same moment, each with its own binding, all end with 0, and `state.json` has all 10 bindings. → `node --test e2e/bind-race.test.ts`
- **locked**: While `state.json.lock` exists, `project bind` ends with `error.store.project.locked`, the `file` of `state.json` and 1, and `state.json` and the lock are as before. → `node --test e2e/bind-locked.test.ts`

### bind-llm

- title: bind a model to a project
- goal: `binding`
- type: feat
- dependencies: [bind-repository]

#### Requirement

**Today:** `project bind <project> repository <binding> <repository>` adds or changes a repository binding, verifies its branch with git, and writes `state.json` with `upsert` and a version, in up to 10 rounds. Every other kind than `repository` is refused with `error.cli.argument.invalid`. `@earendil-works/pi-coding-agent` 1.10.0 is a dependency, and nothing in `src/` imports it: `src/harness/` does not exist. `docs/reference/entities/project.md` describes the LLM binding and what `project bind` verifies.

**Build:** `project bind <project> llm <binding> <model>`.

1. **The command line.** The kind `llm` is valid now, and every word except `repository` and `llm` stays refused. `project` and `binding` are as for a repository binding. A missing `model` ends with `error.cli.argument.missing`. The three options of a repository binding are refused for this kind with `error.cli.option.unknown`.
2. **The form of the model** is `<provider>/<model>:<thinking>`, as `entities/project.md` says. `<provider>` ends at the first `/`. `<thinking>` starts after the last `:` and is `off`, `minimal`, `low`, `medium`, `high`, `xhigh` or `max`. `<model>` is what is between them and can have a `/` and a `:` of its own. A part that is empty and another thinking level end with `error.cli.argument.invalid`, `argument` `model`, and 2.
3. **pi verifies the model,** in `src/harness/`, the only folder that imports a package of pi. Load it only for this command, with an `import()` of the name as a plain string, because the import takes about half a second.
   - `ModelRuntime.create()` gives the runtime. `getModel(<provider>, <model>)` gives nothing for a model that pi does not know: the command ends with `error.agent.model.unknown`, `model` `<provider>/<model>`, and 1.
   - `hasConfiguredAuth(<provider>)` is false without a login: the command ends with `error.agent.login.missing`, `provider`, and 1.
   - The command calls no provider and ends by itself.
4. **An upsert.** A binding that is new goes to the end of `bindings.llm` with `name` and `model`. For one that exists, the model is replaced. The write, the rounds after a conflict, the two errors of the store and the output are those of a repository binding.

**Tests:** the helper gives the command a folder of its own for pi, in the variable `PI_CODING_AGENT_DIR`, with this `models.json`. So pi knows `scripted/happy-path` with a login and `keyless/happy-path` without one, and no test needs a network or a login of the developer:

```json
{
	"providers": {
		"scripted": {
			"baseUrl": "http://127.0.0.1:9/v1",
			"api": "openai-completions",
			"apiKey": "none",
			"models": [{ "id": "happy-path" }]
		},
		"keyless": {
			"baseUrl": "http://127.0.0.1:9/v1",
			"api": "openai-completions",
			"models": [{ "id": "happy-path" }]
		}
	}
}
```

**The reference:** add one line of help for each new command, and write `docs/reference/command.md` again with `node checks/reference.ts --write`.

**Not in this story:** the same check when a worker claims a task, which is epic 3. A key that is stored and wrong: pi cannot tell.

**You may decide:** the names and the files inside `src/harness/`, the text of a message, and the output without `--json`.

#### Criterion

- **bound**: `project bind` with `scripted/happy-path:high` stores the binding with `name` and `model`, prints the project as one JSON object, and ends with 0. A second call with `scripted/happy-path:low` replaces the model. → `node --test e2e/bind-llm.test.ts`
- **verified**: A model that pi does not know ends with `error.agent.model.unknown` and its `model`. A provider without a login ends with `error.agent.login.missing` and its `provider`. Both end with 1 and store nothing. → `node --test e2e/bind-model.test.ts`
- **form**: A model without a provider, without a thinking level and with an unknown thinking level, a missing `model`, an unknown kind and `--ref-base` for the kind `llm` end with their code, their detail and 2. A model with a `/` and a `:` of its own is read into its three parts. → `node --test e2e/bind-form.test.ts`

### skill-project

- title: let the scripts use the project commands
- goal: `project`
- type: chore
- dependencies: [bind-llm]

#### Requirement

**Today:** `kanthord` creates a project and binds a repository and a model to it. `.agents/skills/kanthord/scripts/create.ts` does not use these commands: it writes the project record and its state itself, with the bindings `kanthord` and `sonnet` that it knows by heart, and then the tasks of a plan file. `--add` writes only the tasks that a project lacks, and `--replace` deletes the project and writes it again. `store.ts` in that folder loads `yaml` from the install folder of pi on the machine, so the scripts run only where pi is installed. `check.ts` reads the records and compares them with the plan, and it stays as it is. The part "`task create`" of `.agents/skills/managing-project/SKILL.md` describes these steps. `.agents/plan/README.md` has the format of a plan file.

**Build:**

1. **`store.ts`** imports `yaml` from the package, which is a dependency now.
2. **`create.ts --project <plan file> <input file>`** prints the file of `project create` on stdout and writes nothing: the frontmatter with `version: 1` and the `name` of the input file, then the title, the Objective and the Key Results of the plan file, in the form of `docs/reference/entities/project.md`.
3. **`create.ts <plan file> <input file>`** no longer writes a project or a binding.
   - It refuses when no project has the name of the input file, and when the project lacks a binding that the input file names. It says which command is missing.
   - It reads the binding of the repository from the state of the project, and no longer knows one by heart.
   - It writes a task for each story, and refuses when the project has a task. `--add` and `--replace` keep their meaning for the tasks: `--add` writes the tasks that the project lacks, and `--replace` deletes the tasks of a `stopped` project whose tasks are all `pending` without an execution, and writes them again. Neither touches `record.md` or `state.json` of the project.
4. **The skill.** In `.agents/skills/managing-project/SKILL.md`, the part "`task create`" gets the steps below before the tasks are written. Three of its sentences change with them. "It refuses … a project name that exists" becomes a refusal of a project that does not exist or lacks a binding. "`--replace` writes the project again" becomes "writes the tasks again". The last paragraph says that `check.ts` knows the bindings of this repository, that `create.ts` reads them from the project, and no longer that `create.ts` refuses without a repository record.

   ```sh
   node .agents/skills/kanthord/scripts/create.ts --project <plan file> <input file> > .dev/<project>.md
   node src/command.ts project create .dev/<project>.md
   node src/command.ts project bind <project> repository kanthord kanthorlabs/kanthord --ref-base main --setup "pnpm install --frozen-lockfile" --regression "check=node --run check"
   node src/command.ts project bind <project> llm sonnet anthropic/claude-sonnet-5-6:high
   ```

**Tests:** each test starts the scripts as programs, with the helper of `e2e/support/` and a small plan file of its own with two stories. It binds a repository that the helper made and the model `scripted/happy-path:high` of the helper of `bind-llm`, because pi does not know `anthropic/claude-sonnet-5-6` on a machine with an empty model list. It imports no file of the scripts. The scripts read the config of `XDG_CONFIG_HOME`, and it needs a `worker` with a `name`.

`create.ts` first runs `contracts.ts check` of `planning-story`, which compares `docs/reference/` with `origin/main` in the repository that the script is in, and refuses when that fails. The job `test` of CI has no `origin/main`, and a later story changes `docs/reference/command.md`. So a test does not start the scripts of the repository itself. It copies the scripts that it starts into a temporary git repository of its own, with a link to `node_modules`, one commit and the ref `origin/main` at that commit, as the helper of the tests of a check does, and starts them there.

**Not in this story:** `task create` as a command, which is epic 2. `check.ts`, `run.ts`, `submit.mjs` and `complete.mjs`.

**You may decide:** the words of a refusal of the scripts. The code rules skip this folder, except `types`, `format`, `suppressions` and `home-path`.

#### Criterion

- **project-file**: `create.ts --project` prints a file that `kanthord project create` accepts, and the stored project has the name of the input file and the title, the Objective and the Key Results of the plan file. → `node --test e2e/skill-project.test.ts`
- **tasks**: `create.ts` refuses when the project does not exist and when a binding is missing. After `project create` and both `project bind`, it writes one task for each story, with the `ref_target` of the stored binding, and leaves `record.md` and `state.json` of the project byte for byte as they were. → `node --test e2e/skill-task.test.ts`

### refused-word

- title: never print a refused word that is no name
- goal: `command`
- type: fix
- dependencies: [bind-llm]

#### Requirement

**Today:** three errors of the command line print a word as it was typed, in `message` and in `detail`, with and without `--json`. `src/command-line.ts` builds all three. Two errors of a file print the path that was typed, also when it is an address. The argument `<file>` of `project create` is any text that is not empty, and the value of `--config` has no check of its form.

| Command line | Code | Printed today |
|---|---|---|
| `kanthord repository get acme/api https://user:secret@github.com/acme/api` | `error.cli.argument.unexpected` | `argument`: the whole address |
| `kanthord https://user:secret@github.com/acme/api` | `error.cli.command.unknown` | `command`: the whole address |
| `kanthord --token=secret` | `error.cli.option.unknown` | `option`: `--token=secret` |
| `kanthord project create https://user:secret@github.com/acme/api` | `error.project.record.unreadable` | `file`: the folder of the command and `/https:/user:secret@github.com/acme/api` |
| `kanthord --config https://user:secret@github.com/acme/api repository list` | `error.config.file.missing` | `file`: the same |

So a credential that a person types in a wrong place goes to stderr, and into every log that keeps it. An address that `repository create` refuses as its address is never printed, and an option of another command is printed with its name only. `e2e/command-detail.test.ts` expects `option` `--port=8080` for `kanthord --json --port=8080`.

**Build:** a refused word is printed only when it is a name.

1. **A name** is one or more of these characters: the letters `a` to `z` and `A` to `Z`, the digits, `-`, `_`, `.` and `/`.
2. **`error.cli.option.unknown`:** the word is cut before its first `=`. What is left is `option` when it is a name, such as `--token`, `--port` and `-x`. Otherwise `option` is the empty text `""`.
3. **`error.cli.argument.unexpected`:** `argument` is the word when it is a name, such as `word` and `../x`. Otherwise it is `""`, also for a word with a `=`.
4. **`error.cli.command.unknown`:** `command` is what it is today, one word or two words with a space, when each word is a name, such as `nope` and `repository nope`. Otherwise it is `""`. Each word is checked as it was typed, before the two are joined: the one word `my secret`, typed in quotes, has a space and is no name.
5. **No output has a word that is hidden:** not the `message`, not the line without `--json`, not stdout. The key of the detail stays, so each code keeps its keys.
6. The code, the exit code 2 and the order of these three errors do not change.
7. **A path that is an address is refused.** The argument `<file>` of `project create` with `://` in it ends with `error.cli.argument.invalid`, `argument` `file`, and 2. A value of `--config` with `://` in it ends with `error.cli.option.invalid`, `option` `--config`, and 2, for every command. Both codes exist, and each comes where it comes today among the errors of the command line, so before the config file is read. Neither prints the value. `kanthord --config <address>` without a command prints the usage, as today.

**This story repairs:** `e2e/command-detail.test.ts`. For `--port=8080` it expects `option` `--port`, and the title of that test no longer says "as it was written".

**Not in this story:** every other error. Their details hold the name of an option or of an argument, a path that has no `://`, or a value that was validated before. A secret that is a name, such as `ghp_secret123` as a second argument, is still printed.

**You may decide:** the text of a message for a word that is hidden, and for an option that was cut at its `=`. `kanthord --json=true` is such a case: `--json` exists, so a message that calls `--json` unknown misleads.

#### Criterion

- **hidden**: An address with a credential as a second argument of `repository get`, as the first word of the command line, and as the second word after `repository`, and the option `--tok:en=secret`, each end with their code and 2. So do `token=secret` and `user@secret` as a second argument of `repository get`, and `token=secret` and the one word `my secret` as the first word. The value of their detail is `""`, and neither stdout nor stderr has the word `secret`, with `--json` and without it. → `node --test e2e/refused-word.test.ts`
- **named**: A name is still printed: `repository nope` as `command`, `word` and `../x` as `argument`, and `--port`, `--token` and `-x` as `option` for `--port=8080`, `--token=secret` and `-x`. For `--token=secret`, no output has the word `secret`. → `node --test e2e/refused-name.test.ts`
- **path**: `project create https://user:secret@github.com/acme/api` ends with `error.cli.argument.invalid`, `argument` `file` and 2. `--config https://user:secret@github.com/acme/api repository list` ends with `error.cli.option.invalid`, `option` `--config` and 2, also when a config file exists at the default path. Neither output has the word `secret`, and nothing is stored. A `--config` and a `<file>` with a path without `://` work as before. → `node --test e2e/refused-path.test.ts`
