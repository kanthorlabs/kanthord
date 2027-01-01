# Command line

This file is rendered from the help text of `kanthord`. Do not write it by hand: run `node checks/process/reference.ts --write`.

```text
Usage: kanthord [command] [argument] [option]

Commands:
  repository create <address>                               Add a repository after git verified its address
    --name <org>/<name>                                     Use this name, not the one of the address
    --template-branch <template>                            Name the branch of a task
    --template-title <template>                             Name the commit and the pull request of a task
  repository list                                           List the repositories
  repository get <repository>                               Show one repository
  project create <file>                                     Add a project from a Markdown file
  project list                                              List the projects
  project get <project>                                     Show one project
  project update <project> <file>                           Change the title, Objective and Key Results of a project
  project bind <project> repository <binding> <repository>  Bind a repository to a project
    --ref-base <branch>                                     Start the work of a task from this branch
    --setup <command>...                                    Make a fresh worktree ready
    --regression <key>=<command>...                         Pass before and after the work of a task
  project bind <project> llm <binding> <model>              Bind a model to a project
  project unbind <project> <kind> <binding>                 Remove a binding that no unfinished task uses
  project start <project>                                   Start a project and make its ready tasks available
  project stop <project>                                    Stop a project and make its available tasks pending
  task create <file>...                                     Add one task from each Markdown file
    --project <project>                                     Add the tasks to this project
    --worker <worker>                                       Give each new task to this worker
    --available-at <time>                                   Let no worker claim a new task before this time
  task list                                                 List the tasks
    --project <project>                                     List only the tasks of this project
    --status <status>                                       List only the tasks with this status
  task get <task>                                           Show one task
  task update <task> [<file>]                               Change a task from a Markdown file or an option
    --worker <worker>                                       Give the task to this worker
    --available-at <time>                                   Let no worker claim the task before this time
  task pause <task>                                         Hold a task
  task resume <task>                                        Give back a task that you hold
  task block <task>                                         Block a task that cannot continue without you
    --note <text>                                           Say why the task cannot continue
  task unblock <task>                                       Give back a task that is blocked
    --fresh                                                 Let a worker start the task again from nothing
  task discard <task>                                       Give up a task and keep its record
    --force                                                 Do the same to the tasks that depend on it
  task delete <task>                                        Remove a task with its executions
    --force                                                 Do the same to the tasks that depend on it
  execution list                                            List the executions of a task
    --task <task>                                           Name the task of the executions
  execution get <execution>                                 Show one execution
    --task <task>                                           Name the task of the execution

Options:
  --config <file>  Use this config file
  --help           Print this usage
  --version        Print the version
  --json           Print a result or an error as JSON

Exit codes:
  0  Done
  1  Refused or failed
  2  Wrong usage

Errors:
  <code>: <message>  An error is one line on stderr
  --json             One JSON object with code, message and detail, on stderr
                     A command can print more than one error
```
