---
name: planning-epic
description: Read this first whenever a request adds, removes, names or defines a part of a design or of a plan, also when it is one line and looks finished - a field, a record, a status, a step, a role, a permission, an id, an error and its name, or a format; a roadmap, its epics or its phases, their order, their goals or their measures; what comes next; or whether a design is finished. A small change of a record or of a plan, and a new name, hide the mistakes that cost the most, so read it before you answer. It says how to decide what a system is and in which epics it is built, from an idea to a roadmap. Not for a change of code, such as a rename in a source file or an approved task. Not for breaking one epic into stories or tasks, which is `planning-story`. Not for questions about a tool.
---

# Planning epics

Nine steps from an idea to a roadmap: an ordered list of epics. An epic is one part of the system that is built and verified as a whole. Do the steps in order, and start a step when the one before it is finished. A step may reopen an earlier one: say so, correct it, and check what was built on it.

| Step | Do | Finished when |
|---|---|---|
| **1. Goal** | Define each word of the goal, the scope, and who touches the work | A test or a number can decide it |
| **2. Lessons** | Read earlier systems and our tools for rules, conventions and failures | We know what to reuse, apart from their code |
| **3. Walkthrough** | Follow one piece of work from start to end, including review, crash and a lost worker | Every status has a way in, a way out and someone who changes it |
| **4. Core** | Define the one thing that the goal names and depends on, part by part, then try it with a real run | The run worked, and the user agreed to every property |
| **5. Map** | List the other entities with one line on why each exists, then define them one by one | Each fact has one owner, and the finished entities still hold |
| **6. Method** | Decide who builds, in what unit, who approves and what verifies it | One small piece went through it |
| **7. Roadmap** | Show all epics in their order, each with its goals and what it lets us stop doing by hand | The roadmap passes the test below, and the user said yes to it |
| **8. Handover** | Write the roadmap and one plan file for each epic | `planning-story` can plan an epic from its file alone |
| **9. Review** | Start one review of these files with the `planning-review` skill | Each finding is corrected, decided by the user, or refused with a reason, and the user said yes to the roadmap as the review left it |

## The roadmap

It is finished when all of these hold:

- **Every epic has one primary goal:** one sentence that says what is true when the whole epic is done. Two goals joined by "and" are two epics.
- **Every epic has its supportive goals.** Keep one only when the primary goal fails without it, and say what fails. A goal that is only nice to have goes to a later epic or is left out.
- **No epic needs something from a later one.** Take each epic and ask what it uses: a record, a command, a service. All of it comes from an earlier epic.
- **Every Key Result is decided when its epic ends:** by a test, or by a command that is run after its last story is merged. What a later epic does with the result is no Key Result. A goal or a Key Result also names nothing that only a later epic makes: one about "every" or "each" of something, such as every status, covers only those that this epic and the earlier ones make.
- **Each epic ends with something that runs,** and says what we stop doing by hand after it.

## The handover

- The list of epics is the roadmap in `.agents/plan/README.md`. Each epic has one file there, such as `.agents/plan/0-skeleton.md`, with its primary goal and its supportive goals.
- The `planning-story` skill takes one epic file and fills in its decisions and its stories. Never write stories or tasks of an epic with this skill, and leave those sections of the file empty.
- After an epic is built, compare the result with the roadmap. Correct the epics that are left before the next one is planned.

## The review

The roadmap is finished after its review, not before. Start one review of the written files as the `planning-review` skill says. Its reviewer has a fresh context and only what is written, like the planner of an epic.

- Check each finding before you act on it.
- Correct what is two-way. A correction can reopen an earlier step.
- Bring what is one-way to the user with the `grilling` skill.
- Show the user the roadmap and the findings together, also each finding that you refused, with the reason.
- The yes of step 7 was for the roadmap before its review. Only an explicit yes to the roadmap that the review left finishes it. This skill ends there.

## Check before you answer

Small requests hide the mistakes that cost the most. A request names one file, and the mistake is often in another. So first list the files of the project, and read its goal, its plan and its notes. Then say what you find before you do what was asked, also when the user approved it already.

| The user | Check | Then |
|---|---|---|
| Adds something | Who reads or uses it now? | Nobody: recommend to leave it out, and say when it comes back |
| Removes something | Which part of the goal did it protect? | Do it, say what is not covered now, and note it as open |
| Asks for a name, an id or a format | Which form exists already, also in old systems? | Use that form and say where it comes from |
| Lists statuses, or builds on them | Does each one have a way out? What happens when the person or machine that holds the work never comes back? | Name each gap before you build on the list |
| Shows, approves or builds on a roadmap | Does it pass every point of the test above? | Name each epic that fails, and propose the right order or cut first |
| Defines a record | Does another record hold the same fact? | Show the whole record with a realistic value for each property, never `?`, and mark each one as agreed or proposed |
| Says it is finished, or hands an epic on | What is open, undefined or only "as drafted"? Was the roadmap reviewed, and did the user see the findings? | List it, and start the review before anything is handed on |

## In every step

- **Show the whole first:** the files, the commands or the full record, each part marked as agreed or proposed. Ask about details only after that.
- **Order the questions by their effect on the goal,** then by how hard they are to undo. A question that is easy to test is not more important.
- **Nothing without a use now.** When something is removed, write down the need behind it and when it comes back.
- **Only an explicit yes settles something.** Mark what you added yourself. Never call a design finished: list what is still open.
- **Look for what exists before you invent it:** the documents, earlier systems, the tools we build on, and standards.
- **Find facts yourself.** Read or run it before you ask, and before a design depends on it.
- **Ask in rounds** with the `grilling` skill. A question that depends on an open one waits for the next round.

## Signs that the planning is off

Stop and go back a step when one of these happens:

| Sign | Go back to |
|---|---|
| The user asks to see the whole, or why something was not discussed | The whole of this step |
| A rule keeps changing | The entity that it belongs to |
| A finished entity reopens | The map: which fact has two owners? |
| A field or a rule has no reader | Remove it |
| You invent a name or a format | Lessons |
| An epic cannot be split into stories | The roadmap: its goals are too thin or too many |

## Changing this skill

[eval/README.md](eval/README.md) says how to measure it. Measure before and after each change.
