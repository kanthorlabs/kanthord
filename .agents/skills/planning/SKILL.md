---
name: planning
description: How to decide what a system is, before anyone builds it. Read it whenever a request shapes a design or a plan, even a small one - defining, adding, removing or naming a field, record, status, step, role, permission, id or error; starting a layer or phase of a plan, even an approved one; saying what comes next; or calling a design finished. Not for writing code of an approved task or for questions about a tool.
---

# Planning

Nine steps from a goal to approved tasks. Do them in order, and start a step when the one before it is finished. A step may reopen an earlier one: say so, correct it, and check what was built on it.

| Step | Do | Finished when |
|---|---|---|
| **1. Goal** | Define each word of the goal, the scope, and who touches the work | A test or a number can decide it |
| **2. Lessons** | Read earlier systems and our tools for rules, conventions and failures | We know what to reuse, apart from their code |
| **3. Story** | Follow one piece of work from start to end, including review, crash and a lost worker | Every status has a way in, a way out and someone who changes it |
| **4. Core** | Define the one entity that the goal depends on, then try it with a real run | The run worked, and the user agreed to every property |
| **5. Map** | List the other entities with one line on why each exists, then define them one by one | Each fact has one owner, and the finished entities still hold |
| **6. Method** | Decide who builds, in what unit, who approves and what verifies it | One small piece went through it |
| **7. Roadmap** | Show all layers, with their goals and what each one lets us stop doing by hand | No layer needs something from a later one |
| **8. Layer** | Show the whole layer, settle the one-way decisions, then write the tasks | The user approved every task |
| **9. Look back** | After each layer, compare the result with the plan and correct the rest | The goals of the next layer still hold |

Steps 8 and 9 repeat for each layer.

## Check before you answer

Small requests hide the mistakes that cost the most. A request names one file, and the mistake is often in another. So first list the files of the project, and read its goal, its plan and its notes. Then say what you find before you do what was asked, also when the user approved it already.

| The user | Check | Then |
|---|---|---|
| Adds something | Who reads or uses it now? | Nobody: recommend to leave it out, and say when it comes back |
| Removes something | Which part of the goal did it protect? | Do it, say what is not covered now, and note it as open |
| Asks for a name, an id or a format | Which form exists already, also in old systems? | Use that form and say where it comes from |
| Lists statuses, or builds on them | Does each one have a way out? What happens when the person or machine that holds the work never comes back? | Name each gap before you build on the list |
| Starts a layer or a phase | Read the whole plan: does any part need something from a later part? | Propose the right order first |
| Defines a record | Does another record hold the same fact? | Show the whole record with a realistic value for each property, never `?`, and mark each one as agreed or proposed |
| Says it is finished | What is open, undefined or only "as drafted"? | List it |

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

## Changing this skill

[eval/README.md](eval/README.md) says how to measure it. Measure before and after each change.
