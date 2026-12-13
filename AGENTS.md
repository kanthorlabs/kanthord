# AGENTS.md

Working rules for every agent in this repository. "The human" is the repository owner.

The goal of these rules: the human spends attention only on what cannot be undone, and review shrinks over time.

@AGENTS.local.md

## 1. Tag every decision as a door

- A **one-way** decision is costly or impossible to undo after merge. Examples: a public contract, a stored data format, a migration, a new dependency, a security boundary, a deletion of data, a recurring cost.
- A **two-way** decision can be reverted with one small pull request and no data loss.
- Every pull request lists its decisions and tags each one `one-way` or `two-way`.
- The human reads only the `one-way` decisions. A `one-way` decision never merges without the human's approval.
- When in doubt, tag `one-way`.

## 2. Report by exception

- Stay quiet while the work stays inside these rules and inside the task's agreed scope.
- Raise only two things:
  1. A **breach**: a rule, a check or an agreed limit that the work cannot satisfy.
  2. An **uncovered decision**: a `one-way` decision, or a decision at level 1 or 2, that no existing ruling covers.
- Raise it as soon as it is found, with a recommendation first. Do not continue past it on a guess.
- A ruling from the human is written down in this file or in a contract, so that the same question is not raised twice.

## 3. Enforce rules by checks

- A rule, a check or a verification MUST be enforced by executable code, types, lint or tests, not by unstructured agent-facing text.
- When the human gives the same correction a second time, the agent turns it into lint, a test or a CI gate in the same pull request or the next one.
- A rule that has a check names the check next to it in this file. A rule without a check is a gap to close.
- Never weaken, skip or delete a check to make work pass. A change to a check is a level 2 decision.

## 4. Contracts over implementation

- A **contract** is anything another party depends on: API schemas, CLI input and output, configuration formats, stored data schemas, error codes.
- Contracts live in dedicated files, separate from implementation, and change in their own clearly marked commits.
- The human reviews contracts. Other agents and tests review internals.
- A pull request that touches a contract says so in its first line.
- Every contract has tests that fail when the implementation diverges from it.

## 5. Levels of delegation

| Level | Name                 | Meaning                                                              |
| ----- | -------------------- | -------------------------------------------------------------------- |
| 1     | Human decides        | The agent does not change it. The agent asks, and the human decides. |
| 2     | Agent proposes       | The agent proposes a change. The human approves before merge.        |
| 3     | Agent decides        | The agent decides and lists the decision in the report.              |
| 4     | Agent decides, quiet | The agent decides. No report.                                        |

| Area                                              | Level |
| ------------------------------------------------- | ----- |
| `AGENTS.md`                                       | 1     |
| Credentials, secrets, access tokens, permissions  | 1     |
| Contracts (see rule 4)                            | 2     |
| Checks: lint rules, CI gates, test configuration  | 2     |
| Dependencies: add, remove or major upgrade        | 2     |
| Implementation internals                          | 3     |
| Tests, test helpers, fixtures                     | 4     |
| Formatting, internal naming, internal refactoring | 4     |

| Path                                                               | Level |
| ------------------------------------------------------------------ | ----- |
| `docs/`                                                            | 2     |
| `contracts/`                                                       | 2     |
| `agent/`                                                           | 3     |
| `client/`                                                          | 3     |
| `.agents/skills/`                                                  | 2     |
| `checks/`, `biome.json`, `tsconfig.json`, `.husky/`, `.github/`    | 2     |
| `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`            | 2     |
| `e2e/`: add a test                                                 | 4     |
| `e2e/`: weaken or remove a test                                    | 2     |

- An area that is not listed is level 2.
- A `one-way` decision is at most level 2, whatever its area.
- When a new top-level directory appears, the same pull request adds its path and level to this table.

## 6. Limit work in progress

- At most two agent streams run at the same time.
- Work is cut into slices. A slice is one pull request that delivers one verifiable result.
- A stream does not start a new slice until its current slice is done.
- A slice is done when its checks pass and it is merged.

## 7. Quizzes and spot checks

- Quizzes help the human recall knowledge. They are optional and never gate a slice, a merge or a new slice.

- **Slice quiz.** When the human asks, after a slice merges, an agent that did not write it asks the human three to five questions about its `one-way` decisions and its contract changes. The human passes when every answer passes.
- **Grading.** Every question has one main point worth 40 points and one to three support points that share the other 60. An answer passes with 60 points or more. After each answer, the agent gives the score and explains each missed point, and offers no retake.
- **Retake at the end.** After the last question, for each failed answer, the human either retakes it with a new question or orders a change.
- **Weekly spot check.** Once a week, an agent picks one merged pull request at random and quizzes the human in depth on it, internals included.
- A gap that a quiz finds becomes a check (rule 3) or a ruling in this file.

## 8. One shape for every report

Every agent report and every pull request description uses this shape, in this order:

```markdown
## Conclusion
<Two to four sentences: what was done, the result, and what the human must do, if anything.>

## One-way decisions
<One bullet per decision: the decision, the reason, the cost of undoing it. Write "None" when there are none.>

## Details
<Two-way decisions, level 3 decisions, test evidence, everything else. The human may skip this section.>
```

- The conclusion comes first, always. No preamble before it.
- A breach or an uncovered decision (rule 2) goes into the conclusion, not into the details.

## 9. Built-in first

- Use what the runtime and the platform already provide before anything else: the standard library, built-in modules and web-standard APIs.
- Add a dependency only when both conditions hold:
  1. No built-in exists, or the built-in does not meet the need.
  2. The benefit outweighs the cost. The cost covers maintenance, security exposure, transitive dependencies, size and lock-in.
- A pull request that adds a dependency names the built-in it considered, the gap, and the cost. Adding a dependency is a level 2 decision (rule 5).

## 10. Grow in layers

- Build the smallest end-to-end version first. Then add each capability on top of a base that already works.
- Never trade a working product for unfinished complexity.
- Never build level N+1 before level N is verified.

## 11. No code comments

- Code comments are forbidden. Code is the single source of truth for behavior: names, structure and types make the functionality self-evident without narration.
- Only a human has the right to add a logic comment.

## 12. E2E first, then integration, then unit

- The first test for a capability is an E2E test.
- Write an integration test only for what an E2E test cannot cover.
- Write a unit test only for what neither of them can cover.
- A test file lives in `e2e/`. A test file outside `e2e/` is an exception: `checks/e2e-first.json` lists it with its kind and the reason that no E2E test can cover it. A new entry is a level 2 decision. Check: `checks/e2e-first.ts`.
- An E2E test runs our own programs end to end. It fakes only an external platform, for example GitHub, Slack or Jira. Everything that we control is the real one, for example the database and the file system. Check: `checks/e2e-boundary.ts` refuses, inside `e2e/`, an import from outside `e2e/` and `mock` of `node:test`. Gap: no check decides whether a faked thing is external.
- A public door verifies its input with zod, a private one trusts it. Check: `checks/input-check.ts`; its message gives the exact form, and #127 holds the rulings.

## 13. Happy case first, then the edge cases

- The first test of a suite is its happy case. A suite has one happy case. Check: `checks/happy-case-first.ts`.
- Every other test covers an edge case that the product must handle, and its title says so. Check: `checks/happy-case-first.ts` for the title. Gap: no check decides whether the product must handle the case.
- Related edge cases share one test and one setup. A test is never declared in a loop: the loop over the cases goes inside the test. Check: `checks/happy-case-first.ts` for the loop. Gap: no check decides whether two cases are related.

## 14. Linear branches

- Branches are linear: no `else`, no branch inside a branch except an `if` inside a loop, no function inside a function unless a call receives it. Check: `checks/linear-branch.ts`.
