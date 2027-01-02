# Store

Where the records are, and how a command reads and changes one. The [config](config.md#store) names the store.

```
repository/<org>/<name>/record.md
project/<id>/record.md
project/<id>/state.json
project/<id>/task/<id>/record.md
project/<id>/task/<id>/state.json
project/<id>/task/<id>/execution/<id>/record.md
project/<id>/task/<id>/execution/<id>/state.json
```

Each entity has its own document: [repository](entities/repository.md), [project](entities/project.md), [task](entities/task.md) and [execution](entities/execution.md).

- **A record is a folder with a `record.md`.** A folder without one is not a record: `list` does not give its key. An entry that is not a folder, such as a `.DS_Store`, is skipped.
- **A file whose name ends with `.lock` or `.tmp` is not part of a record.**
- **The store runs no code.** Every rule is in the command that reads or writes.

## The interface

Every command reads and writes through this interface, and every kind of store implements it. It is the whole text of `src/store/store.ts`.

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

| Name | A value |
|---|---|
| `recordFile` of a project | `{ kind: "project", key: "project_01a2a0a9-8db5-7000-8000-000000000001", file: "state" }` |
| `recordFile` of a repository | `{ kind: "repository", key: "acme/api", file: "record" }` |
| `recordFile` of a task | `{ kind: "task", key: "project_01a2a0a9-8db5-7000-8000-000000000001/task_01a2a0a9-8db5-7000-8000-000000000002", file: "record" }` |
| `recordFile` of an execution | `{ kind: "execution", key: "project_01a2a0a9-8db5-7000-8000-000000000001/task_01a2a0a9-8db5-7000-8000-000000000002/execution_01a2a0a9-8db5-7000-8000-000000000003", file: "state" }` |
| `stateFile` of a task | `{ kind: "task", key: "project_01a2a0a9-8db5-7000-8000-000000000001/task_01a2a0a9-8db5-7000-8000-000000000002", file: "state" }` |
| `collection` of the tasks of a project | `{ kind: "task", parent: "project_01a2a0a9-8db5-7000-8000-000000000001" }` |
| `text` | The whole text of `record.md` or of `state.json` |
| `version` | The SHA-256 hash of the text, in hex: 64 characters |
| `params` | `{ ifVersion: "840fb9c3…" }` with the version that `get` gave, or `{ ifVersion: "absent" }` |

- **A key** has one of four forms: `<org>/<name>` for a repository, `<project id>` for a project, `<project id>/<task id>` for a task, and `<project id>/<task id>/<execution id>` for an execution.
- **A file** is `record` for `record.md` and `state` for `state.json`. A repository has no `state.json`.
- **No command knows a path.** The store turns a kind, a key and a file into the place of the file.
- **A method throws** only for what none of its results covers, such as a folder without permission. The command ends with `error.store.connection.failed`.

| Method | Gives |
|---|---|
| `list` | The key of each record of a collection, sorted. An empty list when the store has none. |
| `get` | The text of a file and its version, or `"not_found"` |
| `upsert` | `"written"`, `"conflict"` or `"locked"`. See [Writing](#writing). |
| `delete` | `"deleted"`, `"conflict"` or `"locked"`. See [Deleting](#deleting). |
| `locate` | Where a file is, for the detail of an error: a path in a file store, such as `/srv/kanthord/project/project_01a2a0a9-8db5-7000-8000-000000000001/state.json` |

Two functions stand beside the interface:

| Function | Does |
|---|---|
| `open(url: string): Store` | Gives the store of the `store` URL of the [config](config.md#store) |
| `load(path: string): Promise<string>` | Reads a file that a person gives to a command, such as the file of `project create`. Gives its text, or `"not_found"`. |

`load` never reads the store. It reads the disk of the machine where the command runs, with every kind of store.

## Reading

- **The version is not stored.** It is the hash of the text, so a change that a person makes by hand gives a new version too.
- **A reader takes no lock.** A file is replaced as a whole, so a reader sees the old text or the new one, never a part of one.
- **Reading is strict.** An unknown property, another `version` of the format, an id that differs from its folder and a duplicate key in the YAML are refused.
- **An invalid record is never read as absent.** `get` of a command refuses it, and `list` of a command prints it as [broken](#a-broken-record).

### A broken record

`list` of a command prints every record. A record that cannot be read is one line of the list, and the command still ends with 0. With `--json` the line is:

```json
{"error":{"code":"error.project.record.invalid","message":"The record is invalid.","detail":{"file":"/srv/kanthord/project/project_01a2a0a9-8db5-7000-8000-000000000001/record.md","property":"key_results"}}}
```

- **A valid line has no key `error`.**
- **`error`** is the error that `get` gives for this record: `code`, `message` and `detail`. The detail has `file`, an absolute path, and for an invalid property also `property`.
- **A command that looks for a project by its name** skips a broken record.

## Writing

`upsert` writes the whole text of a file, and only if the file still has the version that the command names:

| `ifVersion` | The store has | Result |
|---|---|---|
| `"absent"` | No such file | The file is created: `"written"` |
| `"absent"` | The file | `"conflict"` |
| A version | The file with that version | The file is replaced: `"written"` |
| A version | The file with another version, or no file | `"conflict"` |
| A version | A [lock](#the-lock-file) that stays longer than one second | `"locked"` |

- **There is no write without `ifVersion`.** So no command overwrites what it did not read. The name is the one of Elasticsearch, which writes a document only `if_seq_no` still holds.
- **A file is written under a temporary name,** synced, and then given its name in one step.
- **A new project is written as `state.json` first and `record.md` last.** A reader never finds half a project.
- **A command validates what it writes** with the schema that reads it.
- **An execution is written only below a task that exists.** `upsert` of a file of an execution takes the [lock](#the-lock-file) of the `state.json` of its task, and gives `"conflict"` when the task has no `record.md`. So a `delete` and a new execution of one task never cross.

### Two writers

A command changes a record in three steps: it calls `get`, builds the new text, and calls `upsert` with the version that it got.

1. Two commands read `state.json` at the same version.
2. The first one gets `"written"`. The version is now another one.
3. The second one gets `"conflict"` and has changed nothing.
4. The second one reads the new file and does its whole work again.

A command gives up after 10 conflicts, with `error.store.project.conflict` for a project and `error.store.task.conflict` for a task. So no change is lost, and up to 10 commands that change one record at the same time all succeed.

### The lock file

A file system cannot compare a version and replace a file in one step. So the file store creates the file `<name>.lock` next to the file, such as `state.json.lock`, compares the version, replaces the file and removes the lock. The lock exists for about a millisecond.

- **`delete` takes the same lock** as a write of `state.json`. The file store removes `record.md` first and then renames the folder of the task to a name that ends with `.tmp`, so an interrupted delete leaves a folder that is no record.
- **A folder below `task/` whose name ends with `.tmp` is never a task.** `list` of the tasks of a project does not give it. This holds only there, and only in the file store: a repository, a project and an execution whose folder has that ending are records as any other. So a repository with the name `acme/api.tmp` or `acme.tmp/api` is listed and read as it was written.
- **A command waits up to one second for a lock.**
- **A lock whose command died stays.** Every later write of that file is refused with `error.store.project.locked` for a project and `error.store.task.locked` for a task, which names the file. Reading still works. Delete the lock file when no command runs.

## Deleting

`delete` removes a task with everything below it, and only if its `state.json` still has the version that the command names:

| `ifVersion` | The store has | Result |
|---|---|---|
| `"absent"` | The task, or no such task | `"conflict"` |
| A version | The task with a `state.json` of that version | The task is removed: `"deleted"` |
| A version | A `state.json` with another version, no `state.json` or no `record.md` | `"conflict"` |
| A version | A [lock](#the-lock-file) that stays longer than one second | `"locked"` |

- **After `"deleted"`,** `list` no longer gives the key, and `get` gives `"not_found"` for the files of the task and of its executions.
- **There is no delete without `ifVersion`.** So no command removes a task that changed after the command read it.
- **Only a task can be deleted.**
- **A task that is deleted while a `delete` or an `upsert` with a version waits or runs** gives that call `"conflict"`.
