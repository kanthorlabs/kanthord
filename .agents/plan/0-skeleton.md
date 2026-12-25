# Skeleton

## Objective

A program refuses a bad change, so no reader has to find it.

## Key Results

- `kanthord --version` prints the version, and an unknown command ends with its error code and exit code.
- Every check listed in section 2 of `AGENTS.md` refuses a bad example and accepts a good one.
- A commit that breaks a check is refused without anyone starting the check.

## Supportive goals

| Key | Goal | Without it |
|---|---|---|
| `command` | The `kanthord` command runs: `--version`, `--help`, error codes, exit codes | There is no program to check |
| `code-checks` | Code checks: types, size, branches, parameters, comments, suppressions, blocking calls, boundaries | The agent's code gets worse with every task |
| `test-checks` | Test checks: place, order, fakes, clocks | Tests pass without proving anything |
| `commit-check` | Commit messages are checked | The history breaks our rules |
| `skill-check` | A skill with an evaluation is measured after its text changes | A skill gets worse and nobody sees it |
| `automatic` | The checks run by themselves before a commit | Someone has to remember them |

## Skill changes

No step is replaced. Every later task is verified by all the checks.

## Not in this epic

- Any command that reads or writes a record

## One-way decisions

Not planned yet.

## Two-way decisions

Not planned yet.

## Stories

Not planned yet.
