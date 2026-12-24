# A good task

A [task](../reference/entities/task.md) is a contract with three readers: you approve it, the model works from it, and KanthorD acts on it.

| Rule | Enforced by |
|---|---|
| It changes one repository and delivers one output | The structure |
| Everything the agent needs is in the record or in that repository | You and the planning skill |
| Every Criterion has one command, and every command has one Criterion, under the same key | `task create` |
| Every command fails before the work and passes after it | Prepare and execute |

## What belongs in the Criterion

Something a program cannot check is not a [Criterion](../reference/entities/task.md#criterion). It goes in the [Requirement](../reference/entities/task.md#requirement) as guidance.

## Why every command fails first

A command that passes before the work proves nothing about it. The check finds a command that tests nothing in a file that exists: `node --test` ends with 0 when no test name matches, so the command passes too early.

The check has a limit. A command for a new test fails before the work because the test file does not exist yet. When the agent then writes a file without a test, `node --test` ends with 0 and the command passes. Only a person who reads the tests can see that.

## Who writes the tests

The agent writes the tests. A test file is part of the work, like any other file.

## Labels and bindings

Labels say where, bindings say what. A [label](../reference/entities/task.md#labels) is a fact about a machine. A [binding](../reference/entities/task.md#bindings.repository.name) is a resource of the project.
