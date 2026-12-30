# Project

One feature. It holds a graph of [tasks](task.md) and binds the resources they use.

A project is a folder:

```
project/<id>/
  record.md        what it is for
  state.json       whether it runs, and what its tasks can use
  task/            its tasks
```

## `record.md`

```markdown
---
version: 1
id: project_01a2a0a9-8db5-7000-8000-000000000001
name: account-recovery
---

# Account recovery

## Objective

A user can recover an account without contacting support.

## Key Results

- 90% of password resets finish without a support ticket.
- A reset takes less than 2 minutes, from the request to the new password.
```

| Property | Type | In your file | Meaning | Used by |
|---|---|---|---|---|
| <a id="version"></a>`version` | `1` | required | The version of the project's format, `record.md` and `state.json` together | Reading |
| <a id="id"></a>`id` | `project_<uuidv7>` | set by KanthorD | The identity of the project | [task.project_id](task.md#project_id) |
| <a id="name"></a>`name` | [key](task.md#recordmd) | required | Unique in the store | Commands, branch name |
| <a id="title"></a>`title` | text, the H1 | required | The feature, in one line | You |
| <a id="objective"></a>`objective` | Markdown | required | What the feature achieves, in words | You and the planning skill |
| <a id="key_results"></a>`key_results` | list | required, 1 or more | How you measure that the objective is reached. Each item is one line. | You and the planning skill |

The body has the title, `## Objective` and `## Key Results`, in this order, and nothing else. Another heading of level 1 or 2 and text after the list are refused. A heading of level 3 or deeper can stand in the Objective. An item of the list with a second line, with a list of its own, with a checkbox or without text is refused.

The Objective and the Key Results are for you and the planning skill to judge. KanthorD checks only that both exist. They never go into the prompt of the agent.

A name that YAML does not read as text, such as `2026` or `true`, stands in double quotes: `name: "2026"`. KanthorD writes it so, and it refuses `name: 2026` in a file that it reads.

`project create <file>` reads this file without `id`, and stores the project as `stopped` and without a binding. It refuses a name that another project has.

`project update` changes the title, the Objective and the Key Results. The name never changes, because the branch of a task contains it. `project update <project> <file>` takes a whole project file, as `project create` does, and its `name` must be the stored one.

## `state.json`

```json
{
  "status": "stopped",
  "bindings": {
    "repository": [
      {
        "name": "api",
        "repository": "acme/api",
        "ref_base": "main",
        "setup": ["pnpm install --frozen-lockfile"],
        "regression": { "check": "pnpm run check" }
      }
    ],
    "llm": [
      {
        "name": "luna",
        "model": "openrouter/openai/gpt-6-luna:max"
      }
    ]
  },
  "updated_at": 1798000000000
}
```

| Property | Type | Meaning |
|---|---|---|
| <a id="state.status"></a>`state.status` | `stopped` or `started` | `stopped` at the start. A task becomes `available` only while its project is `started`. Only `project start` and `project stop` change it: a project whose tasks are all finished stays `started` until you stop it. |
| <a id="state.bindings"></a>`state.bindings` | lists by kind | What the tasks can use. `project bind` and `project unbind` change it. |
| <a id="state.updated_at"></a>`state.updated_at` | milliseconds since 1970 | When this file last changed |

### Repository binding

| Property | Type | Meaning | Used by |
|---|---|---|---|
| <a id="state.bindings.repository.name"></a>`state.bindings.repository.name` | key, unique in the list | The name a task uses in [bindings.repository.name](task.md#bindings.repository.name) | Tasks |
| <a id="state.bindings.repository.repository"></a>`state.bindings.repository.repository` | `<org>/<name>` | The [repository](repository.md#name). It never changes. | Prepare |
| <a id="state.bindings.repository.ref_base"></a>`state.bindings.repository.ref_base` | branch name | The default for [bindings.repository.ref_target](task.md#bindings.repository.ref_target). A branch of the repository. | `task create` |
| <a id="state.bindings.repository.setup"></a>`state.bindings.repository.setup` | list of commands, `[]` | Makes a fresh worktree ready | Prepare |
| <a id="state.bindings.repository.regression"></a>`state.bindings.repository.regression` | map of key to command, `{}` | Commands that pass before and after the work of every task | Prepare, execute, review |

### LLM binding

It is the only place that sets a model.

| Property | Type | Meaning | Used by |
|---|---|---|---|
| <a id="state.bindings.llm.name"></a>`state.bindings.llm.name` | key, unique in the list | The name a task uses in [bindings.llm.name](task.md#bindings.llm.name) | Tasks |
| <a id="state.bindings.llm.model"></a>`state.bindings.llm.model` | `<provider>/<model>:<thinking>` | The model and how much it thinks. The machine of the worker must have a login for the provider. | Claiming, execute |

`<provider>/<model>:<thinking>` is the pattern of pi, with every part required:

- `<provider>` ends at the first `/`. `<model>` can have more of them, as in `openrouter/openai/gpt-6-luna:max`.
- `<thinking>` starts after the last `:`. It is `off`, `minimal`, `low`, `medium`, `high`, `xhigh` or `max`. `<model>` can have a `:` of its own, as in `openrouter/deepseek/deepseek-v4.1-flash-1214:tee:high`.
- `<model>` is the exact id. KanthorD never completes a part of a name.

### `project bind`

`project bind` adds a binding, or changes the one that has the name.

| | Repository binding | LLM binding |
|---|---|---|
| A new binding | Needs the repository and `--ref-base`. `setup` is `[]` and `regression` is `{}` without their options. | Needs the model |
| A binding that exists | An option that is given replaces its whole property: `--setup` the whole list, `--regression` the whole map. An option that is not given keeps the stored value. | The model is replaced |

- **The repository is always named,** and for a binding that exists it must be the stored one.
- **`--regression` is `<key>=<command>`,** split at the first `=`. A key comes once.
- **A command is one line** that is not empty.
- **Two bindings can name the same repository.**

It verifies what is outside KanthorD before it stores the binding, on the machine where it runs:

- **The repository** has a record.
- **The branch of `ref_base`** exists: `git ls-remote` finds it at the [address](repository.md#address) of the repository.
- **The model** is one that pi knows, and pi has a login for its provider. pi answers from the list of models that it keeps on this machine, without the network, so a model that is new can be missing there. pi cannot tell whether a stored key is right, so a wrong key shows at the first call.

### Rules

- A binding never holds a credential. Credentials stay on the machine.
- A change of a binding applies from the next [execution](execution.md).
- A binding that an unfinished task uses cannot be removed.
- The [repository](#state.bindings.repository.repository) of a binding never changes. To use another repository, bind it under another name.

## Output

With `--json`, a command prints a project as one JSON object on one line.

```json
{"version":1,"id":"project_01a2a0a9-8db5-7000-8000-000000000001","name":"account-recovery","title":"Account recovery","objective":"A user can recover an account without contacting support.","key_results":["90% of password resets finish without a support ticket.","A reset takes less than 2 minutes, from the request to the new password."],"state":{"status":"stopped","bindings":{"repository":[{"name":"api","repository":"acme/api","ref_base":"main","setup":["pnpm install --frozen-lockfile"],"regression":{"check":"pnpm run check"}}],"llm":[{"name":"luna","model":"openrouter/openai/gpt-6-luna:max"}]},"updated_at":1798000000000},"tasks":[{"id":"task_01a2a0a9-8db5-7000-8000-000000000002","name":"password-reset-endpoint","status":"pending","dependencies":["password-reset-table"]},{"id":"task_01a2a0a9-8db5-7000-8000-000000000004","name":"password-reset-table","status":"pending","dependencies":[]}]}
```

| Key | Holds |
|---|---|
| `version`, `id`, `name`, `title`, `objective`, `key_results` | The properties of [`record.md`](#recordmd). `objective` is the Markdown text below its heading, and `key_results` has one text for each item of the list. |
| `state` | [`state.json`](#statejson), as it is stored |
| `tasks` | One item for each [task](task.md) of the project, sorted by id: its `id`, its `name`, its `status` and its `dependencies`. A task that cannot be read is an item with [`error`](../store.md#a-broken-record). The project stores nothing for this key. |

- **Every command that reads or changes one project** prints one object: the project as it is stored now.
- **`project list`** prints one object on each line, sorted by id, and nothing when there is no project. A project that cannot be read is a line with [`error`](../store.md#a-broken-record).
- **Without `--json`** the output is text for a person. Its words and its layout can change.
