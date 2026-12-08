# Slice 0: skeleton and gates

Status: ruled by the human. In progress.

## Result

One command, `pnpm run check`, passes on the clean repository and fails on each kind of violation. Every later slice builds behind this gate.

## Scope

In scope:

- Root files: `package.json`, `pnpm-lock.yaml`, `.gitignore`, `tsconfig.json`, `biome.json`.
- The gate: Biome (format and lint), the type check, the tests.
- The check for `AGENTS.md` rule 11 (no code comments).
- The E2E test of the gate itself, in `e2e/`.
- Git hooks, installed by husky: the gate and the branch name check before a commit, and the commit message check.
- The checks for a semantic commit message and a semantic branch name.
- The GitHub Actions workflow that runs the same checks on a pull request.
- The first commits.

Out of scope:

- Product directories. `contracts/`, `agent/`, `client/`, `server/`, `apps/` and `evals/` are created by the slice that first needs them (rule 10).
- Containers. Slice 2 adds the first one.

## E2E test, written first

`e2e/gate.test.ts` runs the real gate against temporary project directories that it creates. The repository therefore holds no file that breaks a rule and no path that the gate skips.

| # | Case | Expected |
| - | ---- | -------- |
| 1 | A clean project, and its tests run | pass |
| 2 | A line comment, a block comment, a doc comment | fail |
| 3 | A comment at the end of a file | fail |
| 4 | A suppression comment: `biome-ignore`, `@ts-expect-error`, `@ts-ignore`, `@ts-nocheck` | fail |
| 5 | Comment-like text inside a string, a template or a regular expression, and a `#!` first line | pass |
| 6 | A badly formatted file | fail |
| 7 | A lint error | fail |
| 8 | A type error | fail |
| 9 | A failing test | fail |

The same file runs real `git commit` commands in a temporary repository with the hooks installed.

| # | Case | Expected |
| - | ---- | -------- |
| 10 | `feat: add hat wobble` on branch `feat/#1-init` | accepted |
| 11 | `fix(server): refuse an expired lease` on branch `fix/#2-lease` | accepted |
| 12 | A semantic message on `main` | accepted |
| 13 | A message without a type, or with an unknown type | refused |
| 14 | A branch without an issue number, or without a type | refused |
| 15 | A commit that adds a code comment | refused |

## How the comment check works

A Biome JavaScript plugin walks every token of a file and reports each comment. A trial on Biome 2.6.10 gave these results:

- It reported line, block and doc comments, and a comment at the end of a file.
- It ignored comment-like text in strings, templates and regular expressions, and the `#!` line.
- **Gap:** a `biome-ignore` comment silenced the plugin for the next line and was not reported itself. The gate needs a second guard that refuses suppression comments. Case 5 proves it.
- A Biome GritQL plugin could not match comments in three attempts.
- The `typescript` 7 package has no scanner API in JavaScript, so a script on top of it is not possible.

## Rulings

| # | Decision | Ruling |
| - | -------- | ------ |
| D1 | Where pull requests live | `kanthorlabs/kanthord` on GitHub, remote `git@kanthorlabs.github.com:kanthorlabs/kanthord.git`. Each slice is one pull request, and GitHub Actions runs the gate. |
| D2 | Dependencies of this slice | Approved: the four in the table below. |
| D3 | Rows for the delegation table in `AGENTS.md` | Approved and added. |
| D4 | Human exception to rule 11 | None for now. The human grants permission to write a comment when one is needed. |
| D5 | Mechanism of the comment check | The Biome JavaScript plugin. The human accepts the limits of Biome in exchange for its speed. An agent reports each limit that the work reaches, and the human decides. |
| D6 | Package manager | pnpm. |
| D7 | Install scripts | pnpm does not run the install script of a dependency unless the project allows it. No dependency is allowed. Versions are exact. |
| D8 | TypeScript execution | Node 24 runs `.ts` files directly, with no build step. `tsconfig.json` sets `erasableSyntaxOnly`. |
| D9 | Local gate | husky installs the hooks on `pnpm install`. `.husky/pre-commit` runs the branch name check and `node --run check`, so pnpm installs and does not run the gate. `.husky/commit-msg` runs the commit message check. |
| D10 | Commit message | `<type>(<scope>): <subject>`. The scope is optional. The type is one of `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`. |
| D11 | Branch name | `<type>/#<issueNumber>-<alias>`. The type is one of the commit types or `feature`. `main` is exempt. |

### Dependencies

All six are development dependencies with exact versions.

| Package | Version | Built-in considered | Gap | Cost |
| ------- | ------- | ------------------- | --- | ---- |
| `@biomejs/biome` | 2.6.10 | None exists | Format and lint. Ruling 20 of the plan. | One binary per platform, no install script. |
| `@biomejs/runtime` | 2.6.10 | None exists | Types for the comment plugin. | Types only. Tied to the Biome version. |
| `typescript` | 7.0.2 | Node strips types but does not check them | The type check. | One binary. |
| `@types/node` | 24.19.4 | None exists | Types of the Node built-ins. | Types only. |
| `husky` | 9.1.7 | `git config core.hooksPath` | The human ruled husky. It installs the hooks on `pnpm install`. | 4 kB, no dependency. |
| `zod` | 4.6.7 | None exists | `AGENTS.md` rule 12: zod verifies the parameters of the check commands. | No dependency. |

## Steps

1. The human rules D1, D2 and D3. Done.
2. Commit the baseline: `AGENTS.md` and `docs/`.
3. Write `e2e/gate.test.ts`. It fails, because no gate exists.
4. Add the root files, the dependencies and the checks until all cases pass.
5. Add the hooks and the GitHub Actions workflow.
6. Report in the shape of `AGENTS.md` rule 8.

## Done when

- `pnpm run check` passes on the repository.
- All cases of `e2e/gate.test.ts` pass.
- The pull request passes the GitHub Actions workflow.
- The delegation table holds the new rows.
