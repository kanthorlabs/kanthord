---
name: planning-story
description: Turn one epic into approved stories that KanthorD can run, each with its tasks. Read it whenever a request touches a story or a task of a plan, even a small one - planning an epic in detail, breaking it into stories or tasks, writing, changing, checking, ordering or approving a story, applying a decision to a story, or asking what is missing before the work can start. Not for breaking an idea into epics, which is planning-epic.
---

# Planning stories

One epic goes in: a project with a primary goal, Key Results and supportive goals. Approved stories come out.

| Level | In KanthorD | Example |
|---|---|---|
| Epic | A [project](../../../docs/reference/entities/project.md) | Skeleton |
| Story | A [task](../../../docs/reference/entities/task.md) | `kanthord-command` |
| Task | A [Criterion](../../../docs/reference/entities/task.md#criterion) with its command | "`--version` prints the version" |

Do the steps in order. A later step may reopen an earlier one: say so, correct it, and check what was built on it.

The steps order the work. When the user asks for a later step directly, such as one story, give it as a proposal. Mark what you decided yourself, and say what the skipped steps could still change.

One step refuses. While a contract that the plan names is not settled, nothing of steps 6 to 10 starts, also not as a proposal: show the open contract whole and ask for the yes first. `node .agents/skills/planning-story/scripts/contracts.ts check` says whether one is open. An interface that only your story would add is your own choice: mark it in the proposal.

| Step | Do | Finished when |
|---|---|---|
| **1. Goals** | Read the plan file of the epic, also its part "Open from earlier epics", and what waits for it on the to-do list | You can say each goal in one sentence, and this epic can reach each one |
| **2. Whole** | Show the goals of the epic, then the finished epic: what the user sees, the files, the list of stories | The user agreed that this is the whole |
| **3. Lessons** | Check earlier versions and our tools for what the whole misses | Each finding is taken, moved to a later epic or refused |
| **4. Choices** | For each purpose: what Node has, a library, or our own code | Each choice was tried on a real case of this epic |
| **5. Contracts** | Write every contract that the epic adds or changes into `docs/reference/`, and settle each one with the user | `contracts.ts check` passes |
| **6. Decisions** | Settle the one-way decisions in rounds | Nothing one-way is left for the agent |
| **7. Map** | Map every goal to its outcome and its story, and list the gaps | Every goal has a clear way, and no gap is open |
| **8. Stories** | Write every story in full, with its tasks, into the plan file on the branch of the plan | Every statement was checked, and every command was run |
| **9. Review** | Start one review of the stories with the `planning-review` skill | Each finding is corrected, decided by the user, or refused with a reason |
| **10. Approval** | Show the stories as the review left them, the findings and what you decided yourself | The user said yes to all of it, and the branch has that text |

## Check before you answer

A request about a story that exists is answered from the files, not from the steps. First read the story, every file that it names and the stories before it. Say what you find there before you say which step or which part is missing.

The check never refuses the request. When a file is missing or nothing can be checked, still give what was asked as a proposal, and mark what you decided yourself.

| The user | Check | Then |
|---|---|---|
| Asks to approve a story, or whether it is ready | Each command and each rule, on a case that must fail and on one that must pass. Open the file that defines the command. | Name each one that cannot fail or cannot pass, and what you tried |
| Asks about a story that comes after another | Is its "today" what the stories before it build? | Correct the later story, or ask which of the two is right |
| Asks whether the order is right, or whether something is missing | What does each story use: a package, a helper, the exception of its rule? Which story, or which file of today, brings it? | Name what comes too late or from nowhere, and give it to the first story that needs it |
| Reports a decision, or changes a name or a format | Which documents, scripts and stories still say the old thing? | Change the story, and give it each other place to correct. When a place belongs to another story, name that story. |
| Asks for a story whose rule an earlier version had | The code or the config of that rule, not its name or its summary | Write what the rule really does, and ask about each part that you leave out |
| Asks for a story with an output | Does it name every key of a JSON object, a file and an error detail? | Name each key that is missing. Settle a key of an output or of a file with the user: the agent must not choose it. Choose an error code and the keys of its detail yourself, and list them. |
| Asks for a story that stores the name of something outside KanthorD, such as a git address, a branch or a model | Does the command ask that system whether it exists, before it stores the name? | Add the check to the story, with its error code and with how a test stands in for that system |
| Asks for a story that builds something a later story or a later epic calls, such as the operations of a store | Is every operation written as code, with the type of each parameter and of each result? | Write the interface and run the checks of the repository on it. Show it whole and settle it with the user. The agent must not choose its names. |
| Asks whether an interface is ready to be shown or settled | Which other system must implement it, also one that a later epic builds? Read the roadmap for it. | Name that system. For each operation, say what the system does it with, and name each operation that it cannot do in that way. |

## 1. Goals

Before the whole, check each goal and each Key Result of the epic against the roadmap: what does it name, and does this epic or an earlier one make it?

- **A goal that names what only a later epic makes is a fault of the roadmap.** An example is "every status" when a later epic makes some of them. Show it to the user first, with the narrower goal that this epic can reach. Plan nothing on it before the user changed it.
- **Never plan around such a goal:** no test that fakes what the later epic makes, and no question about a detail that makes the goal fit.

## 2. Whole

Show these in this order, before any question about a detail, each part marked as agreed or proposed:

- The goals of the epic, as its plan file has them: the Objective, each Key Result, and each supportive goal with its key.
- What the user sees when the epic is finished: real commands with their output.
- The files and folders that exist then.
- The stories, one line each, with the goal that each one serves.

The goals stand before every list of stories, in each session: also when a session continues the plan of an epic, and when the stories are shown for the approval. The user judges each story against its goal, and a key alone does not say what the goal is.

## 3. Lessons

- Give the reading to workers with a fresh context: one for each earlier version and each question. Give them the whole from step 2.
- Ask what was added late and what it cost, what was tried and dropped, and what broke.
- A choice that the user approved before is reused when it fits. Something that is missing gets a new choice.
- Only the user refuses a finding. List every rule, check and system that an earlier version had and the whole lacks, each with your recommendation, and ask for a yes or a no. "Not needed yet" is your recommendation, not the decision.
- Check the main claims yourself before you build on them.
- A rule that is reused from an earlier version is taken from its definition. A worker reads its code or its config, not its name.

## 4. Choices

Show one table: the purpose, the choice, where it comes from, and the epic that first needs it.

- Try the candidates on the real cases of this epic, and show the result. A choice that was never run is a guess.
- A choice for a later epic is only expected. It is confirmed in its own epic.
- A new dependency names what Node has and what that lacks.

## 5. Contracts

A contract is what others depend on: a record, a config, a file format, the output of a command, and an interface that other code calls.

- Write each contract into `docs/reference/` on the branch of the plan.
- Show a structure whole, with a real value for each key.
- Write an interface as code, an `interface` of TypeScript with the type of each parameter and of each result. Run the checks of the repository on it before you show it.
- Name every system that must implement an interface, also one that a later epic builds, such as the S3 store. For each operation, name what that system does it with, from its documents, and what an interrupted call leaves there. Show this with the interface.
- Name a parameter and a result for the idea that it carries. When the idea comes from a known system, such as the version check of Elasticsearch, use the term of that system.
- Walk the user through the contracts with the `grilling` skill, one at a time. Only an explicit yes settles one, and a yes to one contract settles no other one, also when a round asked about several.
- After the yes, run `node .agents/skills/planning-story/scripts/contracts.ts settle <plan file> <contract>` with the contract that the yes was for. It writes that contract into the part `## Contracts` of the plan file and keeps the other lines.
- A contract that changes later, also after the review, is shown and settled again.

## 6. Decisions

Use the `grilling` skill. Order the questions by their effect on the goal.

After a decision or a changed format, search the documents and the scripts for what it makes wrong. Correct each place, or name the story that does.

When an answer of the user adds work, such as a new check or a new system, go back to step 2 and show the whole again.

## 7. Map

One table: each Key Result and each supportive goal, its outcome so far, its story, and whether it is clear. Then look for these gaps:

| Gap | Question |
|---|---|
| Start | Can the first story start on the code of today? Do the setup and the regression commands work there? |
| Reach | Where does each rule or feature apply, and where not? |
| Proof | How is each thing tested, and what does the first test need? |
| Order | Does a story need something from a later one? |
| Needs | Does each story have what it uses, such as the package it imports and the exception of its rule? It comes no later than the story. |
| By hand | What is done by a person and not by a story: a login, a setting, a document? |
| Unverified | What can no command verify, and who looks at it? |
| Old code | Which existing code breaks a new rule, and which story repairs it? |

Repeat steps 6 and 7 until no gap is open. Run the gaps again when a story is added, merged, moved or changed.

## 8. Stories

[A good task](../../../docs/explanation/good-task.md) has the rules, and [the plan](../../plan/README.md) has the format.

Write the stories into the part `## Stories` of the plan file, on the branch of the plan. The size check and the review read them there, and nothing on that branch is approved before step 10.

Before you write the first story, also when the user calls the list agreed:

- Check the list of stories against the gaps of step 7.
- Show the row of step 4 for every purpose that needs a tool, such as a format, a protocol or a parser. A choice is never made silently inside a story.

A story:

- serves one supportive goal, and every supportive goal has a story
- is small enough for the agent to finish in one go: its Requirement has at most 900 words, and it has at most 7 Criteria. That is the largest story that ever finished. `node .agents/skills/planning-story/scripts/size.ts <plan file>` counts both and refuses a larger story, and no task record is made and no review starts while it refuses. Split a larger story.
- leaves the target branch working
- needs only what is in its record or in the repository

Its Requirement says:

- what exists today. Run it or read it first: a wrong fact misleads the agent more than a missing one. For a later story, today is what the Build of the stories before it states.
- what to build: the files, the exact commands, inputs, outputs, exit codes and error codes. Name every output with its keys: a JSON object, a file, an error detail. An agent that chooses a key of an output or of a file takes a one-way decision. An error code and the keys of its detail are two-way: choose them, and list them with what you decided yourself.
- what is not in this story
- which two-way decisions the agent may take

Its tasks:

- One task is one behavior and one command.
- Each task gets its own test file, which the command names. A command that selects a test by its name passes when no name matches.
- Run every command on the target branch: it fails today. Run the regression commands: they pass today.
- What no command can check stays in the Requirement.

Try each command and each rule on a case where right and wrong differ: one that must pass and one that must fail. Then try to break it.

When a story adds a rule, its Requirement names every existing file that breaks the rule and every existing test that the rule breaks, and says that this story repairs them. An exception for old code needs the yes of the user.

## 9. Review

Start one review as the `planning-review` skill says, for all stories of this plan together. Its reviewer has a fresh context and only what is written, like the agent that gets a story.

- Check each finding before you act on it.
- Correct what is two-way. A correction can reopen an earlier step.
- Bring what is one-way to the user with the `grilling` skill.

## 10. Approval

Show:

- every story with all its tasks
- the findings of the review, also each one that you refused, with the reason
- every decision that you took yourself, with its reason
- every part of the whole that was marked proposed, with the yes that settled it, and every document of `docs/reference/` that the plan adds or changes
- what no task verifies
- what must happen before the first story runs, and who does it

Only an explicit yes approves, and it approves the text that the branch has then. A story that changes after the yes is shown again. After the yes, the pull request of the plan is merged, and the `managing-project` skill creates the records from the merged plan file.

## Signs that the planning is off

| Sign | Go back to |
|---|---|
| The user asks which library or tool is used | 4. Choices |
| The user asks whether an earlier version had something useful | 3. Lessons |
| The user asks how the goals and the outcome fit | 7. Map |
| An answer adds a system that nobody listed | 2. Whole |
| You ask about a detail, and the user asks for the whole | 2. Whole |
| A goal or a Key Result names what only a later epic makes | 1. Goals, and the roadmap with the user |
