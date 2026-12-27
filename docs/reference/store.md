# Store

Where the records are, and how a command reads and changes one. The [config](config.md#store) names the store.

```
repository/<org>/<name>/record.md
project/<id>/record.md
project/<id>/state.json
project/<id>/task/<id>/...
```

Each entity has its own document: [repository](entities/repository.md), [project](entities/project.md), [task](entities/task.md) and [execution](entities/execution.md).

- **A record is a folder with a `record.md`.** A folder without one is not a record: no command lists it or finds it. An entry that is not a folder, such as a `.DS_Store`, is skipped.
- **A file whose name ends with `.lock` or `.tmp` is not part of a record.**
- **The store runs no code.** Every rule is in the command that reads or writes.

## Reading

- **A read gives the text of a file and its version.** The version is the SHA-256 hash of the text. It is not stored, so a change that a person makes by hand gives a new version too.
- **A reader takes no lock.** A file is replaced as a whole, so a reader sees the old text or the new one, never a part of one.
- **Reading is strict.** An unknown property, another `version` of the format, an id that differs from its folder and a duplicate key in the YAML are refused.
- **An invalid record is never read as absent.** `get` refuses it, and `list` prints it as [broken](command.md#a-broken-record).

## Writing

| Operation | Does | Refused when |
|---|---|---|
| Create if absent | Writes the whole file under a temporary name, syncs it, and gives it its name in one step | The file exists |
| Replace if unchanged | Replaces the file, only when it still has the version that the command read | The version is another one: a conflict |

- **A new project is written as `state.json` first and `record.md` last.** A reader never finds half a project.
- **A command validates what it writes** with the schema that reads it.

### Two writers

A command changes a record in three steps: it reads the file and its version, builds the new text, and replaces the file if it is unchanged.

1. Two commands read `state.json` at the same version.
2. The first one replaces the file. The version is now another one.
3. The second one is refused with a conflict and has changed nothing.
4. The second one reads the new file and does its whole work again.

A command gives up after 10 conflicts, with [`error.store.project.conflict`](command.md#errors-of-the-store). So no change is lost, and up to 10 commands that change one record at the same time all succeed.

### The lock file

A file system cannot replace a file "if unchanged" in one step. So the store creates the file `<name>.lock` next to the file, such as `state.json.lock`, compares the version, replaces the file and removes the lock. The lock exists for about a millisecond.

- **A command waits up to one second for a lock.**
- **A lock whose command died stays.** Every later write of that file is refused with [`error.store.project.locked`](command.md#errors-of-the-store), which names the lock file. Reading still works. Delete the lock file when no command runs.
