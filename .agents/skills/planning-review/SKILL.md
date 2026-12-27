---
name: planning-review
description: Review a plan before the owner approves it, and find what is wrong with it - the stories of an epic, one story, or a roadmap. Use it as the last step of `planning-story` and `planning-epic`, and when the user asks to review, check or challenge a plan, a story, a Requirement, a Criterion or a roadmap, or asks whether a plan can be approved. Not for the review of a change or a pull request, which is `managing-project`. Not for writing a plan.
---

# Planning review

A plan goes in: the stories of an epic, or a roadmap. Findings come out, each with its evidence, sorted into what the owner decides and what the planner corrects.

The reviewer did not write the plan and starts with a fresh context. A planner reads what it meant to write. A reviewer has only what is written, like the agent that gets the story.

## Start a review

For the planner, as the last step before the approval. One review for each plan.

1. Commit the plan on its branch.
2. Write the request into a file:
   - what the plan is and where: the file, the stories, and the sentences of other documents that it relies on
   - the skill that it was written with
   - what is built and merged already
   - what the owner decided already. Those are not findings.
3. Run `node .agents/skills/planning-review/scripts/start.ts <branch> <request file>`. It clones the branch into a temporary folder with its own dependencies, starts `anthropic/claude-opus-5-6:high` there, and prints the file with the findings and the cost. A review takes 5 to 15 minutes and costs $1 to $2. It refuses while `contracts.ts check` of `planning-story` fails in the clone.
4. Check each finding before you act on it. The reviewer can be wrong.
5. Correct what is two-way. Bring what is one-way to the owner, each with your recommendation.
6. Show the owner the plan and the findings together, also a finding that you refused, with the reason.

## Review

For the reviewer. Find what is wrong with the plan. Do not praise it, and do not correct it.

Read first what the plan must meet: `AGENTS.md`, the skill that the plan was written with, [a good task](../../../docs/explanation/good-task.md) and [the format of a plan](../../plan/README.md). An agent gets one story as its whole task and sees only the repository.

| Step | Check | A finding is |
|---|---|---|
| **1. Today** | Every statement about what exists | A statement that the code or a run contradicts |
| **2. Build** | Every rule, command and format that the plan adds | A case that it gets wrong, or a sentence with two readings |
| **3. Criterion** | Every Criterion with its command | A command that passes without the behavior |
| **4. Order** | What each story uses, and where that comes from | Something that comes later, or from nowhere |
| **5. Decisions** | What the plan leaves open | A one-way decision that the agent would take |
| **6. Documents** | Each rule that is in the plan and in a document | Two texts that differ, or a sentence that the plan makes wrong |

In a roadmap, an epic takes the place of a story, and a goal takes the place of a Criterion.

### 1. Today

- Open every file and run every command that the plan names. Check a number too: a count, a time, a version.
- The evidence is what you found: the line of the file, or the output of the command.
- When you cannot run a command, read the code and say that you only read it. A statement that you could not check is listed as not checked, never as correct.

### 2. Build

Try to break each rule. Compare it with the goal that it serves, not with its own words. When you can run code, build the rule from the text of the plan, and run it on the repository and on its tests.

| Look for | Which is |
|---|---|
| A case that it gets wrong | The smallest input where right and wrong differ |
| A form that it misses | Another way to write or to do the same thing, which the rule lets pass |
| Existing code | A file or a test of the repository that the rule refuses or breaks, and that the plan does not name |
| A use that it takes away | Something legitimate that has no other way afterwards |
| Two readings | A sentence that two agents read differently. Give both readings, and a case where their results differ. |
| No end, or a cost | An input for which it never finishes, and the time that it adds to the checks and the tests |

### 3. Criterion

- Does the command fail today? A command that passes before the work proves nothing.
- Can it pass without the behavior? A test that is selected by its name passes when no name matches. A command that looks for a file passes with an empty file. A script that always ends with 0 always passes.
- Does the text say what a test must show, and does the Criterion have its own test file?

### 4. Order

- List what each story uses: a file, a function, a package, a command, the exception of a rule. Each one comes from the code of today, or from an earlier story that it depends on.
- For a later story, today is what the stories before it build.
- Does a story break what an earlier one built, such as a test?
- In a roadmap: does an epic need a record, a command or a service of a later epic?

### 5. Decisions

Look for what others will depend on and the plan does not settle: the keys of an output, the format of a file, the operations of an interface that a later story calls, the name of a config key, a limit, a new dependency, data that is deleted. An agent that chooses one of these takes a one-way decision, also when the plan allows the choice. An error code and the keys of its detail are two-way: a plan that does not name them has a two-way finding.

### 6. Documents

- Where the plan and a document state the same rule, do the two say the same?
- Which sentence of another document, and which script, does the plan make wrong?

## The findings

Sort each finding:

| | It is | Who acts |
|---|---|---|
| **One-way** | Costly to undo: a contract, a stored format, the rule of a check, a dependency, a security boundary, deleted data, a recurring cost | The owner decides. Give your recommendation. |
| **Two-way** | Corrected in the plan without a decision: a wrong fact, a wrong path or name, a file that a list misses, an unclear sentence whose meaning is not in doubt | The planner corrects it |

When in doubt, it is one-way. The size of a finding does not sort it: a wrong path can stop a whole story and is two-way, and one renamed field of a record is one-way.

Answer in this order:

1. One line: whether the owner can approve the plan, and what must happen first.
2. The findings, the most severe first. For each one: what is wrong, the evidence, what you recommend, and whether it is one-way or two-way.
3. What you checked and found correct, and what you could not check.

A decision of the owner that the request names is not a finding. What follows from it can be one.

## Where the reviewer works

- Only in its own folder and in folders from `mktemp -d`.
- Never run `pnpm` or `npm` in a folder whose `node_modules` is a link. It changes the folder behind the link.
- Change no file of the plan. Delete every file that you create, and leave `git status` clean.

## Changing this skill

[eval/README.md](eval/README.md) says how to measure it. Measure before and after each change.
