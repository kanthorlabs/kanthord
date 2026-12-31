# Plan

One file for each epic. An epic is one project, and the epics are built in this order.

| Epic | Primary goal |
|---|---|
| [0. Skeleton](0-skeleton.md) | A program refuses a bad change, so no reader has to find it. |
| [1. Project](1-project.md) | KanthorD knows what it works on without a record written by hand. |
| [2. Task](2-task.md) | Every task is complete, correct and in the right status before anything runs. |
| [3. Workspace](3-workspace.md) | A task is checked in a clean and safe place before a model runs. |
| [4. Harness](4-harness.md) | A task goes from `pending` to `completed` in a local repository, without a person. |
| [5. Evaluation](5-evaluation.md) | A measurement shows that KanthorD finishes 90% of real tasks without human help. |
| [6. GitHub](6-github.md) | The owner only reviews and merges. |
| [7. Daemon](7-daemon.md) | The owner approves a project and comes back to pull requests. |
| [8. Machines](8-machines.md) | A second machine shares the work. |

If epic 5 misses its target, that is fixed before epic 6 starts.

## Format

Each part of a file is copied into the records when the owner approves the epic. From then on the records count, and a part that has a record never changes. A new story is appended to the plan file of its epic on a branch, is reviewed there, and is merged after the owner approved it. Then it gets its record.

| Part | Becomes |
|---|---|
| Title, Objective, Key Results | The [project](../../docs/reference/entities/project.md) |
| Supportive goals | Nothing. Each task names the goal it serves, and each goal has at least one task. |
| Skill changes | A sentence in the Requirement of the task that builds the command |
| Not in this epic | A check that no task does more |
| Open from earlier epics | A decision, a story or a refusal, when the epic is planned. Nothing is left in this part after the approval. |
| One-way decisions | A sentence in `docs/` or in a Requirement, before the task runs |
| Two-way decisions | A sentence in a Requirement, when the agent needs it |
| Contracts | Nothing. It proves that the owner settled each contract of `docs/reference/` before the stories were written. |
| Stories | One [task](../../docs/reference/entities/task.md) each |

A decision is one row: the decision, the reason, and for a one-way decision the document that holds it.

A story is a task of KanthorD, and each Criterion is a task of the story. A story looks like this:

```markdown
### <name>

- title: <what the task does, in one line>
- goal: <key of the supportive goal>
- type: <coding.type>
- dependencies: [<name>]

#### Requirement

#### Criterion

- **<key>**: <text> → `<command>`
```

- **The title** becomes the title of the pull request through the [template](../../docs/reference/entities/repository.md#template) of the repository, here `<type>: <title>`. So it follows the rule of a commit subject in section 9 of `AGENTS.md`: present tense, no space at its start or end.
- **A dependency** names an earlier story.
- **A sentence that ends every Requirement** is written once, in the line above the first story: `Every story ends with: "<sentence>"`. It is added to each Requirement when the records are written.
- **The limits** are not in the plan. A task that needs more than the default gets its limit in the input file of [`task create`](../skills/managing-project/SKILL.md#task-create).
