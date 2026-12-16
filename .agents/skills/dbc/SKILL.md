---
name: dbc
description: Verify a contract of this repository with Design by Contract. Write the preconditions, the postconditions and the invariants of each operation as clauses, try to break each clause with a probe that runs the real code, and write each broken clause as a finding. Use it when the human asks to verify, check, review or attack a contract, names DbC, a precondition, a postcondition or an invariant, or before a slice builds on the contract of an earlier slice.
---

# /dbc

Usage: `/skill:dbc [<slice document> | <contract file>]`

- **With an argument:** check the contract that the document or the file defines.
- **With no argument:** check the newest slice under `.agents/plans/<plan-name>/` whose status says that it is built.

The skill changes no tracked file. Everything that it writes is under `.dev/`:

| Path | Content |
| ---- | ------- |
| `.dev/dbc/<name>/probe.ts` | The clauses and their probes. `<name>` names the contract, for example `slice-1`. |
| `.dev/dbc/<name>/report.md` | What the probes observed. The script writes it. |
| `.dev/findings/F<nn>-<slug>.md` | One file for each finding. |
| `.dev/findings/README.md` | The table of all findings. |

## Terms

- **Operation.** Anything that a caller runs or a schema accepts: an exported function, a schema, a command. A step that two parties take together is an operation too, for example "the worker writes a record directory while a reader reads the root".
- **Clause.** One sentence about an operation that a run can decide. Its kind is one of three:
  - **Precondition:** what must be true before the operation runs. The operation refuses the rest.
  - **Postcondition:** what must be true after the operation ran.
  - **Invariant:** what must stay true at every moment, across records, across operations and across time.
- **Basis.** A clause is `stated` when a file of the repository says it. A clause is `implied` when no file says it and a caller relies on it all the same.
- **Probe.** One input that tries to break a clause, with the result that the clause expects.
- **Finding.** One cause that breaks one or more clauses.

## The one rule

**The report is the only evidence.** A finding holds only what a probe observed. Never write "this would fail" from reading the code. Write the probe, run it, and quote the line of the report.

Follow the steps in order.

## 1. Start from what is there

An earlier run may have left its result under `.dev/`. Do not start again from nothing, and do not stop at what is there.

- **`.dev/dbc/<name>/probe.ts` is there:** keep it. Run it before anything else, and never copy the example over it. Add your new clauses to it.
- **`.dev/findings/` holds findings:** read every file. An open finding is fixed when every probe of its clauses shows `held` now, with no change to the probes. Change its line to `- Status: fixed, <date>`, here and in `README.md`, and keep the file. Do not write a finding a second time: step 9 says how to add to one.
- **An old probe is `broken` or `invalid` now:** read the rulings of the slice document first. Three cases look the same in the report and are not the same.
  - A ruling changed the rule since the probe was written. The probe is out of date: change its `expected`, its input or its quote to the rule of today. This is no finding and no regression.
  - A file that the probe changes or that a clause quotes moved, or its text changed. Change the probe, or the `source` and the `quote` of the clause. The plan moved from `docs/plan.md` to `.agents/plans/kanthord.md`, and its slices from `docs/slices/` to `.agents/plans/kanthord/`.
  - The probe is broken against the rules of today. Only this one is a finding.
- **A ruling settles a finding with no fix:** the ruling says that the behaviour is wanted, or that the limit is accepted. Change the line of the finding to `- Status: accepted, <date>, <the ruling>`, here and in `README.md`, and keep the file. Turn its probes round, so that they expect what the ruling says. An accepted finding stays accepted: its probes hold because they were turned round, not because of a fix. Never remove a finding file: the weekly report takes a removed file for a mistake.
- **Then do steps 2 to 7 in full, as if no probe file was there.** A run that only runs the old probes again is not done. An earlier run never found everything: the last section of this file gives the numbers. Read the contract again, write the list of operations again, and write clauses that the probe file does not have yet. The end of the report says where the old probes did not look.
- **Nothing is there:** go on with step 2.

## 2. Read the contract in full

Read every source before you write a clause.

- The slice document: the table of rulings, each record table, the layout, the commands, the scope, the table of test cases.
- The rulings of its plan `.agents/plans/<plan-name>.md` that the slice names, and `docs/vocabulary.md`.
- Every file of the contract under `contracts/src/`, tests included.
- Every example under `contracts/example/`.
- The E2E test of the contract under `e2e/`. It shows what a test already covers. Do not repeat it. Look for what it leaves out.

## 3. List the operations

Write the list first. A list for slice 1 has about twelve operations. Take all four groups:

- Every exported function.
- Every schema.
- Every command.
- Every step that two parties take on the same files, or that needs two writes. For example: "the worker adds an evidence to an execution that runs, while a reader reads the root". A contract between two programs always has at least one.

Use one name for one operation in every clause. The report groups by that name.

## 4. Write the clauses

For each operation, answer three questions. Each answer is one clause.

**Preconditions. What does the operation refuse, and what does it take on trust?**

- Each sentence of the contract that refuses an input is one clause. Each row of a record table is one clause for its column.
- Each thing that the operation takes from its caller without a check is one clause. Take each pair of its arguments: must the two belong together? Take each list: must it hold only the items of one owner?
- Each thing that it takes from the machine without a check is one clause: a path that must be a directory, an option that must be known.

**Postconditions. What does the result promise?**

- Every failure is an error code, never a stack trace. Every exit code has one meaning.
- A parser returns every part of its input, and no part is changed. Give it an input with every part that its form allows: a user, a password, a port, a query. Then let `judge` look for each part in the result.
- What one operation writes, the other one reads, with the same meaning. Write and read. Parse and print.
- What a command creates, the reader accepts. Run the command in each state that it accepts: an empty directory, a directory with other files.

**Invariants. What stays true?**

- Each sentence of the contract with one of these words is one clause: never, always, every, each, only, at most, one, the same, both ways, in the order, last, no.
- Across the forms of one value: in memory, in a file, in the database.
- Across the places that take the same kind of value. When one column refuses a thing, every column of that kind refuses it.
- Across the columns of one record. Take each pair of columns that can be absent or empty: which of the four cases can happen in the real world? For example, an execution that still runs and already holds an error.
- Across records. Take each value of a status and each column that can be absent: which other records can exist with it? For example, a task that no worker can take, and an execution of it.
- Across time. When a change takes two writes, the invariant holds between the two writes too.
- Across the document, the examples and the code. The three say the same.

For a `stated` clause, copy the words of the file into `quote`. The script refuses a quote that the file does not hold.

## 5. Write the probes

A clause has at least two probes:

- **A control.** The nearest input that keeps the clause. For a limit of 253 characters, the control has 253 and the probe has 254. Build such an input from its length in code, and do not count by hand. When the control and the probe give the same result, the probe is wrong.
- **One probe for each way to break the clause.** Take the ways from this table. Go through the whole table for every operation. Each probe names its way in the key `way`.

| `way` | Way to break a clause | Examples |
| ----- | --------------------- | -------- |
| `form` | Another form of the same value | `""`, whitespace and `null`. `1`, `1.0` and `0x1`. Another spelling of a heading. `%2e` for a dot. Upper case. A slash at the end. A byte order mark. `\r` and U+2028 for a line break. |
| `rewrite` | The text that is checked is not the text that is used | A parser rewrites the input before the check, and another program later gets the raw text. Ask that program for its answer and compare. Do not skip this: `git check-ref-format` for a position, `git ls-remote <address>` with hosts under `.invalid` to see which host Git asks for. Also an input in a form that only the other program knows, and a path with `<symbolic link>/..`. |
| `door` | The same rule, another door | A value enters by four doors: a record file through the reader, a row in memory through `<Schema>.parse`, a row through the writer, and the command. Try each door for each rule. A row in memory can hold what no file holds. A rule on one column: try each other column that takes the same kind of value. |
| `pair` | A pair that cannot be | Two arguments of one function that do not belong together. Two columns of one record in a combination that the real world does not have. Two records that cannot both exist, for example a task that no worker can take, and an execution of it. |
| `order` | Count and order | For "at most one", "last" and "in the order": two of them, the special one not at the end, two that overlap in time, the list in reverse. |
| `moment` | The moment in between | For a change of two files: the state after the first write, in each order. The temporary file of an atomic replace. |
| `example` | Document against example against code | Each sentence about the layout, against each example directory as it is. |
| `machine` | The machine | Go down every level of the layout: the root, a table directory, a record directory, a record file, the runtime file, `file/` of an execution, a linked file. At each level: a file where a directory is expected, and a symbolic link in its place. An unknown option. A command in a directory that already holds other files. |
| `limit` | Limits | For each number column: zero, a negative number, the maximum plus one, a huge number. For each text column: a text that the real world gives and the format cannot hold, for example the output of a command with a line that Markdown reads as a heading, and the output of a command that prints nothing. A value that the schema cannot hold, for example the exit code of a process that a signal killed. |
| `key` | Hostile keys | `__proto__`, `constructor`, in each map that a file fills. Look at the result: is the key refused, or is it gone without an error? |
| `unlisted` | What nothing lists | A file, a symbolic link or a record that sits in a directory and that no record names. |

### The probe file

When no probe file is there, copy `.agents/skills/dbc/example/probe.ts` to `.dev/dbc/<name>/probe.ts` and change the import paths: from there, the script is `../../../.agents/skills/dbc/script/probe.ts` and the contract is `../../../contracts/src/...`.

The file exports `clauseList`. Each clause has these keys:

| Key | Value |
| --- | ----- |
| `operation` | The name of the operation. |
| `kind` | `precondition`, `postcondition` or `invariant`. |
| `statement` | The clause in one sentence. |
| `basis` | `stated` or `implied`. |
| `source` | For `stated`: the path of the file, from the root of the repository. For `implied`: one or two sentences that say who relies on the clause, and why. |
| `quote` | For `stated` only: words copied from the source file. |
| `probeList` | The probes. |

Each probe has these keys:

| Key | Value |
| --- | ----- |
| `name` | The input, in words that a reader of the report understands without the code. |
| `way` | `control`, or the way of the table above that the probe takes. |
| `expected` | `returned` when the clause wants the operation to accept the input. `refused` when the clause wants an error code. |
| `run` | A function that runs the real operation and returns its result. It does not catch the error of the operation. |
| `judge` | Optional. A function that gets the returned value, or the list of error codes, and returns `true` when the clause holds. Use it to compare two results, or our answer with the answer of another program. |

The script decides what happened:

| Observed | When |
| -------- | ---- |
| `returned` | `run` returned a value. |
| `refused` | `run` threw a `KanthordError`, an `AggregateError` of them, or a zod error. For `runCommand`: the command printed only lines with an error code, or the usage text with exit code 2. |
| `crashed` | The operation threw any other error. For `runCommand`: a stack trace. A crash always breaks the clause. |
| `invalid` | The probe itself failed: an error from the lines of the probe file, a helper that did not find its text, a quote that the source does not hold. |

The helpers of `script/probe.ts`:

| Helper | What it does |
| ------ | ------------ |
| `copyOf(directory)` | Copies a directory, for example an example root, to a temporary place and returns the path. The copy goes away when the script ends. |
| `emptyDirectory()` | Returns a new temporary directory. |
| `fileListOf(directory, prefix)` | The files and the directories of a directory whose name starts with the prefix, in order. For example the record directories of a table directory. |
| `fileOf(directory, prefix)` | The first of them. |
| `replaceIn(file, { from, to })` | Replaces a text in a file. The probe is `invalid` when the file does not hold the text. |
| `runCommand(file, argumentList)` | Runs `node <file>` with the arguments, as a user does. |

Change a copy, never a file of the repository.

## 6. Run the probes

```
node .agents/skills/dbc/script/run.ts .dev/dbc/<name>/probe.ts > .dev/dbc/<name>/report.md
```

- Run early and often. Write the clauses of two or three operations, run, read, and go on.
- The first lines of the report give the count of the probes and of the clauses. Use these numbers wherever you name a count.
- Exit code 1 means that a probe or a clause is `invalid`. A quote that the source does not hold makes its clause `invalid` and leaves its probes out of `Invalid:` in the first line. Fix the probe or the quote and run again, until the report holds no `invalid`.
- Read every `broken` line. For each one, open the code and find the line that causes it. When the cause is in the probe, fix the probe. Compare with the control: the two inputs differ in one thing only.
- A clause that names the rule of another system holds what that system does: Git, Kubernetes, CommonMark, YAML. Ask the system when it is on the machine. When it is not, read its rule again before you call the clause broken, and say in the finding that no run asked the system. For example, Kubernetes limits the whole prefix of a label key to 253 characters and does not limit one part of it.
- Check each `broken` clause against the rulings and the scope of the slice. When a ruling says that the behaviour is wanted, the clause is wrong: remove it. When the scope leaves the matter to a later slice, keep the clause and call the finding a known gap.

## 7. Go round again

One round finds the plain cases. The next round finds more. The end of the report says where to look.

- **"Ways and kinds".** The first list gives each way and the operations that have a probe of it. `NO PROBE` means that nothing tried the way: add probes. Then, for each way, name the operations that are not in its line and ask whether the way fits them. The second list gives each operation that has no clause of a kind: add the clause.
- **"Sentences of the sources that no clause quotes".** It lists the sentences of the documents that you quoted from, with words such as "never", "at most", "every", "only", "the same" and "in the order", that no clause covers. Go through the whole list. Write a clause for each sentence that a run can decide and that no test covers yet.
- For each broken clause, look for the same cause in another place, and add a probe there.
- Stop when a round adds no broken clause, no way says `NO PROBE`, and the list of sentences holds none that a run can decide. Say in the report which lines you left, and why.

## 8. Group the report into findings

One finding is one cause. Several clauses with one cause are one finding. One clause with two causes is two findings.

Give each finding three marks:

- **Severity.** `breach` when a `stated` clause is broken. `gap` when only an `implied` clause is broken. `known gap` when the scope of the slice leaves it out.
- **Door of the fix**, by `AGENTS.md` rule 1. A fix that makes a schema or a reader refuse what it accepted before is `one-way`.
- **Needs a ruling.** Yes, when the fix has two reasonable forms and the documents do not choose.

Recommend by the ruling "sanitize first" of `.agents/plans/kanthord.md`: a fix first removes what carries no meaning, and refuses only what is still invalid after that. Whitespace at both ends of a value, a blank line around a text and a byte order mark carry no meaning. Recommend a refusal for a space at the end of a name only when you can say what the space means. A change of a letter, of a path or of an order is not sanitizing: there the fix refuses.

## 9. Write the findings

Read `.dev/findings/` first. When a finding with the same cause is there, add your rows to its table and do not write a second file. Number a new finding after the highest number in `.dev/findings/`. Write one file for each, `.dev/findings/F<nn>-<slug>.md`:

```markdown
# F<nn>: <the finding in one line>

- Status: open
- Found: <date>, by the DbC check of <name>
- Severity: <breach | gap | known gap>
- Operation: <the operations>
- Kind: <precondition | postcondition | invariant>
- Area: <path and its level in the delegation table of `AGENTS.md`>
- Door of the fix: <one-way | two-way>, and why

## Clause

> <the quote of a stated clause>

Source: <file>. For an implied clause: the statement, and who relies on it.

## Observed

| Probe | Expected | Observed |
| ----- | -------- | -------- |
| <the name of the probe> | <refused> | <what the report shows> |

## Cause

- <file and line, and what the line does>

## Recommendation

- <the smallest change that makes the clause hold. Sanitize first, then refuse what is still invalid>
- To rule: <a question for the human, when the fix has two forms>

## Tests to add, E2E first

- <the test file, the suite, and the case>

## Reproduce

`node .agents/skills/dbc/script/run.ts .dev/dbc/<name>/probe.ts`

Look for the clause: "<statement>"
```

Then write `.dev/findings/README.md`: one row for each finding with its severity, its door, whether it needs a ruling and its status. Below the table, list the clauses that held, and give the order in which to fix.

## 10. Report

Report in the shape of `AGENTS.md` rule 7.

- **Conclusion:** how many clauses and probes ran, how many findings, and which findings need a ruling before the next slice. Copy each number from the first lines of the report: `Probes: ... Held: ... Broken: ... Invalid: ...` and `Clauses: ...`. Never count lines yourself.
- **One-way decisions:** none made. Name the findings whose fix is one-way.
- **Details:** one table of the breaches and one list of the gaps, each with the probe, what it observed and the recommendation. Then the clauses that held.

Do not fix a finding. A contract is level 2: the human approves the change before merge, and each fix is its own slice with its own tests.

A finding and a report are public (plan ruling 47). Never write the value of a credential, a key or a token into a probe, a finding or a report. Name the place where it is, and not its value.

## One run is not the whole answer

Two runs of this skill on the same contract do not find the same things. In the evaluation of the skill on slice 1, two runs with the same text found 48 items together and shared 34 of them. Each found things that the other did not. When the contract matters, run the skill a second time in a new session. Step 9 adds the new rows to the findings that are already there.
