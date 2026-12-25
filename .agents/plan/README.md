# Plan

One file for each epic. An epic is one project, and the epics are built in this order.

| Epic | Primary goal |
|---|---|
| [0. Skeleton](0-skeleton.md) | A program refuses a bad change, so no reader has to find it. |
| [1. Project](1-project.md) | KanthorD knows what it works on, and nobody writes that by hand. |
| [2. Task](2-task.md) | A task is complete and correct before anything runs, and its status is always right. |
| [3. Workspace](3-workspace.md) | A task gets a clean and safe place to work, and a wrong task is found before a model runs. |
| [4. Harness](4-harness.md) | A task goes from `pending` to `completed` in a local repository, without a person. |
| [5. Evaluation](5-evaluation.md) | We know how reliable KanthorD is, and it reaches 90%. |
| [6. GitHub](6-github.md) | The owner only reviews and merges. |
| [7. Daemon](7-daemon.md) | The owner approves a project and comes back to pull requests. |
| [8. Machines](8-machines.md) | A second machine shares the work. |

If epic 5 misses its target, that is fixed before epic 6 starts.

## Format

Each part of a file is copied into the records when the owner approves the epic. From then on the records count, and the file is not updated.

| Part | Becomes |
|---|---|
| Title, Objective, Key Results | The [project](../../docs/reference/entities/project.md) |
| Supportive goals | Nothing. Each task names the goal it serves, and each goal has at least one task. |
| Skill changes | A sentence in the Requirement of the task that builds the command |
| Not in this epic | A check that no task does more |
| One-way decisions | A sentence in `docs/` or in a Requirement, before the task runs |
| Two-way decisions | A sentence in a Requirement, when the agent needs it |
| Stories | One [task](../../docs/reference/entities/task.md) each |

A decision is one row: the decision, the reason, and for a one-way decision the document that holds it.

A story is a task of KanthorD, and each Criterion is a task of the story. A story looks like this:

```markdown
### <name>

- goal: <key of the supportive goal>
- type: <coding.type>
- dependencies: [<name>]

#### Requirement

#### Criterion

- **<key>**: <text> → `<command>`
```
