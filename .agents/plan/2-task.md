# Task

## Objective

Every task is complete, correct and in the right status before anything runs.

## Key Results

- A task is created, approved and unblocked with commands only.
- Every task command of this epic is tested with a task in each status that this epic makes: `pending`, `available`, `paused`, `blocked` and `discarded`.
- A task file with a wrong fact that the file, the store or git shows is refused, with the error code that names it.

## Supportive goals

| Key | Goal | Without it |
|---|---|---|
| `create` | Check and create tasks, including criteria and dependencies | A wrong task costs a model run |
| `show` | List and show tasks, also in `project list` and `project get`, and why one is waiting | You must open files to know what happens |
| `status` | One set of status rules: pause, resume, block, unblock, discard | Each command invents its own rules |
| `start` | `project start` and `project stop` make ready tasks `available` | The owner's approval has no effect |
| `update` | Update a record, only in the parts that can change: `task update` and `project update` | Every mistake means creating it again |
| `execution` | Show executions with their errors | A blocked task can't be reviewed |
| `in-use` | Refuse to remove anything in use: `project unbind`, and a task with dependents | A task loses its binding or its dependency |

## Skill changes

`task create`, `project start` and `task unblock` become commands.

## Not in this epic

- Stopping a process that runs, and changing limits while it runs: epic 4
- The test of a task command with a task that is `executing`, `reviewing` or `completed`: the epic that has the first command for that status. Until then a command that changes a task refuses such a task. A command that only reads accepts every status and prints what is stored. The rule for a task that is ready is built whole.
- A wrong fact that only a worktree shows, such as a command that passes before the work: epic 3
- The test of the evidence that `execution get` prints: epic 3
- `repository update`, `repository delete` and `project delete`, which the primary goal does not need: when someone needs one
- Closing the pull request and deleting the remote branch of a task that is unblocked: by hand until epic 6
- `task check`: epic 3, whose prepare step gives its run in a worktree. `task create` does its check of the files.
- `task limit`: epic 4
- `task list --stale`: epic 3, with the window of a claim
- A message for the agent on `task pause`, `task resume` and `task unblock`: epic 4, with the session that reads it

## One-way decisions

| Decision | Reason | Held by |
|---|---|---|
| The store stays one interface, and its types refuse a wrong call. It gets the kinds `task` and `execution`. `list` takes a collection, which has a `parent` for a task and for an execution and none for a repository and a project. `delete` takes the state file of a task and `ifVersion`, and removes the record with everything below it. `get`, `upsert` and `locate` stay. A repository has no state file. | Tasks and executions stand below a project. The loose types let 12 of 24 calls compile that are wrong. One interface for each entity had the same safety with 17 methods, which the S3 store of epic 8 would implement too, and it changed all 26 calls of epic 1. It can be built on top of this one later. `delete` without a version could remove a task in the instant a worker claims it. | `docs/reference/store.md`, which the story `store-task` changes together with `src/store/store.ts`, because a test compares the two. The Requirement of that story has the whole text. |
| A comment in the frontmatter of a task file stands on a line of its own. One after a value is refused. | YAML ends the value there: `node --test x #12` loses `#12` without a word. `kanthord-2026-12` refused every comment after this happened to a name. | `docs/reference/entities/task.md` |
| The body of a task file has the title, `## Requirement` and `## Criterion`, and nothing else. The Criterion is one list of `**key**: text`, one line each. | The same rule as for a project file. The 34 task records of the store follow it. | `docs/reference/entities/task.md` |
| `task create` takes one or more files, and the shell lists the files of a folder. It checks every file before it stores one, and reports every wrong fact, not only the first. It stores a dependency before the task that names it, and a second run stores the rest. A task that is stored with the same content is skipped, and one with other content is refused. | A command may not read a folder, and a folder form would need a third function beside `open` and `load`. Both earlier versions collected every violation. The file store has no transaction, so the order and the second run stand in for one. "The same content" broke four times in `kanthord-2026`, where it compared ids and versions. | `docs/reference/entities/task.md`, "`task create`" |
| Several errors print one line each on stderr, and with `--json` one JSON object on each line. Only `task create` and `task update` print more than one. Each has `file` in its detail, and the exit code is 1. | A plan of 14 task files otherwise needs one run for each mistake. A script that reads one error reads the same line. | The help text, which the story `task-create` changes |
| The JSON output of a task is its record, the body under `title`, `requirement` and `criterion`, the state under `state`, and `waiting`. `criterion` is a map from key to text. `waiting` has one item for each condition that keeps a `pending` task from `available`, and it is computed, not stored. | Every key has the name that the files have. A map can be compared with `verification` key by key. A `paused` or `blocked` task has its reason in its status and in its execution. | `docs/reference/entities/task.md`, "Output" |
| The JSON output of an execution is its record and its state under `state`. `execution get` and `execution list` both take `--task`. | It adds no key to what is stored. No command reads every project to find one id. | `docs/reference/entities/execution.md`, "Output" |
| The JSON output of a project gets the key `tasks`: the `id`, the `name`, the `status` and the `dependencies` of each task. Every command that prints a project prints it. | `project list` and `project get` keep one shape, as epic 1 settled. Four keys draw the graph, and a script counts the statuses. | `docs/reference/entities/project.md`, "Output" |
| A task file has every property except `id` and `project_id`. A map or a list without an entry is `{}` or `[]`, and `ref_target: null` means the `ref_base` of the binding for a new task and the stored branch afterwards. | The owner decided that no property is left out. The file then shows everything that the stored task has, and a later change of `ref_base` does not make the file another one. | `docs/reference/entities/task.md` |
| `task create` checks and stores only the files that are new. A file whose task is stored with the same content is printed and nothing else, and no status decides this. | A second run must pass after a task was discarded or a binding was removed. Each later change of a stored task is guarded by the command that makes it. | `docs/reference/entities/task.md`, "`task create`" |
| A story has at most 900 words in its Requirement and at most 7 Criteria. `size.ts` of `planning-story` checks it. | The largest story that finished had 865 words, and the most Criteria were 7. Nothing larger was ever tried. | `.agents/skills/planning-story/SKILL.md` |
| A task is finished when it is `completed` or `discarded`. A stored task whose dependency cannot be found is invalid at `dependencies`. `project update <project> <file>` takes a whole project file, and its `name` must be the stored one. | The documents said "unfinished" without a definition. A dependency that is gone has no status to show in `waiting`, and the rule adds no key and no value to an output. The file is the rule of `task update`, applied to a project. | `docs/reference/entities/task.md` and `project.md` |
| The table of which command is allowed in which status. Every other pair is refused, also a command that is given twice. | It was only in a draft, and the transition function holds it. | `docs/reference/entities/task.md`, "Which command is allowed in which status" |
| `project start` and `project stop` can run again. `project start` on a started project moves the tasks that became ready since. | No worker moves a task before epic 3, and a second run finishes a command that was interrupted in the middle of many records. | `docs/reference/entities/task.md`, "Status" |
| `task update <task> <file>` takes a whole task file and checks it as `task create` does. A part that cannot change must be the stored one. | A person edits the file that the task was created from. In `kanthord-2026` the two paths drifted apart, and an update failed in real use. | `docs/reference/entities/task.md`, "What can change" |
| `--available-at` takes a time with its offset. One without an offset is refused. | The loose reader of Node takes `2026-12-31 08:00` in the time zone of the machine, so one command would mean two times on two machines. | `docs/reference/entities/task.md`, "What each change writes" |
| No command asks a question. `--force` is the only guard of `task discard` and `task delete`. | It forbids the case and needs no mechanism. The draft had `--yes` and a question in a terminal. | The Requirement of `task-discard` |
| `create.ts` only prints: the file of `project create`, and one task file for each story into a folder. `check.ts` reads the records through `task get --json`. `store.ts` is then used only by `run.ts`, and epic 4 deletes both. The two scripts stay in `scripts/` during this epic. | After it, no script writes a task record. Moving them puts 972 lines under the code rules, which no goal of this epic needs. | The Requirement of `skill-task`, and "Open from earlier epics" of epic 6 |

## Two-way decisions

| Decision | Reason |
|---|---|
| The first stories `store-task` and `store-delete` change the store, with unit tests only, as `store-files` of epic 1 did. `checks/test-place.json` names their tests. | No later story touches the interface. The owner accepted such a story in epic 1. |
| One checker reads and checks a task file, for `task create` and for `task update`. | Two paths drift apart |
| "The same content" compares the record that was read, not the text. | Of the 34 records of the store, each is the same record after it is written and read again, and none is the same text |
| The transition function has the whole table of this epic from the story `task-transition`, keyed by the command. A later story adds no row. | In `kanthord-2026-12`, `retry` passed as another move until the command was part of the key |
| A state is written only when it is still the one that was read. A command that lost does its whole work again, and judges the transition again. One test runs two commands on one task at the same moment. | In a trial of `kanthord-2026-12` without it, 33 of 40 rounds reported "paused" for a task that ended `completed` |
| `task block` writes the execution first and the state of the task second. | An interrupted command never leaves a state that names an execution that does not exist |
| Why a task waits is computed by the function that decides whether it is ready. | Two functions give two answers |
| The pairs of Key Result 2 are one E2E test, in the story `status-pairs`, which comes after every command exists. Its cases run at the same time, each on a copy of a store that commands made. | Section 6 of `AGENTS.md` asks for one test that loops. A command takes 0.13 seconds to start, so 60 cases one after the other, each with several commands, pass the limit of 60 seconds for a test. |
| No new dependency. `yaml` and `marked` read a task file. `Temporal.Instant.from` reads a time. Own code reads a limit and walks the graph. `isDeepStrictEqual` of `node:util` compares two records. | Each was tried on the 34 task records of the store |
| Not taken from the earlier versions: a transaction for the files of one command, a command that validates the whole store, a scan for secrets, a size limit for the text of a task, a refusal of a task that no worker can take, a test of the convention of every record schema, a weekly attack on the contracts, the commands of a past execution, a second check at `project start`, a test of the pairs with states that the test writes, a check of a title as a commit subject, and a time that outlives `resume`. | The owner said no to each on 30 December 2026. Nothing in this epic reads or needs one of them. |
| Key Result 1 is decided by hand: after the last story, the assistant creates a project and its tasks from a plan file in a temporary store, starts the project, and blocks and unblocks a task, with commands only. Key Result 2 is decided by `status-pairs`, and Key Result 3 by the tests of `task-create`, `task-binding`, `task-errors`, `task-dependency` and `task-update`. | A Key Result is decided when its epic ends |
| The output of a task has `waiting` from `task-create` on, and `task-waiting` builds its function. The story that shows the tasks of a project is `project-tasks`. | `waiting` is a key of the settled object, so the first command that prints a task prints it |
| `task create` is built in six stories: `task-create` reads and stores one file, `task-binding` asks the project and git, `task-errors` reports every wrong fact, `task-waiting` adds the two options and says why a task waits, `task-files` takes several files and skips one that is stored, and `task-dependency` adds the dependencies. | `size.ts` refuses a Requirement of more than 900 words, and the first text had 1,644 |
| The project and git are asked only for a file without an error of its form. | A binding or a branch of a file that cannot be read means nothing |
| `task create` stores the new files in the order of the command line, and a dependency before the task that names it. It sorts the ids of one run and gives them out in that order. | The output has one order, and `task list` shows it. `randomUUIDv7` does not rise within one millisecond. |
| The story `task-read` lets two commands have one option, `task-block` adds an option without a value, `task-files` an argument that repeats, and `task-update` an optional argument. | `commander` refuses a flag that is added twice, and the program fails today with such an option. Each story builds what its command is the first to need. |
| `project start`, `project stop`, `project unbind`, `task discard` and `task delete` are refused while a task of the project cannot be read. | They decide from every task of the project, and a broken record is never read as absent |
| `project start` and `project stop` do not write a project that has the status already. | A second run changes only what is left to do |
| The note of `task block` is one line. | The message of an error is one line, and the note is printed with it |
| `task update` without a file and without an option is an argument that is missing. It writes `record.md` with the version of that file, and `state.json` only for `--worker` and `--available-at`. | Two updates at once never lose a change. Nothing in this epic claims a task between the check of the status and the write. |
| `task list` prints a broken task with every `--status`. | One broken record must not hide behind a filter |
| The table of the transition function has no `executing`, `reviewing` and `completed` in this epic. | The owner decided that a command that changes a task refuses such a task until the epic that makes it |
| The detail of an error can hold a number and a list of text. | `line` of a comment, `dependents` of a task and `tasks` of a binding |
| No story gets another limit than the default of 60 minutes and 3 retries. | No story is larger than the largest one that finished, which took 13.7 minutes |
| The error codes of this epic and the keys of their detail are the table below. | The owner decided that an error code and the keys of its detail are two-way |

**Error codes**

Every code of this table ends with 1. An error of a task file has `file`, the absolute path of that file, next to the keys below. The codes of epic 1 keep their meaning: `error.cli.option.missing` is now also a required option that is not given, `--project` of `task create`, `--note` of `task block` and `--task` of the execution commands, and it needs no config file for them.

| Code | When | `detail` |
|---|---|---|
| `error.task.record.unreadable` | A task file or a stored file of a task is not in its form at all, or does not exist | `file` |
| `error.task.record.invalid` | A property of a task breaks the format, also a stored dependency that cannot be found | `file`, `property` |
| `error.task.comment.inline` | A comment of a task file does not stand on a line of its own | `file`, `line`: a number |
| `error.task.criterion.unmatched` | A Criterion without a command, or a command without a Criterion | `file`, `key` |
| `error.task.binding.unknown` | The project has no binding with the name that the task file gives | `file`, `kind`, `binding` |
| `error.task.name.taken` | A task of the project, or an earlier file of the command, has the name with another content | `file`, `name` |
| `error.task.dependency.unknown` | No task has the name of a dependency | `file`, `dependency` |
| `error.task.dependency.discarded` | The dependency is `discarded` | `file`, `dependency` |
| `error.task.dependency.cyclic` | The task reaches itself through its dependencies | `file`, `dependency` |
| `error.task.dependency.ref_target_mismatch` | The dependency uses the same repository with another `ref_target` | `file`, `dependency` |
| `error.repository.branch.unknown`, `error.repository.address.unreachable`, `error.store.repository.unknown` | As in epic 1, for the branch of `ref_target` of a task file | The keys of epic 1, and `file` |
| `error.task.field.immutable` | The file of `task update` changes a part that cannot change | `file`, `property` |
| `error.task.status.not_allowed` | The transition function refuses the command for the status of the task | `task`: the id, `command`, `status` |
| `error.task.record.in_use` | `task discard` or `task delete` without `--force` for a task with dependents | `task`: the id, `dependents`: their names |
| `error.store.task.unknown` | No task has that id or name | `task` |
| `error.store.task.conflict` | A command lost 10 rounds for the state of a task | `file` |
| `error.store.task.locked` | A lock of a file of a task stays longer than one second | `file` |
| `error.store.execution.unknown` | The task has no execution with that id | `execution` |
| `error.execution.record.unreadable`, `error.execution.record.invalid` | A stored file of an execution is not in its form, or a property breaks the format | `file`, and `property` for the second |
| `error.project.field.immutable` | The file of `project update` has another name | `file`, `property` |
| `error.project.binding.unknown` | `project unbind` names a binding that the project does not have | `kind`, `binding` |
| `error.project.binding.in_use` | `project unbind` names a binding that an unfinished task uses | `kind`, `binding`, `tasks`: their names |

## Not verified by a task

- Whether a test proves its task. The assistant reads the tests in each pull request.
- The text that a command prints without `--json`. Only the JSON output is a contract.
- A command with `--force` that is interrupted in the middle. No test can stop a command there.
- A command that loses 10 rounds against other writers, and a lock that a killed command left. The store tests of epic 1 cover the lock.
- Whether `src/store/store.ts` is the text that the owner settled. The assistant compares it with the Requirement of `store-task` in the pull request.
- A task that becomes `available` because its dependencies are `completed`, and a command that changes a task that is `executing`, `reviewing` or `completed`. No command of this epic makes such a task.
- An outcome and evidence in the output of an execution. No command of this epic writes them.
- An execution that `task block` wrote before it lost a round and was refused. It stays without a task that names it.
- A status that changes between the check of `task update` and its write of `record.md`, and a `task create` that names a binding in the instant in which `project unbind` removes it. The store has no write over two records.
- Two `task create` commands that store the same name in one project in the same instant. Both can pass, as two `project create` commands can, and epic 8 has the open entry for both.
- A `project start` and a `project stop` of one project at the same moment. They can leave an `available` task in a `stopped` project, and a second `project stop` repairs it.
- That `task create` asks git once for each address and branch, and not once for each file.
- The 34 task records and the 34 executions that the scripts wrote. The assistant runs `task list` and `execution list` on the store of the owner once, after the stories `task-read` and `execution-read`.

## By hand

| Who | What | When |
|---|---|---|
| Assistant | The project `task` with `project create` and `project bind`, and its task records with `create.ts` and `check.ts` of today. The input file names no limit. | After the approval |
| Assistant | `task list` on the store of the owner, and `execution list` for one task of each project | After `task-read` and `execution-read` |
| Assistant | `project update` on the project `project`, with the new text of its Key Result 2, and the same text in `.agents/plan/1-project.md` | After `project-update` |
| Assistant | Key Result 1 in a temporary store | After the last story |

## Contracts

- `docs/reference/entities/task.md`: `dc8e531e490ce893f5ba117202dfe48e3d80855b4c6317b0b70e226d94a39ce2`
- `docs/reference/store.md`: `cd6a58a8e8ef889fa09a33795992f60cce5cd6f21b024edcf96170bf4baf5513`

## Stories

They run one at a time, in this order. Every story ends with: "Follow `AGENTS.md`. Your last message lists every two-way decision that you took, also each error code and each key of a detail that this story does not name."

### store-task

- title: add tasks and executions to the store
- goal: `create`
- type: feat
- dependencies: []

#### Requirement

**Today:** `src/store/store.ts` has the interface of the store with the kinds `repository` and `project` and four methods. `FileStore` in `src/store/file-store.ts` implements it. `src/store/contract.test.ts` compares `store.ts` with the code block of "The interface" in `docs/reference/store.md`, character for character, and locates the `state.json` of a repository. Five places call `list` with a kind: `src/repository/get.ts`, `src/repository/list.ts`, `src/project/create.ts`, `src/project/get.ts` and `src/project/list.ts`. So does `src/store/get.test.ts`. No code reads or writes below `project/<id>/task/`.

**Build:** the store for tasks and executions. The owner settled the interface below. Add no name to it and change none.

1. **`src/store/store.ts`** is this text, character for character, and nothing else:

```ts
import { z } from "zod";

export const fileList = ["record", "state"] as const;
export const absent = "absent";
export const notFound = "not_found";
export const upsertResultList = ["written", "conflict", "locked"] as const;
export const deleteResultList = ["deleted", "conflict", "locked"] as const;

const keySchema = z.string().min(1);

export const collectionSchema = z.discriminatedUnion("kind", [
	z.strictObject({ kind: z.enum(["repository", "project"]) }),
	z.strictObject({ kind: z.enum(["task", "execution"]), parent: keySchema }),
]);
export const recordFileSchema = z.discriminatedUnion("kind", [
	z.strictObject({
		kind: z.literal("repository"),
		key: keySchema,
		file: z.literal("record"),
	}),
	z.strictObject({
		kind: z.enum(["project", "task", "execution"]),
		key: keySchema,
		file: z.enum(fileList),
	}),
]);
export const stateFileSchema = z.strictObject({
	kind: z.literal("task"),
	key: keySchema,
	file: z.literal("state"),
});
export const upsertParamsSchema = z.strictObject({
	ifVersion: z.string().min(1),
});
export const deleteParamsSchema = z.strictObject({
	ifVersion: z.string().min(1),
});

export type Collection = z.infer<typeof collectionSchema>;
export type RecordFile = z.infer<typeof recordFileSchema>;
export type StateFile = z.infer<typeof stateFileSchema>;
export type UpsertParams = z.infer<typeof upsertParamsSchema>;
export type DeleteParams = z.infer<typeof deleteParamsSchema>;
export type Found = { text: string; version: string };
export type GetResult = Found | typeof notFound;
export type UpsertResult = (typeof upsertResultList)[number];
export type DeleteResult = (typeof deleteResultList)[number];

export interface Store {
	list(collection: Collection): Promise<string[]>;
	get(recordFile: RecordFile): Promise<GetResult>;
	upsert(
		recordFile: RecordFile,
		text: string,
		params: UpsertParams,
	): Promise<UpsertResult>;
	delete(stateFile: StateFile, params: DeleteParams): Promise<DeleteResult>;
	locate(recordFile: RecordFile): string;
}
```

2. **The keys.** The key of a task is `<project id>/<task id>`, and the key of an execution is `<project id>/<task id>/<execution id>`. The `parent` of a collection of tasks is the id of the project, and the `parent` of a collection of executions is the key of the task.

3. **`FileStore`** does this:

| Call | Does | Result |
|---|---|---|
| `list` of `{ kind: "repository" }` and of `{ kind: "project" }` | What `list` does today for that kind | The same keys as today |
| `list` of `{ kind: "task", parent }` | Reads `project/<project id>/task/` | The key `<project id>/<task id>` of each folder that has a `record.md`, sorted by code unit. An empty list when the folder does not exist. |
| `list` of `{ kind: "execution", parent }` | Reads `project/<project id>/task/<task id>/execution/` | The key `<project id>/<task id>/<execution id>` of each folder that has a `record.md`, sorted. An empty list when the folder does not exist. |
| `get`, `upsert` and `locate` of a task | Use `project/<project id>/task/<task id>/record.md` and `state.json` | As today |
| `get`, `upsert` and `locate` of an execution | Use `project/<project id>/task/<task id>/execution/<execution id>/record.md` and `state.json` | As today |
| `delete` | Takes the lock `state.json.lock` of the task, as `upsert` with a version does, and waits up to one second for it. Reads `state.json` and compares its version with `ifVersion`. When it is the same, it removes the folder of the task with everything below it. | `"deleted"`. `"conflict"` when the version is another one, when the file does not exist, and for `ifVersion` `"absent"`: then it removes its lock and changes nothing else. `"locked"` when the lock stays longer than one second: then it changes nothing. |

- **A key with a wrong number of parts** for its kind, and a key or a parent with a part that is empty, `.` or `..`, is a wrong parameter: the method throws and touches nothing. So does a call that the types refuse: a collection of tasks without a parent, a collection of projects with one, the `state` of a repository, and a `delete` of anything but the state file of a task.
- **Validate** each parameter with `zod`, as the check `inputs` asks.

4. **The callers.** The five places that call `list` give it a collection, such as `{ kind: "project" }`. Nothing else in `src/repository/` and `src/project/` changes.

5. **The document.** Change `docs/reference/store.md` in the same change.
   - The code block of "The interface" is the text of item 1.
   - The tree at the top has these four lines in place of `project/<id>/task/<id>/...`: `project/<id>/task/<id>/record.md`, `project/<id>/task/<id>/state.json`, `project/<id>/task/<id>/execution/<id>/record.md` and `project/<id>/task/<id>/execution/<id>/state.json`.
   - The story `store-delete` writes the rest of the document.

**Tests:** unit tests in `src/store/`, one file for each Criterion. Add each file to `checks/test-place.json` with the reason "the store operations, which no command reaches one by one". Each test makes its store with `open` in a folder of `mkdtemp` and removes the folder. A test uses no sleep and no timer. The types refuse a wrong call, so the test of one gets its value from `JSON.parse`.

**This story repairs:** `src/store/contract.test.ts`, which no longer locates the `state.json` of a repository, and `src/store/get.test.ts`, which gives `list` a collection.

**Not in this story:** a `delete` that runs at the same moment as another call for the same task, which is the next story. A command, the format of a task, and an error code.

**You may decide:** every name that is not exported.

#### Criterion

- **nested**: `list` gives the sorted keys of the tasks of a project and of the executions of a task, skips a folder without a `record.md` and a file, and gives an empty list for a parent that does not exist. `upsert` with `"absent"` and `get` write and read both files of a task and of an execution, and `locate` gives their paths below `project/<project id>/task/`. → `node --test src/store/nested.test.ts`
- **wrong-call**: A collection of tasks without a parent, a collection of projects with a parent, the `state` of a repository, a `delete` of the state of a project, a task key with one part and a task key with the part `..` each make the method throw, and no file or folder is created or removed. → `node --test src/store/wrong-call.test.ts`
- **delete**: `delete` with the version that `get` gave gives `"deleted"` and removes the folder of the task with its two executions. After it, `list` does not give the key and `get` gives `"not_found"`. With an older version, with `"absent"` and for a task that does not exist it gives `"conflict"`, and every file is as before. While `state.json.lock` exists it gives `"locked"`, and every file and the lock are as before. → `node --test src/store/delete.test.ts`

### store-delete

- title: let a delete and a write of one task run at the same moment
- goal: `create`
- type: fix
- dependencies: [store-task]

#### Requirement

**Today:** `delete` of `FileStore` takes the lock of `state.json`, compares the version, and removes the folder of the task in place. `upsert` with a version writes a temporary file into that folder before it takes the lock. So a `delete` and an `upsert` of one task that run at the same moment can throw. In a trial of 400 rounds with one `delete` against 10 `upsert` calls, the `delete` threw `ENOTEMPTY` in 15 rounds and left the folder, and an `upsert` threw `EINVAL` in 8. A call that waits for the lock of a folder that is gone throws `ENOENT`. `docs/reference/store.md` has the new interface in its code block and the four files of a task in its tree, and its text does not describe `delete`, a collection or the key of a task.

**Build:** a `delete` that no other call of the same task can break.

1. **The order.** After it compared the version, `delete` removes `record.md` first, so that the folder is no record from that instant. Then it gives the folder of the task a name next to it that ends with `.tmp`, in one step, and removes that folder with everything below it: `state.json`, the lock and every execution. From the rename on, every path of the task gives `ENOENT`.
2. **A record that is deleted while a call waits or starts** gives that call `"conflict"`, never an exception. This holds for `delete` and for `upsert` with a version: `ENOENT` at any step of such a call is `"conflict"`.
3. **A folder whose name ends with `.tmp`** is never a record: `list` does not give it.
4. **The document.** In `docs/reference/store.md`:
   - The table of values gets a row for the collection of the tasks of a project, for the `recordFile` of a task, for the `recordFile` of an execution and for the `stateFile` of a task, each with a whole value.
   - "A key" names the four forms of a key, and says that a repository has no `state.json`.
   - The table of the methods says that `list` gives the key of each record of a collection, and gets a row for `delete` with its three results.
   - A new part "Deleting" follows "Writing", as a heading of level 2. It says: `delete` removes a task with everything below it, and only if its `state.json` still has the version that the command names. It has a table of `ifVersion`, what the store has, and the result, as "Writing" has. After `"deleted"`, `list` no longer gives the key, and `get` gives `"not_found"` for the files of the task and of its executions. There is no delete without `ifVersion`, so no command removes a task that changed after the command read it. Only a task can be deleted.
   - "The lock file" says that `delete` takes the same lock, and that the file store removes `record.md` first and then renames the folder, so an interrupted delete leaves a folder that is no record.
   - Below the table of `open` and `load`: "`load` never reads the store. It reads the disk of the machine where the command runs, with every kind of store."

**Tests:** a unit test in `src/store/`, named in `checks/test-place.json` with the reason of the other store tests. It uses no sleep and no timer.

**Not in this story:** a store that is not on a disk, and recovery from a `delete` that was interrupted.

**You may decide:** the name of the folder that is removed.

#### Criterion

- **delete-race**: Of 10 `delete` calls with the same version that start together, exactly one gives `"deleted"`, the others give `"conflict"`, and none throws. In each of 100 rounds with a new task, one `delete` and 10 `upsert` calls with the same version start together: each gives one of its results, none throws, and when the `delete` gave `"deleted"`, the folder is gone and `list` does not give the key. → `node --test src/store/delete-race.test.ts`

### task-create

- title: add a task from a Markdown file
- goal: `create`
- type: feat
- dependencies: [store-delete]

#### Requirement

**Today:** `kanthord` has no command for a task. The store reads and writes the two files of a task under the key `<project id>/<task id>`, and nothing calls it for one. `project create <file>` reads a file with `load` of `src/store/`, its frontmatter with `splitFrontmatter` of `src/frontmatter.ts`, which refuses a key that comes twice, and its body with `marked` in `src/project/body.ts`. Every option of a command has a value, and `error.cli.option.missing` is found only by `project bind`, after it read the store. `docs/reference/entities/task.md` describes the task file, `state.json` and the JSON object of a task under "Output". `createBindable` of `e2e/support/bind.ts` gives a test a store with the repository `local/api`, which has the branch `main`, and the project `account-recovery`.

**Build:** `task create <file> --project <project>`, in `src/task/`. This story reads one file and checks its form. The next two stories check it against the store and git, and report every wrong fact.

1. **The command line.** `<file>` is a path, as for `project create`, and a second one ends with `error.cli.argument.unexpected`. `--project` is required: without it the command ends with `error.cli.option.missing`, `option` `--project`, and 2. This comes after every other error of the command line and before the config is read. Its value is an id or a key, as for `project get`, or the command ends with `error.cli.option.invalid` and 2.
2. **The project.** No project ends with `error.store.project.unknown`, and a broken one with its error, as `project get` does, both with 1. A binding of the file that the project does not have ends with `error.task.binding.unknown` and 1: its detail has `file`, `kind`, which is `repository` or `llm`, and `binding`.
3. **The file** is `record.md` of `entities/task.md` without `id` and `project_id`. Every other property of its table is required, and the bullets below the table hold: a key, a command, an unknown property, and the body.
   - `name` is text in YAML: `name: 2026` is refused. `limits_time` is a whole number from 1 without a zero at its start, and then `m` or `h`. `limits_retry` is a whole number from 0.
   - `null` is refused, except for `ref_target`. `id` and `project_id` are unknown properties in a file.
   - A heading inside a code fence is text. `requirement` is the Markdown below its heading, without the empty lines around it, and `criterion` is a map from each key to its text.
4. **A wrong file** ends with one error and 1, and nothing is stored. `error.task.record.unreadable` with `file`, the absolute path, is a file that does not exist, cannot be read, has no frontmatter, or has YAML that cannot be read, also a key that comes twice. `error.task.record.invalid` with `file` and `property` is a property that breaks the format, such as `name`, `bindings.llm.name`, or an unknown property by its own name. For the body the property is `title`, `requirement` or `criterion`.
5. **What is stored.** The task gets the id `task_` and `crypto.randomUUIDv7()`. The command writes `state.json` first and `record.md` last, each with `upsert` and `ifVersion` `"absent"`.
   - `state.json` is the state of a task that was just created, in `entities/task.md`, with `available_at` and `updated_at` now. It has 2 spaces and a line end at its end.
   - `record.md` has every property in the order of `entities/task.md`, written with `renderFrontmatter`. `ref_target: null` of a file is stored as the `ref_base` of the repository binding of the project with that name. The body follows with an empty line before and after each heading, and one line `- **key**: text` for each Criterion in the order of the file. A stored file has no comment.
   - The command reads what it rendered with the reader of a stored task, and compares it with what it read from the file. When they differ, it ends with `error.task.record.invalid` and the property.
6. **The output** is the task as "Output" of `entities/task.md` has it. `waiting` is `[{"reason":"project_stopped"}]` for a `stopped` project and `[]` otherwise, until the story `task-waiting` builds the other reasons. It ends with 0.

**Tests:** this is a stored `record.md`, as one JSON string, so that every line end is exact. The file of a test is the same text without `id` and `project_id`, with `ref_target: null`, and with a comment on a line of its own. A test binds the repository `local/api` under the name `api` with `--ref-base main`, and the model `scripted/happy-path:high` under the name `luna`.

```json
"---\nversion: 1\nid: task_01a2a0a9-8db5-7000-8000-000000000002\nproject_id: project_01a2a0a9-8db5-7000-8000-000000000001\nname: password-reset-endpoint\nkind: coding\nlabels: {}\ndependencies: []\nbindings:\n  repository:\n    name: api\n    ref_target: main\n  llm:\n    name: luna\nlimits_time: 60m\nlimits_retry: 3\ncoding:\n  type: feat\nverification:\n  fresh-link: node --test e2e/reset-fresh.test.ts\n  used-link: node --test e2e/reset-used.test.ts\n---\n\n# Add the password reset endpoint\n\n## Requirement\n\nWhat exists now, what to build, and what must not change.\n\n## Criterion\n\n- **fresh-link**: A fresh link changes the password.\n- **used-link**: A used link is refused with 410.\n"
```

**The reference:** add one line of help for each new command and option, and write `docs/reference/command.md` again with `node checks/reference.ts --write`.

**Not in this story:** a branch that does not exist, a name that is taken, a dependency, a Criterion without its command, and a comment after a value. The command stores such a file until the next two stories refuse it. More than one file, and every command that reads a task.

**You may decide:** the text of the help, of a message and of the output without `--json`, and the files inside `src/task/`.

#### Criterion

- **created**: `task create` with the file above stores `state.json` and `record.md` under `project/<project id>/task/<task id>/`, as `pending`, and `record.md` is the text above with its own ids and `ref_target: main`. It prints the task as one JSON object with every key of "Output", with `waiting` `[{"reason":"project_stopped"}]`, and ends with 0. A heading inside a code fence of the Requirement stays text. → `node --test e2e/task-create.test.ts`
- **file**: A file that does not exist, one without frontmatter and one with a key that comes twice end with `error.task.record.unreadable`. A file with a broken property ends with `error.task.record.invalid` and that `property`: an unknown property, an `id`, a name `a--b`, a `limits_time` of `1.5h` and of `0m`, a `labels: null`, a file without `limits_retry`, a heading of level 2 with another text, a Criterion of two lines, a Criterion key that comes twice, and a missing Requirement. Each ends with 1 and stores nothing. → `node --test e2e/task-file.test.ts`
- **project**: Without `--project` the command ends with `error.cli.option.missing`, `option` `--project` and 2. A project that does not exist ends with `error.store.project.unknown` and 1. A repository binding and an LLM binding that the project does not have each end with `error.task.binding.unknown`, the `kind`, the `binding` and 1, and nothing is stored. → `node --test e2e/task-project.test.ts`

### task-binding

- title: refuse a task file that the store or git contradicts
- goal: `create`
- type: feat
- dependencies: [task-create]

#### Requirement

**Today:** `task create <file> --project <project>` checks the form of a task file and stores it. It refuses a binding that the project does not have, and looks at nothing else of the project or of git: a file with a branch that the repository does not have, with a name that another task has, or with a dependency is stored. A Criterion without a command is stored too. `findBranch` of `src/git/reach.ts` asks git whether a branch exists, and gives `found`, `absent` or `unreachable`. "Checks" and "`task create`" in `docs/reference/entities/task.md` have the rules.

**Build:** the checks of `task create` that need more than the form of the file. Each ends with its error and 1, and nothing is stored. Each error has `file`, the absolute path of the task file.

| Code | When | Other keys of `detail` |
|---|---|---|
| `error.task.criterion.unmatched` | A Criterion has no command under its key, or a command has no Criterion | `key` |
| `error.store.repository.unknown` | The repository of the binding has no record | `repository` |
| `error.repository.branch.unknown` | `findBranch` gives `absent` for the `ref_target`, at the address of the repository of the binding. For `ref_target: null` it is the `ref_base` of the binding. | `repository`, `branch` |
| `error.repository.address.unreachable` | `findBranch` gives `unreachable` | `address` |
| `error.task.name.taken` | A task of the project has the name. A task holds its name when its `record.md` can be read, also when its `state.json` is broken. A task whose `record.md` cannot be read is skipped. | `name` |
| `error.task.dependency.unknown` | The file has a dependency, also when a task with that name exists. The story `task-dependency` builds the rules of a dependency. | `dependency` |

- **The order.** The command reports the first of these that it finds, in the order of the table, after the errors of the form.
- **A repository record that cannot be read** ends the command with the error of that record, as a broken project does. Its `file` is the path of that record.
- **The branch that is stored** as `ref_target` is the one that git found.

**Not in this story:** every wrong fact at once, which is the next story. A task with the same content as a stored one, which is refused as a name that is taken until the story `task-files`.

**You may decide:** the text of a message.

#### Criterion

- **criterion**: A Criterion without a command and a command without a Criterion each end with `error.task.criterion.unmatched`, the `file`, the `key` and 1, and nothing is stored. → `node --test e2e/task-criterion.test.ts`
- **branch**: A `ref_target` that the repository does not have ends with `error.repository.branch.unknown`, a repository whose folder is gone with `error.repository.address.unreachable`, and a binding whose repository record was removed by hand with `error.store.repository.unknown`. Each ends with 1 and stores nothing. A `ref_target` of a second branch of the repository is stored. → `node --test e2e/task-branch.test.ts`
- **name**: A second file with the same name and another title ends with `error.task.name.taken`, the `name` and 1. A file with a dependency that no task has ends with `error.task.dependency.unknown`, the `dependency` and 1. Neither is stored. → `node --test e2e/task-name.test.ts`

### task-errors

- title: report every wrong fact of a task file at once
- goal: `create`
- type: feat
- dependencies: [task-binding]

#### Requirement

**Today:** `task create` ends with the first wrong fact of a task file that it finds: an error of the form, or one of the checks against the project and git. A command reports one error: `report` of `src/command.ts` prints one line, and the `detail` of a `Failure` in `src/error.ts` is a map of text to text. A comment in the frontmatter is read as YAML reads it: `a: node --test x #12` loses `#12`, and nothing refuses it. The help text says under "Errors" that an error is one line on stderr, and `e2e/help-text.test.ts` tests that. `docs/reference/entities/task.md` says that a comment stands on a line of its own.

**Build:**

1. **Every wrong fact of the file is one error,** and the command reports all of them.
   - `error.task.record.unreadable` is the only error of its file.
   - `error.task.record.invalid` comes once for each property that breaks the format.
   - `error.task.criterion.unmatched` comes once for each key. The keys are compared only when `verification` and the Criterion list are both valid.
   - The project and git are asked only for a file without an error of its form, which are these three and the comment of item 2: then each wrong binding, the branch, the name and each dependency is one error.
2. **A comment that does not stand on a line of its own** is one error `error.task.comment.inline`, with `file` and `line`, the number of the line in the file, as a number. The token list of `yaml`, from its `Parser`, has each comment with its place. A comment with anything but spaces before it on its line is refused. `a: node x#12` and `a: "node x #12"` have no comment. It is an error of the form, next to the others.
3. **Several errors.** The command prints one line for each error on stderr, and with `--json` one JSON object with `code`, `message` and `detail` on each line. It ends with 1 and stores nothing. Every other command still prints one error.
4. **The detail of an error** can hold a number and a list of text.
5. **The help text** says under "Errors" that an error is one line, and that a command can print more than one. `e2e/help-text.test.ts` still passes.

**The reference:** write `docs/reference/command.md` again with `node checks/reference.ts --write`.

**Not in this story:** more than one file.

**You may decide:** the text of the help and of a message, and the order of the errors of one file.

#### Criterion

- **comment**: A comment on a line of its own is accepted and is not stored. A comment after a value, and one after a key without a value, end with `error.task.comment.inline`, the `file`, the `line` and 1. The commands `node x#12` and `"node x #12"` are stored whole. → `node --test e2e/task-comment.test.ts`
- **errors**: A file with a wrong `name`, a wrong `limits_time`, a comment after a value and a Criterion without a command prints four lines on stderr, each one JSON object with its code and the `file`, and ends with 1. Without `--json` it prints four lines. A file with two bindings that the project does not have prints two lines. Nothing is stored. → `node --test e2e/task-errors.test.ts`

### task-waiting

- title: say why a task waits, and set its worker and its time
- goal: `show`
- type: feat
- dependencies: [task-errors]

#### Requirement

**Today:** `task create` stores a task with `worker_id` `null` and `available_at` now, and has no option for either. Its output has `waiting`, which is `[{"reason":"project_stopped"}]` for a `stopped` project and `[]` otherwise. No code decides whether a task is ready. "Status" in `docs/reference/entities/task.md` has the three conditions of a task that is ready, "Output" has the three reasons of `waiting`, and "What each change writes" says what `--worker` and `--available-at` take.

**Build:**

1. **One function decides whether a task is ready.** It gets the state of the task, the status of its project, the status of each dependency and the time now, and gives one item for each condition that does not hold:
   - `{"reason":"project_stopped"}`
   - `{"reason":"dependency_unfinished","dependency":<name>,"status":<status>}`, for each dependency that is not `completed`
   - `{"reason":"available_at_ahead","available_at":<milliseconds>}`
   - A task is ready when the list is empty. For a task that is not `pending` the list is empty.
2. **`waiting`** in the output of a task is the list of this function. No task has a dependency before the story `task-dependency`.
3. **`task create --worker <name>`** sets `worker_id`. The name is a key, or the command ends with `error.cli.option.invalid`, `option` `--worker`, and 2.
4. **`task create --available-at <time>`** sets `available_at` to that time in milliseconds. A time has its offset, and `Temporal.Instant.from` reads it, such as `2026-12-31T08:00:00Z` and `2026-12-31T15:00:00+07:00`. A value that it refuses, such as `2026-12-31`, `2026-12-31 08:00` and `tomorrow`, ends with `error.cli.option.invalid`, `option` `--available-at`, and 2.

**The reference:** add one line of help for each new option, and write `docs/reference/command.md` again with `node checks/reference.ts --write`.

**Not in this story:** a dependency in `waiting`, and a project that is `started`: no command starts one yet. A test uses no sleep, so it gives a time that is one year ahead.

**You may decide:** the text of a message and the output without `--json`.

#### Criterion

- **waiting**: A task that was created with `--available-at` one year ahead has that time as `available_at`, and its `waiting` has `project_stopped` and `available_at_ahead` with that time. A task without the option has only `project_stopped`. → `node --test e2e/task-waiting.test.ts`
- **option**: `--worker homelab` sets `worker_id`. `--worker Home`, `--available-at 2026-12-31`, `--available-at "2026-12-31 08:00"` and `--available-at tomorrow` end with `error.cli.option.invalid`, their `option` and 2, and nothing is stored. → `node --test e2e/task-option.test.ts`

### task-read

- title: list the tasks and show one
- goal: `show`
- type: feat
- dependencies: [task-waiting]

#### Requirement

**Today:** `task create <file> --project <project>` stores a task as `pending` and prints it as one JSON object, with `waiting` from the one function that decides whether a task is ready. It reads a stored `record.md` only to find a name that is taken and to compare what it rendered. No command reads a task that exists, and nothing reads the `state.json` of one. `--project` is an option of `task create` alone. `src/command-line.ts` adds every option of every command to one parser, and `commander` throws when a flag is added twice, so an option that two commands have ends every command with `error.cli.internal.unexpected`. `project list` prints a broken project as a line with `error`.

**Build:** `task list [--project <project>] [--status <status>]` and `task get <task>`.

1. **An option that two commands have.** `--project` is an option of `task create` and of `task list`. Each command checks it with its own rule: it is required for `task create` and optional for `task list`. On a command that does not have it, it stays `error.cli.option.unknown`.
2. **A task is read strictly.** `record.md` has every property of `entities/task.md`, with `id` and `project_id`, and its `ref_target` is a branch. Its `id` is the name of its folder, and its `project_id` is the id of its project. The body is read as `task create` reads it. `state.json` has exactly the seven properties of `entities/task.md`: `status` is one of the eight statuses, `worker_id` is a key or `null`, `execution_id` is `execution_<uuidv7>` or `null`, and the four others are numbers.
3. **A broken task.** A folder without `record.md` is no task. A `record.md` without frontmatter or with YAML that cannot be read, a `state.json` that is missing and one that is not a JSON object give `error.task.record.unreadable` with `file`, the absolute path of that file. A property that breaks the format gives `error.task.record.invalid` with `file` and `property`. For `state.json` the property is its name, such as `worker_id`. When `state.json` is missing, the command reads `record.md` again: when that is gone too, another command deleted the task, and it does not exist.
4. **`task get <task>`.** The argument is the id of a task, `task_<uuidv7>`, or `<project>/<name>`, where the project is an id or a key and the name is a key. Another form, such as `task_nope`, `api` and `a/b/c`, ends with `error.cli.argument.invalid`, `argument` `task`, and 2.
   - By its id, the command looks in every project. By its name, it reads the tasks of that project and skips a broken one.
   - No project for `<project>/<name>` ends with `error.store.project.unknown`. No task ends with `error.store.task.unknown`, `task` the argument as it was given. Both end with 1.
   - A broken task that was asked for by its id ends with its error and 1. A task whose project cannot be read ends with the error of the project and 1.
   - A valid task is printed as the object of "Output" in `entities/task.md`, with `waiting` computed now. It ends with 0.
5. **`task list`** prints one JSON object for each task on its own line, sorted by the id of the project and then by the id of the task, and nothing when there is no task. It ends with 0.
   - `--project` keeps the tasks of one project. No such project ends with `error.store.project.unknown`, and a project that cannot be read with its error, both with 1.
   - `--status` takes one of the eight statuses and keeps the tasks that have it. Another word ends with `error.cli.option.invalid` and 2.
   - A broken task is one line `{"error": {...}}`, with every `--status`. Without `--project`, a project that cannot be read is one such line with its error, and its tasks are not read.

**Tests:** a test writes a broken task by changing a file of a task that `task create` stored.

**The reference:** add one line of help for each new command and option, and write `docs/reference/command.md` again with `node checks/reference.ts --write`.

**Not in this story:** a task in the output of `project get` and `project list`, and a command that changes a task.

**You may decide:** the text of a message and the output without `--json`.

#### Criterion

- **read**: `task get` finds a task by its id, by `<project name>/<name>` and by `<project id>/<name>`, and prints the JSON object that `task create` printed. `task list` prints the tasks of two projects, sorted by project and then by id, and nothing for a store without a task. → `node --test e2e/task-read.test.ts`
- **filter**: `task list --project` prints only the tasks of that project. `--status pending` prints every task that was created, and `--status paused` prints nothing. `--status done` ends with `error.cli.option.invalid` and 2, `--project` with a project that does not exist with `error.store.project.unknown` and 1, and `--status` on `task create` with `error.cli.option.unknown` and 2. → `node --test e2e/task-filter.test.ts`
- **broken**: A task with a wrong property in `record.md`, one with a `project_id` of another project, one without `state.json`, one with a `state.json` that is not JSON and one with an unknown property in `state.json` are each one line with `error`, their code and their detail in `task list`, next to a valid task, also with `--status pending`, and the command ends with 0. `task get` by the id of each ends with that error and 1. A folder without `record.md` is not listed. `task get` by the name of the valid one still finds it. → `node --test e2e/task-broken.test.ts`
- **unknown**: An id and a name without a task end with `error.store.task.unknown`, the `task` as it was given, and 1. A name in a project that does not exist ends with `error.store.project.unknown` and 1. A missing argument and the arguments `task_nope`, `api` and `a/b/c` end with their code and 2. → `node --test e2e/task-unknown.test.ts`

### task-files

- title: create several tasks in one command, and skip one that is stored
- goal: `create`
- type: feat
- dependencies: [task-read]

#### Requirement

**Today:** `task create <file> --project <project>` takes one file and reports every wrong fact of it. It refuses a name that the project has with `error.task.name.taken`, also when the stored task has the same content, and a file with a dependency with `error.task.dependency.unknown`. Every argument of a command comes once. `task get` and `task list` read a stored task strictly. `crypto.randomUUIDv7()` does not rise within one millisecond: of 2,000 ids that one process made, the list was not sorted. "`task create`" in `docs/reference/entities/task.md` has the rules.

**Build:** `task create <file>... --project <project>`.

1. **One or more files.** The argument `<file>` can repeat, which is new for the list of the commands. The help shows it as `<file>...`. The shell lists the files of a folder: `task create plan/*.md --project <project>`.
2. **Every file is checked before one is stored.** The command prints every error of every file, each with its `file`, ends with 1 and stores nothing, also not a file without an error.
3. **A name.** Two files of the command with the same name give `error.task.name.taken` for the later one. For a name that the project has, the command compares the content:
   - The same content: the file is not new. The command prints the stored task and does nothing else with the file: its bindings, its branch and its dependencies are not checked, and nothing is written. No status decides this.
   - Another content: `error.task.name.taken`.
4. **The content** is the record that the file gives, together with `title`, `requirement` and `criterion`. Compare it with what the reader of a stored task gives for the same properties, with `isDeepStrictEqual` of `node:util`. The text of the two files is not compared: a comment and the order of the keys change nothing.
   - `ref_target: null` of a file is compared as the stored branch, so a later change of `ref_base` does not make the file another one.
   - `id`, `project_id` and the state are no content. `--worker` and `--available-at` are no content, and they do not change a task that is not new.
   - A stored task holds its name and its content when its `record.md` can be read, also when its `state.json` is broken. A file whose name is stored with a task that cannot be read ends the command with the error of that task and 1, and nothing is stored.
5. **The order.** The command stores the new files in the order of the command line. It makes one id for each, sorts the ids, and gives them out in that order, so `task list` shows the same order.
6. **git** is asked once for each address and branch of the command, not once for each file.
7. **The output** is one JSON object for each file, in the order of the command line. A file that is not new prints the stored task at its place. The command ends with 0.

**The reference:** add one line of help for each new command and option, and write `docs/reference/command.md` again with `node checks/reference.ts --write`.

**Not in this story:** a dependency, which the next story builds: a file with one is still refused. A transaction for the files of one command.

**You may decide:** the text of a message and the output without `--json`.

#### Criterion

- **files**: `task create` with ten files stores ten tasks and prints them in the order of the command line. Their ids rise in that order, and `task list` prints the same order. → `node --test e2e/task-files.test.ts`
- **refused**: A command with two wrong files and one valid file prints one line for each error, each with the `file` of its own file, ends with 1 and stores nothing. Two files with the same name end with `error.task.name.taken` for the second one. → `node --test e2e/task-files-refused.test.ts`
- **same**: A second run of the same command stores nothing, prints the stored tasks with their ids, leaves every file of the store byte for byte, and ends with 0. So does a run with `--worker homelab`, and a file that differs only by a comment and by the order of its keys. A run with one new file next to the stored ones stores only that one. A file whose name is stored with another Requirement ends with `error.task.name.taken` and 1, and a file whose name is stored with a broken `state.json` with the error of that task and 1. Nothing is stored. → `node --test e2e/task-same.test.ts`
- **unchanged**: After `project bind` gave the binding another `--ref-base`, a second run of a file with `ref_target: null` is still not new. After the LLM binding of a stored task was removed from `state.json` of the project by hand, a second run of its file is still not new and ends with 0. → `node --test e2e/task-unchanged.test.ts`

### task-dependency

- title: check the dependencies of a task
- goal: `create`
- type: feat
- dependencies: [task-files]

#### Requirement

**Today:** `task create <file>... --project <project>` stores several files in the order of the command line, and a file whose task is stored with the same content is not new. It refuses every file with a dependency, with `error.task.dependency.unknown`. So no task has a dependency, and `waiting` never has `dependency_unfinished`, though the one function that decides whether a task is ready can give it. "`task create`" in `docs/reference/entities/task.md` has the rules of a dependency.

**Build:**

1. **A dependency** is the name of a task of the same command, or of a task of the project whose `record.md` and `state.json` can be read. Each wrong fact is one error with `file` and `dependency`, and only a new file is checked:

| Code | When |
|---|---|
| `error.task.dependency.unknown` | No file of the command whose name can be read, and no task of the project that can be read, has the name. So a file with a wrong property still counts as a dependency, and a task with a broken `state.json` does not. |
| `error.task.dependency.discarded` | The task of the project with that name is `discarded` |
| `error.task.dependency.cyclic` | The task reaches itself through the dependencies, also when it names itself. Each file on the cycle gets one error, and its `dependency` is the name on the cycle that the file names. |
| `error.task.dependency.ref_target_mismatch` | The repository binding of the dependency has the same `repository` as the one of the task, and the `ref_target` of the dependency is another branch |

   No test of this story reaches `error.task.dependency.discarded`, because no command discards a task yet. The story `task-discard` tests it.
2. **The order.** The command goes through the files in the order of the command line. Before it stores a task, it stores each dependency of it that is a new file of the command and is not stored yet, in the order of `dependencies`. A file that is not new is printed when the command reaches it. The ids and the output follow this order. A command that was interrupted leaves no task without its dependency, and a second run stores the rest.
3. **`waiting`** gets the status of each dependency, and has `dependency_unfinished` for each one that is not `completed`.
4. **A stored task whose dependency cannot be found is invalid.** A dependency is found when a task of the project has the name and its `record.md` and its `state.json` can be read. A task that is invalid only by this rule still counts as found, so only the task that names the missing one is invalid, and not the tasks that depend on it. `task get` ends with `error.task.record.invalid`, the `file` of its `record.md`, the `property` `dependencies` and 1. `task list` prints it as a line with that error.

**Tests:** a test makes its task files from the file of `task-create`, with another `name` and with `dependencies`. For the mismatch, it binds the repository `local/api` a second time, under another name and with a second branch as `--ref-base`.

**Not in this story:** the tasks in the output of a project.

**You may decide:** the text of a message and the output without `--json`.

#### Criterion

- **order**: `task create` with three files in the order `c`, `b`, `a`, where `c` depends on `b` and `b` on `a`, stores three tasks and prints them in the order `a`, `b`, `c`, and `task list` prints the same order. The `waiting` of `b` has `dependency_unfinished` with the `dependency` `a` and the `status` `pending`. A later command with one file that depends on `c` stores it. → `node --test e2e/task-order.test.ts`
- **dependency**: A dependency that no task has ends with `error.task.dependency.unknown`. Two files that depend on each other, and a file that depends on itself, end with `error.task.dependency.cyclic` for each file. A dependency with the same repository and another `ref_target` ends with `error.task.dependency.ref_target_mismatch`. Each error has its `file` and its `dependency`, and the command ends with 1. A file that depends on a file with a wrong `limits_time` gets no error of its own, and a file that depends on a stored task with a broken `state.json` gets `error.task.dependency.unknown`. A file without an error in the same command is not stored. → `node --test e2e/task-dependency.test.ts`
- **orphan**: After the folder of a dependency was removed from the store by hand, `task get` of the task that names it ends with `error.task.record.invalid`, the `file` of its `record.md`, the `property` `dependencies` and 1, and `task list` prints it as a line with that error next to the other tasks. A task that depends on the invalid one is still valid. `task create` with the file of the dependency then stores it again, and the task that names it is valid and the project has each name once. `task create` with the file of the invalid task alone ends with the error of that task and 1. → `node --test e2e/task-orphan.test.ts`

### project-tasks

- title: show the tasks of a project
- goal: `show`
- type: feat
- dependencies: [task-dependency]

#### Requirement

**Today:** `project get`, `project list`, `project create` and `project bind` print a project as one JSON object with `version`, `id`, `name`, `title`, `objective`, `key_results` and `state`. None of them reads the folder `task/` of a project. `task list --project` reads the tasks of a project, and a broken task is a line with `error`. "Output" in `docs/reference/entities/project.md` has the key `tasks`. The check `names` refuses the word `tasks` as a key of a schema and of a type: `fieldList` in `checks/names.ts` has the plural words that a record field may have, and `tasks` is not one of them. `e2e/project-create.test.ts` and `e2e/project-epic-0.test.ts` compare the whole output of a project with a text that has no `tasks`.

**Build:** the key `tasks` in the JSON object of a project, as "Output" in `entities/project.md` says.

1. **`tasks`** is a list with one item for each task of the project, sorted by the id of the task. An item has four keys: `id`, `name`, `status` and `dependencies`, the list of names of the record.
2. **A task that cannot be read** is the item `{"error": {"code", "message", "detail"}}`, with the error that `task list` prints for it. The project is still printed, and the command ends as it does without that task.
3. **Every command that prints a project** prints the key: `project get`, `project list`, `project create` and `project bind`. A project without a task has `"tasks": []`. The project stores nothing for this key.
4. **The check `names`.** Add `tasks` to `fieldList` in `checks/names.ts`. The owner approved this change of the check on 30 December 2026. The list holds for every name, so `const tasks` passes the check afterwards, as `const results` does today.

**This story repairs:** `e2e/project-create.test.ts` and `e2e/project-epic-0.test.ts`, which expect `"tasks": []` at the end of the object. `e2e/names.test.ts`, where three tests use `tasks` as the plural word that is refused: they take another plural word, such as `items`. `e2e/project-broken.test.ts`, where the title "edge: does not read the tasks of a project" becomes false: the test gets a title and a case that hold.

**Not in this story:** the number of tasks in each status, which only the text output has, and a change of `task list`.

**You may decide:** the text of the output without `--json`.

#### Criterion

- **tasks**: `project get` and `project list` print `tasks` with the `id`, the `name`, the `status` and the `dependencies` of each of three tasks, sorted by id. A project without a task has `"tasks": []`, also in the output of `project create` and of `project bind`. → `node --test e2e/project-tasks.test.ts`
- **broken**: A task with a wrong property is the item `{"error": {...}}` with its code and its detail, next to the items of the valid tasks, and `project get` ends with 0. → `node --test e2e/project-tasks-broken.test.ts`

### task-transition

- title: pause and resume a task through one transition function
- goal: `status`
- type: feat
- dependencies: [project-tasks]

#### Requirement

**Today:** a task is `pending` from `task create`, which writes its first state itself. No command changes the state of a task, and no code decides which change is allowed. `project bind` changes `state.json` of a project with `get` and `upsert` with a version, in up to 10 rounds, and ends with `error.store.project.conflict` or `error.store.project.locked`. "Which command is allowed in which status" and "What each change writes" in `docs/reference/entities/task.md` have the rules. Section 7 of `AGENTS.md` says that every state change goes through the one transition function.

**Build:** the transition function, and `task pause <task>` and `task resume <task>`.

1. **One function,** in `src/task/`, decides for a command and the state of a task: the next state, or a refusal. It is the only code that makes a state of a task. It has the whole table of this epic from this story on, keyed by the command, and no later story adds a row:

| Command | From | To | Other properties |
|---|---|---|---|
| `create` | no state | `pending` | The start values, with `worker_id` and `available_at` when they are given |
| `start` | `pending`, when the task is ready | `available` | none |
| `stop` | `available` | `pending` | none |
| `pause` | `pending`, `available` | `paused` | none |
| `resume` | `paused` | `pending` | `available_at` now |
| `block` | `pending`, `available` | `blocked` | `execution_id`, the id of the new execution |
| `unblock` | `blocked` | `pending` | `used_time` 0, `used_retry` 0, `available_at` now. With `--fresh` also `worker_id` `null`. |
| `discard` | `pending`, `available`, `paused`, `blocked` | `discarded` | none |
| `update` | `pending`, `paused`, `blocked` | the same | `worker_id` and `available_at`, when they are given |
| `delete` | `pending`, `available`, `paused`, `blocked`, `discarded` | no state | none |

   - Every row that gives a state sets `updated_at`. A property that is not named keeps its value.
   - Every other pair is refused. So a task that is `executing`, `reviewing` or `completed` is refused by every row: the epic that makes such a task adds it to the rows that `entities/task.md` names.
   - "Ready" is the answer of the one function that also gives `waiting`.
2. **`task create`** gets its first state from the row `create`.
3. **A command changes a task** in these steps: it reads `state.json` with `get`, asks the function, and writes the next state with `upsert` and the version that `get` gave.
   - After `"conflict"` it does its whole work again from the read, and asks the function again. After 10 conflicts it ends with `error.store.task.conflict`, `file` the path of `state.json`, and 1.
   - After `"locked"` it ends with `error.store.task.locked`, `file` the path of `state.json` from `locate`, and 1.
4. **The refusals of a task command come in one order:** the errors of the command line, the config, the store that cannot be read, a project or a task that does not exist, a task that is broken, a status that is not allowed, and then what only that command refuses.
5. **A status that is not allowed** ends with `error.task.status.not_allowed` and 1. Its detail has `task`, the id, `command`, such as `task pause`, and `status`, the status of the task. Nothing is written.
6. **`task pause <task>` and `task resume <task>`** take a task as `task get` does, and end with its errors for a wrong form, a task that does not exist and a broken task. They print the task as it is stored now, as "Output" of `entities/task.md` has it, and end with 0.
7. **The document.** In "Two writers" and "The lock file" of `docs/reference/store.md`, the two sentences that name `error.store.project.conflict` and `error.store.project.locked` also name `error.store.task.conflict` and `error.store.task.locked` for a task.

**Tests:** the test of the race starts 10 commands at the same moment, each as its own process, and waits for all of them. It uses no sleep and no timer.

**The reference:** add one line of help for each new command and option, and write `docs/reference/command.md` again with `node checks/reference.ts --write`.

**Not in this story:** the commands of the other rows. `error.store.task.conflict` has no test, because no test can make a command lose 10 rounds.

**You may decide:** the parameters and the result of the transition function, the text of a message, and the output without `--json`.

#### Criterion

- **pause**: `task pause` moves a `pending` task to `paused`, sets `updated_at`, keeps every other property, and prints the task with an empty `waiting`. `task resume` moves it to `pending` and sets `available_at` to now, and `waiting` has `project_stopped` again. Both end with 0. → `node --test e2e/task-pause.test.ts`
- **refused**: A second `task pause`, and `task resume` for a `pending` task, end with `error.task.status.not_allowed`, the `task`, the `command`, the `status` and 1, and `state.json` is byte for byte as before. A task that does not exist ends with `error.store.task.unknown`, and a task with a broken `state.json` with its error, both with 1. → `node --test e2e/task-transition-refused.test.ts`
- **race**: Of 10 `task pause` commands for one task that start at the same moment, exactly one ends with 0 and nine end with `error.task.status.not_allowed`, and the task is `paused`. → `node --test e2e/task-transition-race.test.ts`
- **locked**: While `state.json.lock` of the task exists, `task pause` ends with `error.store.task.locked`, the `file` of `state.json` and 1, and `state.json` and the lock are as before. → `node --test e2e/task-transition-locked.test.ts`

### project-start

- title: start and stop a project
- goal: `start`
- type: feat
- dependencies: [task-transition]

#### Requirement

**Today:** a project is `stopped` from `project create`, and no command changes its status. The transition function has the rows `start` and `stop`, and nothing calls them. A task is ready when its project is `started`, every dependency is `completed` and `available_at` has passed: the one function that gives `waiting` decides it. `project bind` writes `state.json` of a project in rounds. "Status" in `docs/reference/entities/task.md` describes `project start` and `project stop`, and says that both can run again.

**Build:** `project start <project>` and `project stop <project>`.

1. **The project** is named as for `project get`, with its errors for a wrong form, a project that does not exist and a broken one.
2. **A task that cannot be read** refuses both commands: they end with the error of that task and 1, before anything is written.
3. **`project start`** sets the status of the project to `started` and its `updated_at`, with the rounds and the two store errors of `project bind`. Then it moves each `pending` task that is ready to `available`, through the row `start` and the steps of a task command.
4. **`project stop`** sets the status of the project to `stopped`. Then it moves each `available` task to `pending`, through the row `stop`.
5. **The project is written first and the tasks after it.** So a command that was interrupted is finished by a second run.
6. **Both can run again.** A project that has the status already is not written, and the command still moves its tasks. So `project start` on a `started` project moves each task that became ready since: one that was resumed or unblocked, and one that was created after the start.
7. **A task that the row does not allow is left as it is,** and the command does not fail: a `paused` task, a `pending` task that is not ready, and for `project stop` every task that is not `available`. After a conflict the command reads the task again and decides again.
8. **The output** is the project as it is stored now, with its `tasks`. It ends with 0.

**The reference:** add one line of help for each new command and option, and write `docs/reference/command.md` again with `node checks/reference.ts --write`.

**Not in this story:** a task that becomes `available` because its dependencies are `completed`. No command of this epic completes a task, so no test reaches it, and the function that decides it is the one of `waiting`. A worker that moves a task by itself is epic 3.

**You may decide:** the text of a message and the output without `--json`.

#### Criterion

- **started**: `project start` sets the project to `started` and moves a `pending` task without a dependency to `available`. A task with a dependency stays `pending`, and its `waiting` has only `dependency_unfinished`. A task that was created with `--available-at` one year ahead stays `pending`, with `available_at_ahead`. A `paused` task stays `paused`. The command prints the project with the new status of each task and ends with 0. `project stop` sets the project to `stopped` and the `available` task to `pending`, and leaves the `paused` task. → `node --test e2e/project-start.test.ts`
- **again**: A second `project start` leaves `state.json` of the project byte for byte, and moves a task that was paused and resumed since, and a task that was created since, to `available`. A second `project stop` changes no file. Both end with 0. → `node --test e2e/project-start-again.test.ts`
- **refused**: A project that does not exist ends with `error.store.project.unknown` and 1. With a task that has a broken `state.json`, `project start` and `project stop` end with the error of that task and 1, and the project and every task are as before. While `state.json.lock` of the project exists, it ends with `error.store.project.locked` and 1. → `node --test e2e/project-start-refused.test.ts`

### task-block

- title: block a task with a note and unblock it
- goal: `status`
- type: feat
- dependencies: [project-start]

#### Requirement

**Today:** `task pause` and `task resume` change a task through the transition function, which also has the rows `block` and `unblock`. A task is `pending`, `available` or `paused`. No code writes an execution: the store reads and writes the two files of one under the key `<project id>/<task id>/<execution id>`, and nothing calls it. Every option of a command has a value. An option without one on a command nearly works: its flag is a key of `valueByFlag` in `src/command-line.ts` without a value, and `--fresh=1` is refused as an unknown option. `docs/reference/entities/execution.md` describes the two files of an execution and "Block".

**Build:** `task block <task> --note <text>` and `task unblock <task> [--fresh]`.

1. **`--note`** is required: without it the command ends with `error.cli.option.missing`, `option` `--note`, and 2, as `--project` of `task create` does. Its value is one line that is not empty: an empty value ends with `error.cli.option.value_missing`, and a value with a line end with `error.cli.option.invalid`.
2. **`--fresh`** is an option without a value, the first one of a command. `--fresh=1` ends with `error.cli.option.unknown`, `--fresh` twice with `error.cli.option.repeated`, and `--fresh` on another command with `error.cli.option.unknown`. The help shows it without a value.
3. **`task block`** asks the transition function first, so a status that is not allowed writes nothing. Then it writes an execution without a worker, and then the state of the task.
   - The execution gets the id `execution_` and `crypto.randomUUIDv7()`. Its `state.json` is written first and its `record.md` last, each with `upsert` and `"absent"`.
   - `record.md` is the frontmatter with `id`, `task_id` and `worker_id: null`, in this order, and nothing below it.
   - `state.json` is `{"outcome": null, "error": {"code": "error.execution.block.requested", "message": <one line>, "detail": {"note": <the note>}}, "evidence": {}, "updated_at": <now>}`, with 2 spaces and a line end at its end.
   - The state of the task gets `status` `blocked` and `execution_id`, the id of the new execution. An earlier execution keeps its files.
   - After a conflict the command asks the function again and uses the execution that it wrote. When the status is no longer allowed, it ends with `error.task.status.not_allowed`, and that execution stays in the store without a task that names it.
4. **`task unblock`** moves a `blocked` task to `pending`, with `used_time` 0, `used_retry` 0 and `available_at` now. With `--fresh` it also sets `worker_id` to `null`. `execution_id` keeps its value, and no execution changes.
5. **Both** take a task as `task get` does, print it as it is stored now, and end with 0.

**The reference:** add one line of help for each new command and option, and write `docs/reference/command.md` again with `node checks/reference.ts --write`.

**Not in this story:** `task block` for a task that is `executing` or `reviewing`, where the error goes to the current execution: epic 3. A command that shows an execution: the next story. Closing a pull request and deleting a branch at `task unblock`: epic 6.

**You may decide:** the text of the message of the error, of a message and of the output without `--json`.

#### Criterion

- **blocked**: `task block` with a note moves a `pending` task to `blocked`, stores `record.md` and `state.json` of a new execution below the task, with `worker_id: null`, the code `error.execution.block.requested`, the note in its detail, no outcome and no evidence, and sets `execution_id` of the task to its id. It works for an `available` task too. `task unblock` moves the task to `pending`, sets both used limits to 0 and `available_at` to now, and keeps `worker_id` and `execution_id`. Both print the task and end with 0. → `node --test e2e/task-block.test.ts`
- **fresh**: For a task that was created with `--worker homelab` and blocked, `task unblock --fresh` sets `worker_id` to `null`, and `task unblock` without it keeps `homelab`. `--fresh=1` and `--fresh` on `task block` end with `error.cli.option.unknown`, and `--fresh` twice with `error.cli.option.repeated`, each with 2. → `node --test e2e/task-unblock-fresh.test.ts`
- **again**: A task that is blocked, unblocked and blocked again has two executions. The first keeps its note, and `execution_id` names the second. → `node --test e2e/task-block-again.test.ts`
- **refused**: `task block` without `--note` ends with `error.cli.option.missing`, with an empty note with `error.cli.option.value_missing`, and with a note of two lines with `error.cli.option.invalid`, each with 2. `task block` for a `paused` and for a `blocked` task, and `task unblock` for a `pending` task, end with `error.task.status.not_allowed` and 1, and no file of the task is added or changed. → `node --test e2e/task-block-refused.test.ts`

### execution-read

- title: list the executions of a task and show one
- goal: `execution`
- type: feat
- dependencies: [task-block]

#### Requirement

**Today:** `task block` writes an execution without a worker below its task, with its error. No command reads an execution. `--project` is the one option that two commands have. `docs/reference/entities/execution.md` describes `record.md`, `state.json`, the outcome, the error, and the JSON object of an execution under "Output".

**Build:** `execution list --task <task>` and `execution get <execution> --task <task>`.

1. **`--task`** is required for both: without it the command ends with `error.cli.option.missing`, `option` `--task`, and 2. Its value names a task as the argument of `task get` does, and another form ends with `error.cli.option.invalid`. A task that does not exist ends with `error.store.task.unknown`, and a broken task with its error, both with 1.
2. **`<execution>`** is `execution_<uuidv7>`. Another form ends with `error.cli.argument.invalid`, `argument` `execution`, and 2.
3. **An execution is read strictly,** as `entities/execution.md` describes it.
   - `record.md` is the frontmatter with exactly `id`, `task_id` and `worker_id`, and no text below it. The `id` is the name of its folder, the `task_id` is the id of its task, and `worker_id` is a key or `null`.
   - `state.json` has exactly `outcome`, `error`, `evidence` and `updated_at`. `outcome` is `null`, or the kind `pr` with `uri` and `commit`, or the kind `branch` with `uri`, `ref` and `commit`, where `commit` is text or `null`. `error` is `null`, or `code`, `message` and `detail`, an object. `evidence` is a map to `exit_code`, a number, and `output`, text. Its key has one of three forms: a key as `entities/task.md` defines it, `regression.` and such a key, or the word `setup`. `updated_at` is a number.
   - A folder without `record.md` is no execution. A file that is not in its form gives `error.execution.record.unreadable` with `file`, and a property that breaks the format gives `error.execution.record.invalid` with `file` and `property`.
4. **`execution list`** prints one JSON object for each execution of the task on its own line, sorted by id, and nothing for a task without one. A broken execution is one line `{"error": {...}}`. It ends with 0.
5. **`execution get`** prints one execution. No execution with that id below the task ends with `error.store.execution.unknown`, `execution` the id, and 1. A broken one ends with its error and 1.
6. **The object** is the one of "Output" in `entities/execution.md`: `id`, `task_id`, `worker_id`, and `state` with the stored state.

**The reference:** add one line of help for each new command and option, and write `docs/reference/command.md` again with `node checks/reference.ts --write`.

**Not in this story:** a test of an outcome and of evidence. No command of this epic writes them, so the reader is built from the document, and the assistant runs both commands on the store of the owner, which has 34 executions with an outcome and evidence. A search for an execution without its task.

**You may decide:** the text of a message and the output without `--json`.

#### Criterion

- **read**: For a task that was blocked twice, `execution list --task` prints two JSON objects sorted by id, each with `id`, `task_id`, `worker_id` `null` and `state` with its note, and `execution get` prints the second one. For a task without an execution, `execution list` prints nothing. All end with 0. → `node --test e2e/execution-read.test.ts`
- **unknown**: An id without an execution, and the id of an execution of another task, end with `error.store.execution.unknown`, the `execution` and 1. A task that does not exist ends with `error.store.task.unknown` and 1. A missing `--task` ends with `error.cli.option.missing`, and the argument `execution_nope` with `error.cli.argument.invalid`, both with 2. → `node --test e2e/execution-unknown.test.ts`
- **broken**: An execution with an unknown property in `state.json`, one with text below the frontmatter of `record.md` and one with the `task_id` of another task are each one line with `error`, their code and their detail in `execution list`, next to a valid one, and the command ends with 0. `execution get` of each ends with that error and 1. → `node --test e2e/execution-broken.test.ts`

### task-discard

- title: discard and delete a task with its dependents
- goal: `in-use`
- type: feat
- dependencies: [execution-read]

#### Requirement

**Today:** a task is `pending`, `available`, `paused` or `blocked`. The transition function has the rows `discard` and `delete`, and nothing calls them. `delete` of the store removes a task with its executions when its `state.json` has the version that the command names, and nothing calls it. `task create` refuses a dependency that is `discarded` with `error.task.dependency.discarded`, which no test reaches. `--fresh` of `task unblock` is the one option of a command without a value. "Discard and delete with dependents" in `docs/reference/entities/task.md` has the rules, and "Output" says what both commands print. The check `names` refuses the word `dependents` as a key of a schema and of a type.

**Build:** `task discard <task> [--force]` and `task delete <task> [--force]`.

1. **The dependents** of a task are the tasks of its project that name it in `dependencies`, their dependents, and so on. A task is finished when it is `completed` or `discarded`, and unfinished otherwise.
2. **Without `--force`,** `task discard` is refused while the task has an unfinished dependent, and `task delete` while it has any dependent. The command ends with `error.task.record.in_use` and 1. Its detail has `task`, the id, and `dependents`, the sorted names of the tasks that refuse it: the unfinished dependents for `task discard`, and every dependent for `task delete`. Nothing is written.
3. **With `--force`,** the command does the same to every task in that list: `task discard` to each unfinished dependent, and `task delete` to each dependent. It starts with the tasks that nothing in the list depends on and ends with the named task. So an interrupted command leaves a valid graph and can run again.
4. **Before it writes,** the command asks the transition function for every task that it will change. A status that is not allowed ends with `error.task.status.not_allowed` for that task, and nothing is written. A task of the project that cannot be read also refuses the command, with its error.
5. **`task discard`** moves each task to `discarded`, through the row `discard` and the steps of a task command.
6. **`task delete`** asks the row `delete`, and then calls `delete` of the store with the version of `state.json` that it read. After `"conflict"` it reads the task again and asks again, up to 10 times. When another command removed the task in between, this command counts it as removed. `"locked"` ends with `error.store.task.locked`.
7. **The output** is one JSON object for each task that the command changed or removed, in its order, with the named task last. For `task delete` it is the task as it was stored before. It ends with 0.
8. **`--force`** is an option without a value, as `--fresh` is.
9. **The check `names`.** Add `dependents` to `fieldList` in `checks/names.ts`. The owner approved this change of the check on 30 December 2026.

**The reference:** add one line of help for each new command and option, and write `docs/reference/command.md` again with `node checks/reference.ts --write`.

**Not in this story:** a question before a task is removed: no command asks one. A task that is `executing`, `reviewing` or `completed`, which both commands refuse until the epic that makes such a task. A command with `--force` that is interrupted, which no test can reach.

**You may decide:** the text of a message and the output without `--json`.

#### Criterion

- **discard**: `task discard` moves a task without a dependent to `discarded`, prints it and ends with 0. It works for a `pending`, an `available`, a `paused` and a `blocked` task. A second `task discard` ends with `error.task.status.not_allowed` and 1. → `node --test e2e/task-discard.test.ts`
- **dependents**: With `c` that depends on `b` and `b` on `a`, `task discard a` ends with `error.task.record.in_use`, the `task`, the `dependents` `b` and `c`, and 1, and no state changes. `task discard a --force` discards `c`, `b` and `a`, and prints them in that order. After `c` and `b` were discarded one by one, `task discard a` needs no `--force`. → `node --test e2e/task-dependents.test.ts`
- **delete**: `task delete` removes the folder of a blocked task with its execution, prints the task as it was stored, and ends with 0. After it, `task get` ends with `error.store.task.unknown`. With a dependent, also a `discarded` one, it ends with `error.task.record.in_use` and 1, and nothing is removed. `task delete a --force` removes `c`, `b` and `a`, and prints them in that order. → `node --test e2e/task-delete.test.ts`
- **discarded-dependency**: `task create` with a file that depends on a `discarded` task ends with `error.task.dependency.discarded`, the `file`, the `dependency` and 1, and stores nothing. After two tasks, of which one depends on the other, were both discarded, a second run of the command that created them skips both and ends with 0. → `node --test e2e/task-dependency-discarded.test.ts`
- **refused**: `task discard` and `task delete` for a task that does not exist end with `error.store.task.unknown` and 1. `--force=1` ends with `error.cli.option.unknown` and 2. While `state.json.lock` of the task exists, `task delete` ends with `error.store.task.locked` and 1, and the folder is as before. While another task of the project has a broken `state.json`, both commands end with the error of that task and 1. → `node --test e2e/task-discard-refused.test.ts`

### task-update

- title: update the parts of a task that can change
- goal: `update`
- type: feat
- dependencies: [task-discard]

#### Requirement

**Today:** `task create` has one checker that reads a task file and reports every wrong fact of it, and it writes a task that never changes afterwards. The transition function has the row `update`, and nothing calls it. `--worker` and `--available-at` are options of `task create` alone. Every argument of a command is required. "What can change" in `docs/reference/entities/task.md` has the rules, and "What each change writes" has the row of `update`.

**Build:** `task update <task> [<file>] [--worker <name>] [--available-at <time>]`.

1. **The command line.** `<task>` is named as for `task get`. `<file>` is optional, which is new for the list of the commands. `--worker` and `--available-at` have the rules of `task create`. A command with no file and neither option ends with `error.cli.argument.missing`, `argument` `file`, and 2.
2. **The status.** The command asks the row `update` of the transition function first: the task must be `pending`, `paused` or `blocked`.
3. **The file** is a whole task file. The checker of `task create` reads it and reports every wrong fact of it, with the same codes: the form, a comment, a Criterion without its command, a binding, the branch of `ref_target`. It does not report the name as taken. `ref_target: null` means the stored branch.
4. **A part that cannot change** must be the stored one: `version`, `name`, `kind`, `labels`, `dependencies` and `bindings`. Each property that differs is one error `error.task.field.immutable`, with `file` and `property`, next to the other errors of the file. For `bindings` the property is the one that differs, such as `bindings.llm.name`.
5. **`coding.type`** can change only until the task has an execution: a task whose `execution_id` is not `null` and a file with another type give `error.task.field.immutable` with the property `coding.type`.
6. **Several errors** print as for `task create`: one line each, the exit code 1, and nothing is written.
7. **The record.** The command writes `record.md` in the stored form, with the `id` and the `project_id` of the task, with `upsert` and the version of `record.md` that it read. After a conflict it does its work again from the read, up to 10 times, and then ends with `error.store.task.conflict`. `"locked"` ends with `error.store.task.locked`. A file with the same content as the stored task writes nothing.
8. **The state.** With `--worker` or `--available-at`, the command changes `worker_id` or `available_at` through the row `update` and the steps of a task command, after the record. Without them `state.json` does not change.
9. **The output** is the task as it is stored now. It ends with 0.

**The reference:** add one line of help for each new command and option, and write `docs/reference/command.md` again with `node checks/reference.ts --write`.

**Not in this story:** `task limit`, which is epic 4. A status that changes between the check and the write of `record.md`: nothing in this epic claims a task, and epic 3 looks at it with the claim.

**You may decide:** the text of a message and the output without `--json`.

#### Criterion

- **updated**: `task update` with a file that has another title, Requirement, Criterion with its command, `limits_time`, `limits_retry` and `coding.type` replaces `record.md` in the stored form and keeps `id` and `project_id`. `state.json` is byte for byte as before. It prints the task and ends with 0, and `task get` shows the new parts. → `node --test e2e/task-update.test.ts`
- **immutable**: A file with another `name`, `labels`, `dependencies` and LLM binding ends with four errors `error.task.field.immutable`, each with the `file` and its `property`, and 1. The test binds a second model, so that the other LLM binding exists. A file with an unknown property ends with `error.task.record.invalid`. A file with another `coding.type` for a task that was blocked and unblocked ends with `error.task.field.immutable` and the property `coding.type`. Nothing is written. → `node --test e2e/task-update-immutable.test.ts`
- **checked**: A file with a Criterion without a command ends with `error.task.criterion.unmatched`, a file with a comment after a value with `error.task.comment.inline`, and a file with a `ref_target` that the repository does not have with `error.repository.branch.unknown` next to `error.task.field.immutable`. Each ends with 1, and no file of the task changes. → `node --test e2e/task-update-checked.test.ts`
- **state**: `task update` with only `--worker homelab` and `--available-at` sets `worker_id` and `available_at` and leaves `record.md` byte for byte. With a file and `--worker`, both files change. With no file and no option it ends with `error.cli.argument.missing`, `argument` `file`, and 2. → `node --test e2e/task-update-state.test.ts`
- **status**: `task update` works for a `paused` and for a `blocked` task. For an `available` and for a `discarded` task it ends with `error.task.status.not_allowed` and 1, and no file changes. While `record.md.lock` of the task exists, `task update` with a file ends with `error.store.task.locked` and 1. → `node --test e2e/task-update-status.test.ts`

### project-update

- title: update the title, the Objective and the Key Results of a project
- goal: `update`
- type: feat
- dependencies: [task-update]

#### Requirement

**Today:** `project create <file>` reads a project file and stores `record.md`, which never changes afterwards. `project bind` changes only `state.json`. `docs/reference/entities/project.md` says that `project update <project> <file>` takes a whole project file, that it changes the title, the Objective and the Key Results, and that the `name` must be the stored one.

**Build:** `project update <project> <file>`.

1. **The project** is named as for `project get`, with its errors.
2. **The file** is read as `project create` reads it, with the same errors: `error.project.record.unreadable` and `error.project.record.invalid`.
3. **The name** must be the stored one. Another name ends with `error.project.field.immutable`, `file` and `property` `name`, and 1.
4. **The record.** The command writes `record.md` in the form of `entities/project.md`, with the `id` of the project and the title, the Objective and the Key Results of the file, with `upsert` and the version of `record.md` that it read. After a conflict it does its work again, up to 10 times, and then ends with `error.store.project.conflict`. `"locked"` ends with `error.store.project.locked`. `state.json` does not change.
5. **Every status.** The command works for a `stopped` and for a `started` project, because the record never goes into a prompt.
6. **The output** is the project as it is stored now, with its `tasks`. It ends with 0.

**The reference:** add one line of help for each new command and option, and write `docs/reference/command.md` again with `node checks/reference.ts --write`.

**Not in this story:** a new name for a project, and `project delete`.

**You may decide:** the text of a message and the output without `--json`.

#### Criterion

- **updated**: `project update` with a file that has another title, Objective and Key Results replaces `record.md` and keeps the `id` and the `name`. `state.json` is byte for byte as before. It prints the project with its `tasks` and ends with 0, also for a `started` project. → `node --test e2e/project-update.test.ts`
- **refused**: A file with another name ends with `error.project.field.immutable`, the `property` `name` and 1. A file with a heading of level 2 after the Objective that is not `Key Results` ends with `error.project.record.invalid`, and a project that does not exist with `error.store.project.unknown`, both with 1. While `record.md.lock` of the project exists, the command ends with `error.store.project.locked` and 1. `record.md` is byte for byte as before in each case. → `node --test e2e/project-update-refused.test.ts`

### project-unbind

- title: remove a binding that no unfinished task uses
- goal: `in-use`
- type: feat
- dependencies: [project-update]

#### Requirement

**Today:** `project bind` adds a binding to `state.json` of a project or changes it, and no command removes one. A task names one repository binding and one LLM binding of its project, and `task create` refuses a name that the project does not have. A task is finished when it is `completed` or `discarded`. `docs/reference/entities/project.md` says under "Rules" that a binding that an unfinished task uses cannot be removed.

**Build:** `project unbind <project> <kind> <binding>`.

1. **The command line.** `<project>` is named as for `project get`. `<kind>` is `repository` or `llm`, and `<binding>` is a key. Another form ends with `error.cli.argument.invalid` and 2, as for `project bind`.
2. **A binding that the project does not have** ends with `error.project.binding.unknown`, `kind` and `binding`, and 1.
3. **A binding in use.** While an unfinished task of the project names the binding, the command ends with `error.project.binding.in_use` and 1. Its detail has `kind`, `binding` and `tasks`, the sorted names of those tasks. Nothing is written. A task of the project that cannot be read also refuses the command, with its error.
4. **The write.** The command removes the binding from its list, sets `updated_at`, and writes `state.json` with the rounds and the two store errors of `project bind`. Each round reads the tasks again.
5. **The output** is the project as it is stored now. It ends with 0.

**The reference:** add one line of help for each new command and option, and write `docs/reference/command.md` again with `node checks/reference.ts --write`.

**Not in this story:** a `task create` that names the binding in the same instant in which it is removed. Both can pass, because the store has no write over two records.

**You may decide:** the text of a message and the output without `--json`.

#### Criterion

- **unbound**: `project unbind` removes a repository binding and an LLM binding that no task names, leaves the other bindings in their order, sets `updated_at`, prints the project and ends with 0. A binding that only a `discarded` task names is removed too. → `node --test e2e/project-unbind.test.ts`
- **in-use**: While a `pending`, a `paused` or a `blocked` task names the binding, `project unbind` ends with `error.project.binding.in_use`, the `kind`, the `binding`, the names in `tasks` and 1, for a repository binding and for an LLM binding, and `state.json` is byte for byte as before. → `node --test e2e/project-unbind-used.test.ts`
- **refused**: A binding that the project does not have ends with `error.project.binding.unknown` and 1. The kind `model` ends with `error.cli.argument.invalid` and 2, and a project that does not exist with `error.store.project.unknown` and 1. While a task of the project has a broken `state.json`, the command ends with the error of that task and 1, and `state.json` of the project is as before. → `node --test e2e/project-unbind-refused.test.ts`

### status-pairs

- title: test every task command with a task in each status
- goal: `status`
- type: test
- dependencies: [project-unbind]

#### Requirement

**Today:** every command of this epic exists. Ten commands name a task: `task create`, `task list`, `task get`, `task pause`, `task resume`, `task block`, `task unblock`, `task discard`, `task delete` and `task update`. `project start` and `project stop` move the tasks of a project. Commands make five statuses: `pending` from `task create`, `available` from `project start`, `paused` from `task pause`, `blocked` from `task block` and `discarded` from `task discard`. Each command has its own tests, and no test goes through all pairs. "Which command is allowed in which status" in `docs/reference/entities/task.md` has the table. Section 6 of `AGENTS.md` asks for one test that loops over every pair of task command and status.

**Build:** `e2e/status-pairs.test.ts`, with one test that loops over its cases.

1. **A case** is one of the twelve commands and one of the five statuses: 60 cases. The test first makes one store for each status: a project with one task, which it brings into the status with commands only. Each case then works on its own copy of the store of its status, runs the command once, and compares the result with a table. The address of the repository is an absolute path, so a copy still reaches the repository of the first store.
2. **The table** is written in the test file, one row for each case, from `entities/task.md`. It is not read from the program. A row has the exit code, the error code or none, and the status afterwards.

| Command | `pending` | `available` | `paused` | `blocked` | `discarded` |
|---|---|---|---|---|---|
| `task create` with the file of the task | Skipped | Skipped | Skipped | Skipped | Skipped |
| `task list`, `task get` | Printed | Printed | Printed | Printed | Printed |
| `task pause` | `paused` | `paused` | Refused | Refused | Refused |
| `task resume` | Refused | Refused | `pending` | Refused | Refused |
| `task block` | `blocked` | `blocked` | Refused | Refused | Refused |
| `task unblock` | Refused | Refused | Refused | `pending` | Refused |
| `task discard` | `discarded` | `discarded` | `discarded` | `discarded` | Refused |
| `task delete` | Removed | Removed | Removed | Removed | Removed |
| `task update` with `--worker` | Updated | Refused | Updated | Updated | Refused |
| `project start` on the `started` project | `available` | Left | Left | Left | Left |
| `project stop` | Left | `pending` | Left | Left | Left |

3. **What a case asserts.**
   - Skipped, Printed and Left: the exit code 0, and `state.json` of the task byte for byte as before. Printed also asserts the status in the output.
   - A status: the exit code 0, and that status in the output and in `state.json`.
   - Refused: the exit code 1, the code `error.task.status.not_allowed` with the `status` in its detail, and `state.json` byte for byte as before.
   - Removed: the exit code 0, and `task get` ends with `error.store.task.unknown`.
   - Updated: the exit code 0, the same status, and the new `worker_id`.
4. **The project** of a case is `started`, so that `available` exists. A task that is created after the start is `pending` and ready.
5. **The cases run at the same time.** A command takes about 0.13 seconds to start, `project bind` of a model takes about 0.7 seconds, because it loads pi, and a test has 60 seconds. In a trial, 60 cases that each made their store with commands took about 150 seconds of processor time, which is why a case copies a store. Start the commands of a case as processes that do not block, and wait for all cases together. The test uses no sleep and no timer.
6. **A command that does what the table does not say** is a fault of the program. Repair it in this story, with an `edge:` test in the test file of that command, and name it in your last message.

**Not in this story:** a task that is `executing`, `reviewing` or `completed`. No command of this epic makes one, and no test writes a state by hand.

**You may decide:** the helpers of the test, and how many cases run at once.

#### Criterion

- **pairs**: One test runs each of the twelve commands with a task in each of the five statuses, 60 cases, and each case ends with the exit code, the error code and the status of the table. → `node --test e2e/status-pairs.test.ts`

### skill-task

- title: let the scripts and the skills use the task commands
- goal: `create`
- type: chore
- dependencies: [status-pairs]

#### Requirement

**Today:** `kanthord` creates, starts, blocks and unblocks tasks. The scripts in `.agents/skills/kanthord/scripts/` do not use these commands. `create.ts --project <plan file> <input file>` prints the file of `project create`. `create.ts <plan file> <input file>` writes one task record for each story into the store itself, with `store.ts`, and `--add` and `--replace` change which ones. `check.ts <plan file> <input file>` reads the project, the tasks and the repository record from the files of the store, with `store.ts`, compares them with the plan, and runs every command in a clone. `e2e/skill-task.test.ts` tests the mode that writes records. `e2e/support/skill-script.ts` copies the scripts into a temporary git repository and starts them there. The part "`task create`" of `.agents/skills/managing-project/SKILL.md` describes the steps, its part "`project start`" says to set the status by hand, and the part "`task unblock`" of `.agents/skills/kanthord/SKILL.md` says to write the state by hand.

**Build:**

1. **`create.ts --task <plan file> <input file> <folder>`** writes one task file for each story of the plan into the folder, under the name `<name>.md`, and writes nothing into the store.
   - A file is in the form that `task create` reads, with every property: `version: 1`, `name`, `kind: coding`, `labels: {}`, `dependencies`, the names of the two bindings of the input file with `ref_target: null`, `limits_time` and `limits_retry` of the input file for that story or `60m` and `3`, `coding.type` and `verification`. It has no `id` and no `project_id`. The body has the title, the Requirement with the sentence that ends every story, and each Criterion, copied from the plan and never reworded.
   - It makes the folder, and refuses a folder that has an entry.
   - It still refuses what it refuses today for a plan and for an input file, and a contract that is not settled.
2. **`create.ts <plan file> <input file>`,** `--add` and `--replace` are removed. No script writes a task record.
3. **`check.ts`** reads the project with `project get --json`, which has the names of its tasks, each task with `task get <project>/<name> --json`, and the repository with `repository get --json`. It starts `src/command.ts` of its repository for each, with the environment that it has. It imports no `store.ts` and reads no file of the store. It no longer looks for the folder `execution/` of a task, which the store makes with the first execution. For a task without an execution it accepts `pending` and `available`, because `project start` moves a task. Every other comparison, the run of the commands in a clone, its output and its exit code stay.
4. **`store.ts`** is used only by `run.ts`.
5. **The skills.**
   - In `.agents/skills/managing-project/SKILL.md`, step 3 of "`task create`" becomes the two commands below, and the row of the table at the top names them. The sentences about `--replace` and `--add` go. In their place: for a story that is added later, `create.ts --task` writes the files into a new folder, and only the files of the new stories are given to `task create`. A task whose story changed is given to `task update <project>/<name> <file>`. The sentence that `create.ts` reads the bindings from the project goes too.
   - Four more sentences of that part become wrong, and the story corrects them. "A stored record has every property, with its default": a task file has every property. "A script writes the records": a script writes the task files, and a command stores them. The list of what `create.ts` refuses: `task create` refuses a project that does not exist or lacks a binding. "Fix the plan or the input file, never a record, and run both scripts again": after a fix, the task files are written again, and each task whose story changed is given to `task update`.
   - Its part "`project start`" says to run `node src/command.ts project start <project>`, on the word of the owner, and to run it again after a task was created, resumed or unblocked, and after a dependency was completed.
   - In `.agents/skills/kanthord/SKILL.md`, step 2 of "`task unblock`" becomes `node src/command.ts task unblock <project>/<task> --fresh`, and the row of the table at the top names the command.

```sh
node .agents/skills/kanthord/scripts/create.ts --task <plan file> <input file> .dev/<project>
node src/command.ts task create .dev/<project>/*.md --project <project>
```

**Tests:** each test starts the scripts as programs in the temporary repository of `e2e/support/skill-script.ts`, and imports no file of the scripts. That repository has no `src/` today: the helper gives it `src/` of the repository as a link, as it does for `node_modules`, because `check.ts` starts `src/command.ts`. The test of `check.ts` copies it without `store.ts`. It has an input file of its own with the bindings `kanthord` and `sonnet`, and it binds the repository of the helper under the name `kanthord` with `--ref-base main`, no setup and the regression `ok=true`, and the model `scripted/happy-path:high` under the name `sonnet`. The stories of its plan have commands that fail in an empty clone, such as `test -f csv.txt`. `check.ts` knows the bindings of this repository by heart, so it reports differences for the project and the repository of a test, and ends with 1 there.

**This story repairs:** `e2e/skill-task.test.ts`, which tests the mode that is removed. Delete it.

**Not in this story:** a new home for `create.ts` and `check.ts`, which epic 6 needs. `run.ts`, `submit.mjs` and `complete.mjs`.

**You may decide:** the words of a refusal of the scripts. Of the code rules, only `types`, `format`, `suppressions` and `home-path` look at this folder.

#### Criterion

- **task-file**: `create.ts --task` writes one file for each story of the plan into a new folder and nothing into the store, and refuses a folder that has a file. `kanthord task create <folder>/*.md --project <project>` accepts the files: each stored task has the name, the title, the type, the dependencies, the commands and the Criterion texts of its story, the Requirement with the sentence that ends every story, and the limit of the input file. A second run of both commands into a new folder stores nothing new. `create.ts <plan file> <input file>` without `--project` and `--task` is refused. → `node --test e2e/skill-task-file.test.ts`
- **check**: After the tasks were created with the commands, `check.ts` runs without `store.ts` next to it. Its last lines name as many tasks as the plan has stories, say that every Criterion command fails and that the one regression command passes, and no line starts with `DIFFERENT task` or `DIFFERENT story`. After `project start`, no such line appears either. After `task update` gave one task another title, a line starts with `DIFFERENT task` and the name of that task. → `node --test e2e/skill-check.test.ts`

### store-tmp

- title: list a repository whose name ends with .tmp
- goal: `create`
- type: fix
- dependencies: [store-delete]

#### Requirement

**Today:** `listFolder` of `src/store/file-store.ts` skips every folder whose name ends with `.tmp`, and `list` uses it for every collection: for both folders of `repository/<org>/<name>`, for `project/`, for the tasks of a project and for the executions of a task. `delete` gives only the folder of a task such a name, `<task id>.<uuid>.tmp`. The name of a repository may have a part that ends with `.tmp`: `repositoryNameSchema` of `src/repository/record.ts` accepts it, as `docs/reference/entities/repository.md` says. So this happens with a repository that git can reach:

| Command | Result |
|---|---|
| `kanthord repository create <address> --name acme/api.tmp` | Ends with 0, and `repository/acme/api.tmp/record.md` is written |
| `kanthord repository list` | Does not print it |
| `kanthord repository get acme/api.tmp` | Ends with 1 and `error.store.repository.unknown`, because it asks `list` first |
| The same `repository create` again | Ends with 1 and `error.repository.name.taken` |

The name `acme.tmp/api` gives the same four results. `docs/reference/store.md` has the rule that the owner settled, in its part "The lock file": only a folder below `task/` is hidden by this ending, and only in the file store. `src/store/delete-race.test.ts` has the test "edge: list does not give a folder whose name ends with .tmp", which makes the folder of a task.

**Build:** in `FileStore`, only `list` of a collection of tasks skips a folder whose name ends with `.tmp`. `list` of the repositories, for both of their folders, of the projects and of the executions of a task gives the key of a folder with this ending when it has a `record.md`, as it gives every other one.

Nothing else changes: `src/store/store.ts`, `delete` with its rename, the commands, and `docs/reference/store.md`, which has the rule already.

**Tests:** the test of the commands is in `e2e/` and starts the real command, with a repository on the disk as the other repository tests have. The test of the store is a unit test in `src/store/`, named in `checks/test-place.json` with the reason of the other store tests. It makes its store with `open` in a folder of `mkdtemp`, and uses no sleep and no timer.

**Not in this story:** a rule that refuses a name which ends with `.tmp`. The owner decided against it. A store that is not on a disk.

**You may decide:** how `list` tells `listFolder` which collection it reads.

#### Criterion

- **repository**: After `repository create` with `--name acme/api`, with `--name acme/api.tmp` and with `--name acme.tmp/api`, `repository get` prints each of the three, and `repository list` prints all three, sorted by name. A second `repository create` with `--name acme/api.tmp` ends with `error.repository.name.taken`. → `node --test e2e/repository-tmp.test.ts`
- **collection**: In a file store, `list` gives the key of a repository, of a project and of an execution whose folder ends with `.tmp` and has a `record.md`, and `get` gives the text of that record. `list` of the tasks of a project does not give a task folder that ends with `.tmp`, also when that folder has a `record.md`. → `node --test src/store/tmp.test.ts`
