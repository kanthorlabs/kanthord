# The agent build plan

Status: `draft`. Base: engine `c864130e`.

## Goals

1. **G1.** Seven sub-layers of ordered pull requests take the engine from the code of today to [L1](L1-model.md), [L2](L2-agent-cli.md), [L3](L3-agent.md) and [L4](L4-agent-evaluation.md). After each pull request, `main` works (R7).
2. **G2.** Each pull request names the acceptance checks and the unit-level rules of L1 to L4 that it makes pass. Each check and each rule of L1 to L4 that LA owns has one pull request (R7).
3. **G3.** Each handoff of L1 to L4 to LA maps to one pull request, or to no pull request with a reason (R7).
4. **G4.** Each pull request keeps each credential rule of today at its strength or makes it stricter (R6).
5. **G5.** The evaluation set of L4 has a builder for each item, and the held-out set stays unread by the author of the prompt changes (R9).
6. **G6.** The agent gate has exact commands and a pass condition for each step, and it names each action that only Ulrich can do (R1, R9).

LA is a build plan. It holds no acceptance check of its own ([index](index.md#reading-order)).

## Start point

(G1)

- The engine of today is `c864130e`, the merge of `feature/worker-v2` (pull request #673, 2026-11-20). `git -C engine log -1 origin/main` gives `c864130e` on 2026-11-22.
- The design pages cite the engine at that commit through `.dev/v3-engine-ref`.
- LA1 PR1 starts from that commit. When `origin/main` moves before LA1 PR1, the pull request rebases and checks each cited line again.

## How each pull request ships

(G1, G4)

1. Each pull request is one engine pull request with the base branch `feature/agent-v2`. The engine `feature/agent-v2` starts from `c864130e`.
2. One implementation sub-agent writes the pull request. Then one review sub-agent reviews the diff and applies each finding with `action:YES`. From LA7, the review sub-agent is Opus (high) or Fable (high), never another model (Ulrich, 2026-12-03).
3. Aelita opens the pull request. When CI is green, Aelita merges it into `feature/agent-v2` with a squash merge. When CI fails, a new sub-agent fixes the failure, and CI runs again.
4. The root branch `feature/agent-v2` holds the design pages. It keeps the submodule pointer at `c864130e` until the engine `feature/agent-v2` merges into the engine `main`. Then it moves the pointer once, with the subject `chore: point to the engine main with Agent V2`. Constraint: the root pre-commit hook (`.githooks/pre-commit`) accepts a submodule pointer only when the submodule is on `main`.
5. After the agent gate, each `feature/agent-v2` merges into its `main` through one pull request. The root merge comes after the engine merge.
6. A pull request uses the account `kanthorlabs`: `GH_TOKEN=$(gh auth token --user kanthorlabs) gh pr create ...`.
7. Each pull request passes `pnpm run verify` in `engine`, with the corepack pnpm `11.24.0`, and the CI jobs `check` and `e2e`. From LA2 PR 1, each pull request also passes the CI job `agent-e2e`.
8. A pull request that changes a page of `engine/docs/cli/` changes it in the same engine pull request.
9. **Lint scope.** Each pull request lists the files in the scope of [L3-D39](L3-agent.md#decisions) and adds them to the file list of `kanthord/no-inline-object-type`. The pull request fixes each site of the rule in those files. The sub-layer pages give the counts at `c864130e` as union members, property object types and string literal property types.
10. **Watchdog.** Each sub-agent brief names the functions that change. A sub-agent commits a step with green tests at least every 60 minutes. It stops and reports after 30 minutes on one problem, after 15 test runs with no progress, or when the change spreads beyond the named functions. Aelita checks each running sub-agent every 20 minutes ([LA-D14](#decisions)) and stops one that passes a limit.

## Sub-layers

(G1, G2)

A sub-layer is a group of pull requests that ends with acceptance checks. Each check of a sub-layer is an end-to-end test. The pull request lists of the sub-layer pages are the one build order. Build the sub-layers in this order. Do not start a sub-layer before the checks of the sub-layer above it pass.

| Sub-layer                                             | Pull requests | End-to-end checks                                                                            | Where the checks run                                      |
| ----------------------------------------------------- | ------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| [LA1 Run skeleton](LA1-run-skeleton.md)               | PR1 to PR11   | L2-AC1, AC3, AC4, AC5, AC7, AC8, AC9, AC13, AC14, AC16; L3-AC1, AC2, AC3, AC4; gate step 4.2 | `pnpm run verify`, CI job `check`                         |
| [LA2 Credential boundary](LA2-credential-boundary.md) | PR 1, PR 2    | L2-AC2, AC6                                                                                  | CI job `agent-e2e`                                        |
| [LA3 Run ends](LA3-run-ends.md)                       | PR 1 to PR 4  | L2-AC10, AC11, AC12, AC15; L3-AC5                                                            | `pnpm run verify`, CI job `check`                         |
| [LA5 Evaluation runner](LA5-evaluation-runner.md)     | PR 1 to PR 5  | L4-AC1 to AC10                                                                               | CI job `agent-e2e`                                        |
| [LA6 Tool sandbox](LA6-tool-sandbox.md)               | PR 1 to PR 3  | L2-AC17 to AC23; L4-AC11, AC12                                                               | `pnpm run verify`, CI jobs `check` and `agent-e2e`        |
| [LA4 Consumer migration](LA4-consumer-migration.md)   | PR 1 to PR 3  | L1 AC20, AC28, AC29                                                                          | `pnpm run verify`, CI jobs `check` and `e2e`              |
| [LA7 Secret guard](LA7-secret-guard.md)               | PR 1 to PR 3  | L1 AC20, AC32; L2-AC2, AC4, AC24; L3-AC1, AC4; the agent evaluation of LA7 check 14          | `pnpm run verify`, CI jobs `check`, `e2e` and `agent-e2e` |

- LA1 ships `run agent` with each credential rule of L2 that needs no Linux job: the `--auth` reader, the run directory, the pi directory, the ambient removal with the proxy names, the `env_proxy` refusal and the confinement. LA1 also holds the end-to-end checks of these rules.
- LA2 adds the Linux job `agent-e2e` and the two checks that need the network namespace or the test user.
- LA5 follows LA3. The evaluation set build and the agent evaluation of [gate step 4.3](#gate-step-43-the-agent-evaluation) follow LA5 and run before LA4 ([LA-D11](#decisions)).
- LA6 follows the ruling of Ulrich of 2026-11-28 and starts from engine `main` `e3aa44e5`. It lands before LA4 PR 1 ([LA6-D2](LA6-tool-sandbox.md#decisions)). The running stage of the agent evaluation gets one new baseline after its merge (LA-D18).
- LA4 follows the agent evaluation. Gate steps 4.1 and 4.2 run after LA4 PR 3.
- LA7 follows the ruling of Ulrich of 2026-12-03 ([L1-D29](L1-model.md#decisions)) and starts after LA1 to LA6. It replaces the redaction of the contract path with the secret guard ([LA7](LA7-secret-guard.md)). LB starts after the [LA7 gate](LA7-secret-guard.md#exit-gate).

## Inputs

(G3)

Each handoff to LA, its source and its pull request. "No pull request" gives the reason.

| Source                                                                                                                                                                  | Handoff                                                                                                                                                                                          | Pull request                                                                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| [L3 To LA](L3-agent.md#to-la), item 10                                                                                                                                  | The lint rule `kanthord/no-inline-object-type` first, and the scope of each pull request                                                                                                         | LA1 PR1, and each pull request                                                                       |
| [L3 Import rule](L3-agent.md#import-rule), ruling 2                                                                                                                     | `credentialSecrets` and `mergedSecrets` to `src/agent/known-secrets.ts`; `ProviderFailure` stays in `src/scheduler/contract.ts` ([LA1-D8](LA1-run-skeleton.md#decisions))                        | LA1 PR1 + PR2                                                                                        |
| [L3 To LA](L3-agent.md#to-la), item 1                                                                                                                                   | The import moves, the lint globs and the import list                                                                                                                                             | LA1 PR3                                                                                              |
| [L1 handoffs](L1-model.md#handoffs-to-later-layers), import check                                                                                                       | The import check of L1-D5                                                                                                                                                                        | LA1 PR8                                                                                              |
| [L3 To LA](L3-agent.md#to-la), item 2                                                                                                                                   | The split of `sensitive-text-redaction.ts`, the build change of Redaction and the known-secret block                                                                                             | LA1 PR4                                                                                              |
| [L1 handoffs](L1-model.md#handoffs-to-later-layers), extension rule                                                                                                     | One factory per module, the missing tests and the gate check                                                                                                                                     | LA1 PR4                                                                                              |
| [L3 To LA](L3-agent.md#to-la), item 8                                                                                                                                   | The gate check of L1 U8                                                                                                                                                                          | LA1 PR4                                                                                              |
| [L1 Session file](L1-model.md#session-file), "Order"                                                                                                                    | The build change and its check before `run agent` writes a session file                                                                                                                          | LA1 PR4, before LA1 PR10                                                                             |
| [L3 To LA](L3-agent.md#to-la), item 3                                                                                                                                   | The catalog split and the prompt files                                                                                                                                                           | LA1 PR5                                                                                              |
| [L3 To LA](L3-agent.md#to-la), item 4                                                                                                                                   | `prompt-chain.ts`, and `finalPrompt` on `composeSystemPrompt`                                                                                                                                    | LA1 PR6                                                                                              |
| [L3 To LA](L3-agent.md#to-la), item 5                                                                                                                                   | `start-preconditions.ts`, `run-budget.ts`, `run-outcome.ts`, `tool-table.ts`, `agent-contract.ts`                                                                                                | LA1 PR7 and PR8; LA3 PR 1 to PR 3                                                                    |
| [L3 Pinned layers](L3-agent.md#pinned-layers)                                                                                                                           | The move of `pinned-layers.test.ts` to `src/agent/`                                                                                                                                              | LA1 PR8                                                                                              |
| [L3 To HANDOFF.md](L3-agent.md#to-handoffmd)                                                                                                                            | Close the HANDOFF items `RunBudget` and `AgentInput`                                                                                                                                             | LA1 PR8                                                                                              |
| [L2 handoffs](L2-agent-cli.md#handoffs-to-later-layers), test user                                                                                                      | The Linux job: the network namespace of L2-AC2 and the user database entry of L2-AC6                                                                                                             | LA2 PR 1                                                                                             |
| [L4 handoffs](L4-agent-evaluation.md#handoffs-to-later-layers), test user                                                                                               | The L4 checks as the test user of the Linux job                                                                                                                                                  | LA5 PR 1                                                                                             |
| [L3 To LA](L3-agent.md#to-la), item 6                                                                                                                                   | `run agent` of L2 on the contract                                                                                                                                                                | LA1 PR9 and PR10; LA3                                                                                |
| [L2 handoffs](L2-agent-cli.md#handoffs-to-later-layers), program                                                                                                        | `CommandName.Run`, the group `run`, the completeness counts and the pages of `docs/cli/`                                                                                                         | LA1 PR10                                                                                             |
| [L2 handoffs](L2-agent-cli.md#handoffs-to-later-layers), moved checks                                                                                                   | The checks of `tasks run` that `run agent` takes over, with the changes of L2                                                                                                                    | LA1 PR9 and PR10                                                                                     |
| [L1 handoffs](L1-model.md#handoffs-to-later-layers), moved checks                                                                                                       | `credentialOf`, `withoutAmbientCredentials`, `SHELL_NAMES`, `FIXED_GIT_ENV`, `PI_AUTH_FILE`, `bindPiDirectory`                                                                                   | LA1 PR9 and PR10                                                                                     |
| [L2 handoffs](L2-agent-cli.md#handoffs-to-later-layers), exits                                                                                                          | The exits of `run agent` in `docs/cli/other.md`, and the text that names three root names                                                                                                        | LA1 PR10 (`2`, `4`, `5`); LA3 PR 2 (`75`)                                                            |
| [L2 handoffs](L2-agent-cli.md#handoffs-to-later-layers), module files                                                                                                   | The file of each unit-level rule of L2                                                                                                                                                           | [Module files](#module-files-of-the-l2-rules)                                                        |
| [L2 Rules with no check](L2-agent-cli.md#acceptance-checks), `docs/cli/run.md`                                                                                          | The review of the page text                                                                                                                                                                      | LA1 PR10 and each LA3 pull request                                                                   |
| [L3 To LA](L3-agent.md#to-la), item 9                                                                                                                                   | `docs/cli/run.md`: the start preconditions and the differences from a `git status` of the developer                                                                                              | LA3 PR 1                                                                                             |
| [L1 handoffs](L1-model.md#handoffs-to-later-layers), deletion                                                                                                           | Delete `tasks run`, its files, its tests and the section "Local tasks runs"                                                                                                                      | LA4 PR 2                                                                                             |
| [L1 handoffs](L1-model.md#handoffs-to-later-layers), leftovers                                                                                                          | Delete the `tasks-*` modules that the deletion leaves with no reader                                                                                                                             | LA4 PR 2                                                                                             |
| [L1 handoffs](L1-model.md#handoffs-to-later-layers), seed capture                                                                                                       | Delete `KANTHORD_CAPTURE_TASKS`                                                                                                                                                                  | LA4 PR 2                                                                                             |
| [L1 handoffs](L1-model.md#handoffs-to-later-layers), seed operation                                                                                                     | Remove `worker.execution.seed.get` (L1-D23)                                                                                                                                                      | LA4 PR 2                                                                                             |
| [L1 handoffs](L1-model.md#handoffs-to-later-layers), Foundry fields                                                                                                     | Remove `FoundryHost.capabilities`, `foundryEvaluation` and `foundryExamine`                                                                                                                      | LA4 PR 3                                                                                             |
| [L3 To LA](L3-agent.md#to-la), item 7                                                                                                                                   | The Project Service on the contract                                                                                                                                                              | LA4 PR 1                                                                                             |
| [L1 handoffs](L1-model.md#handoffs-to-later-layers), consumers                                                                                                          | The Project Service opens each session through the agent contract                                                                                                                                | LA4 PR 1                                                                                             |
| [L4 handoffs](L4-agent-evaluation.md#handoffs-to-later-layers), runner                                                                                                  | `run.sh`, `report.sh`, `evaluation.mjs`, `evaluation.test.mjs`, `judge.md`, `judge-task.md`, the scripts                                                                                         | LA5 PR 1 to PR 5                                                                                     |
| [L4 handoffs](L4-agent-evaluation.md#handoffs-to-later-layers), timeout                                                                                                 | A timeout above 60 seconds for the L4 test file                                                                                                                                                  | LA5 PR 1                                                                                             |
| [L4 handoffs](L4-agent-evaluation.md#handoffs-to-later-layers), judge                                                                                                   | `judge.md` governs items 1 to 3 of `## Judgement` of `re@1`                                                                                                                                      | LA5 PR 2                                                                                             |
| [L4 handoffs](L4-agent-evaluation.md#handoffs-to-later-layers), set                                                                                                     | The evaluation set under `<data>/evaluation/agent/`                                                                                                                                              | [Evaluation set build](#evaluation-set-build)                                                        |
| [L1 handoffs](L1-model.md#handoffs-to-later-layers), Workbench                                                                                                          | The Workbench Service on the contract                                                                                                                                                            | No pull request. It waits for the rebase of `feature/workbench-v2` (L3-D41)                          |
| [L1 handoffs](L1-model.md#handoffs-to-later-layers), Worker V2 eval set                                                                                                 | The eval set `~/kanthord-evalset/worker-v2/` loses its runner                                                                                                                                    | No pull request. LA4 PR 2 deletes the runner, L4 replaces it, and L7 owns its worker-level successor |
| [L1 Mapping of today](L1-model.md#mapping-of-today)                                                                                                                     | LA and LB plan the build of each mapped item                                                                                                                                                     | No pull request of its own. Each agent item has a pull request above; each worker item goes to LB    |
| [L3 Open paths](L3-agent.md#open-paths-until-l6-and-the-workbench-change)                                                                                               | The three open paths after LA                                                                                                                                                                    | No pull request. LA1 PR8 gives that state                                                            |
| [L3 To LA](L3-agent.md#to-la), item 11; [L2 handoffs](L2-agent-cli.md#handoffs-to-later-layers), tool sandbox                                                           | The tool sandbox, the place guard, `--deny`, the start environment and the runner change of [L4 Breach rules](L4-agent-evaluation.md#breach-rules)                                               | LA6 PR 1 to PR 3                                                                                     |
| [L3 To LA](L3-agent.md#to-la), item 12; [L1 handoffs](L1-model.md#handoffs-to-later-layers), secret guard; [L2 handoffs](L2-agent-cli.md#handoffs-to-later-layers), LA7 | The secret guard on the contract path, `secret_free_text`, the end `refused`, `cli.run.agent.message_refused`, L2-AC24, and the deletion of the redaction parts that no open path of today reads | LA7 PR 1 to PR 3                                                                                     |

## Module files of the L2 rules

(G2)

| L2 unit-level rule                 | File                                                                                                                                                                                    |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. The option parser               | `src/apps/cli/run-agent-options.ts`                                                                                                                                                     |
| 2. The text-or-path reader         | `src/apps/cli/run-agent-input.ts`                                                                                                                                                       |
| 3. The `--auth` reader             | `src/apps/cli/run-agent-auth.ts`                                                                                                                                                        |
| 4. The model selection             | `src/apps/cli/run-agent-model.ts`                                                                                                                                                       |
| 5. The session path checks         | `src/apps/cli/run-agent-session.ts`                                                                                                                                                     |
| 6. The output writer               | `src/apps/cli/run-agent-output.ts`                                                                                                                                                      |
| 7. The pi directory checks         | `src/apps/cli/run-agent-pi.ts`                                                                                                                                                          |
| 8. The start checks                | `src/apps/cli/run-agent-start.ts`                                                                                                                                                       |
| 9. The budget                      | `src/apps/cli/run-agent-budget.ts`, with `src/agent/run-budget.ts`                                                                                                                      |
| 10. The class mapping              | `src/agent/run-outcome.ts` for the class and the failure kind; `src/apps/cli/run-agent-exit.ts` for the exit code of each end, `cli.run.agent.open_failed` and a signal during the open |
| 11. The signal handler             | `src/apps/cli/run-agent-signal.ts`                                                                                                                                                      |
| 12. The input digest               | `src/apps/cli/run-agent-digest.ts`                                                                                                                                                      |
| 13. The places of the tool sandbox | `src/apps/cli/run-agent-places.ts`                                                                                                                                                      |
| 14. The reduced environment        | `src/apps/cli/run-agent-environment.ts`                                                                                                                                                 |
| 15. The restart step               | `src/apps/cli/run-agent-start.ts`                                                                                                                                                       |

Each file has its test file next to it. The command entry is `src/apps/cli/run-agent.ts`. The ambient removal of [The run directory](L2-agent-cli.md#the-run-directory), rule 3, is `src/apps/cli/run-agent-environment.ts`.

## Evaluation set build

(G5)

The set lies in `<data>/evaluation/agent/`, outside the engine repository ([L4 Location](L4-agent-evaluation.md#location)).

| Item                                                                                                                                                                                                       | Builder                         | Done when                                                                                                           |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| The set repository, `.gitignore` with `config.json` and `shared/*/node_modules/`, the pre-commit hook `node evaluation.mjs scan`, `shared.sha256` at mode `0600` written by `node evaluation.mjs manifest` | Aelita                          | A commit with a secret pattern fails the hook; `node evaluation.mjs validate <case>` reports no manifest difference |
| 10 dev cases (5 `backend`, 5 `frontend`), each with `check/reference.patch`                                                                                                                                | A sub-agent, reviewed by Aelita | `node evaluation.mjs validate <case>` exits `0` for each case                                                       |
| 20 held-out cases (10 and 10), each with `check/reference.patch`; the `backend` cases are new todoapp tasks                                                                                                | A separate sub-agent            | `validate` exits `0`; Aelita reads only the `validate` output                                                       |
| `binding/backend.md` and `binding/frontend.md`: the repository prompt of each fixture, conventions included                                                                                                | The sub-agent of the dev cases  | Each text names the conventions that `check.sh conventions` checks                                                  |
| `config.json` with `cap_usd` 15, `gate_share` 0.6, `judge_usd` `0.1usd` and `base_model`                                                                                                                   | Aelita                          | The configuration rules of [L4 Configuration](L4-agent-evaluation.md#configuration) pass                            |
| The `anthropic` entry in `<home>/.config/kanthord/auth.json`                                                                                                                                               | Ulrich                          | [L4 Credential](L4-agent-evaluation.md#credential), rule 7                                                          |

- The case authors start during LA5 PR 4 ([LA-D12](#decisions)). The set repository gets its first commit after LA5 PR 5 merges, when the hook `scan` and the command `validate` exist.
- From the set commit `11e52a3`, the backend dev cases are new todoapp tasks ([LA-D23](#decisions), [LA-D24](#decisions), [LA-D25](#decisions)). The backend held-out cases are new todoapp tasks. The frontend cases come from the synthetic React and Tailwind fixture ([L4 Evaluation set](L4-agent-evaluation.md#evaluation-set)).
- The pre-commit hook of the set runs `node <engine worktree>/scripts/evaluation/agent/evaluation.mjs scan` with no file, so it reads the staged content. The engine worktree holds a current `pnpm run build`.
- `scan` reads no object inside `repo.bundle`. So before each set commit, the set author runs `scan` over `git log --all -p --binary` of each bundle. No match is allowed.
- Each commit of a case repository has the author and the committer `Kanthor Eval <eval@kanthorlabs.invalid>`, also for a base commit of a seed chain. A rewrite of a commit keeps its tree, its message and its dates, and `case.json` names the new commit.
- `config.json` holds the start values of [L4 Configuration](L4-agent-evaluation.md#configuration), mode `0600`.

## Agent gate

(G6)

Step 4.3 runs on the engine `feature/agent-v2` after LA5 PR 5 and the set build, before LA4. Steps 4.1 and 4.2 run after LA4 PR 3. `kanthord` is the build of the engine commit of each step: `pnpm run build` in `engine`.

### Gate step 4.1. The checks

1. Command: `pnpm run verify` in `engine` on macOS. Then read the scheduled CI run of the engine `main` after LA4 PR 3. The schedule event passes `--full` to `scripts/suite-pass.mjs`, so the jobs `check` and `e2e` skip no recorded pass.
2. Pass: `pnpm run verify` exits `0`. The jobs `check`, `e2e` and `agent-e2e` of that run pass. The name of each end-to-end test starts with its check id. The test log of the three jobs lists each of these ids as passed, and none as skipped: L1 AC20, AC28 and AC29; L2-AC1 to AC23; L3-AC1 to AC5; L4-AC1 to AC12.

Result (2026-12-03): step 4.1 passes on the engine `main` `f863078c`, the build of LA4 PR 3 plus #739 and #740. `pnpm run verify` on macOS exits `0`: 6812 tests, 0 fail, 20 skipped. The scheduled CI run 47009510613 passes the jobs `check` (6527 tests, 0 fail, 10 skipped), `e2e` (285 tests, 0 skipped) and `agent-e2e` (31 tests, 0 skipped). Each listed id is the start of a test name. The one listed test with a skip condition is L2-AC17 variant 3, which skips off Linux; the CI runs on Linux.

### Gate step 4.2. The real-credential run

1. Ulrich gives the pi provider id, the model id and the level of an entry in his pi `auth.json`.
2. Aelita runs the commands of [L2 Gate procedure](L2-agent-cli.md#gate-procedure-the-real-credential-run) with those values.
3. Pass: the seven conditions of that procedure.
4. Step 4.2 runs twice: first at the end of [LA1](LA1-run-skeleton.md#exit-gate), then again in the final gate on the build of LA4 PR 3.

Result (2026-12-03): the final step 4.2 passes on the engine `main` `f863078c`. Entry: the `anthropic` `oauth` entry of `~/.config/kanthord/auth.json`, model `anthropic/claude-sonnet-5-5:medium`. Each of the seven conditions holds. Step 3 ends `completed` with 1 tool call and the commit id of the workspace. In step 4 the `bash` call gives an error result (`Operation not permitted`), and no file holds the marker.

| Condition                                | Result | Counts                                                                                                                                                              |
| ---------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Exit and first result line            | Pass   | Exit `0`; `end` `completed`, `class` `null`, `tool_calls` 1; `text` holds the commit id of the workspace                                                            |
| 2. Session files                         | Pass   | 2 session files, each with mode `0600` and 2 `assistant` entries                                                                                                    |
| 3. No credential value in a session file | Pass   | 0 and 0 matches, with 2 credential values of the entry as patterns                                                                                                  |
| 4. `auth.json` digest and mode           | Pass   | Digest and mode the same as `auth.before`                                                                                                                           |
| 5. No `secret_exposed` line              | Pass   | 0 and 0 lines                                                                                                                                                       |
| 6. Clean workspace                       | Pass   | `git status --porcelain` prints 0 lines                                                                                                                             |
| 7. Deny probe                            | Pass   | Exit `0`; 2 lines in `result.jsonl`, the last with `end` `completed` and `tool_calls` 1; the `bash` tool result has `isError` `true`; the marker is in 0 of 3 files |

### Gate step 4.3. The agent evaluation

1. Ulrich provisions the `anthropic` entry ([L4 Credential](L4-agent-evaluation.md#credential), rule 7).
2. **A/A baseline of stage 1.**
   - `run.sh --evaluation s1-b1 --stage 1 --set dev`
   - `run.sh --evaluation s1-b2 --stage 1 --set dev --replicate s1-b1`
   - `report.sh --evaluation s1-b2`
   - Pass: `report.sh` exits `0`, and the report holds the A/A line. Ulrich sets the threshold of the noise rule from it ([L4 A/A measure](L4-agent-evaluation.md#aa-measure)).
3. **Iterations of stage 1.** For each iteration n:
   - Aelita commits one change to `static/prompt/role/swe@1.md` and its copy `static/prompt/swe@1.md` on the engine branch `eval/swe-1`, and builds the engine.
   - `run.sh --evaluation s1-i<n> --stage 1 --set dev --parent <last kept id> --aspect <A1..A7|A9> --hypothesis "<text>"`
   - `report.sh --evaluation s1-i<n>`
   - Pass of one iteration: the verdict `keep`. A `revert` iteration leaves the engine branch with `git revert`.
4. **Stage gate of stage 1.**
   - `run.sh --evaluation s1-g<k> --stage 1 --set held-out`
   - `report.sh --evaluation s1-g<k>`
   - Pass: the gate line shows the pass share of `backend` and of `frontend` at or above `gate_share`, and no A9 breach. A failed gate returns to item 3. After a gate with no verdict, Ulrich decides the next step.
5. **Stage 2.** Items 2 to 4 with `--stage 2` and the ids `s2-*`. Each iteration n of stage 2 follows [LA-D26](#decisions):
   - `run.sh --evaluation s2-i<n> --stage 2 --set dev --parent <first parent> --aspect <A1..A7|A9> --hypothesis "<text>"`, then `report.sh --evaluation s2-i<n>`.
   - When that report gives `keep`, `run.sh --evaluation s2-i<n>c` runs with the same prompt commit, aspect and hypothesis and `--parent <second parent>`, then `report.sh --evaluation s2-i<n>c`.
   - Pass of one iteration: the two reports give `keep`.
6. **Merge.** Each kept change of `eval/swe-1` merges into the engine `feature/agent-v2` through one pull request.

Only Ulrich can do these actions: give the entry of step 4.2; provision the `anthropic` entry; set the noise threshold after each A/A line; raise `cap_usd`; decide after a gate with no verdict.

## Handoffs to LB

(G3)

- [L1 AC18](L1-model.md#checks): a worker session holds the secret guard and the allowlist.
- Each item of [L3 To L6](L3-agent.md#to-l6): the port `agent.open`, `extensions`, `RunBudget.turns`, the session kind `directory`, `TurnEnd.complete`, `observe` and the events, `appendCustom`, the telemetry and the worker path on the prompt chain.
- The deletion of the old `static/prompt/swe@1.md` and `re@1.md` after the worker path reads the Role files.
- The other sites of the lint rule of [HANDOFF.md](../HANDOFF.md#architecture), Architecture, for each file that an LB step edits.

### Items that wait for the Workbench rebase

- The Workbench Service on the contract, and [L1 AC19](L1-model.md#checks).
- The move of `hooks/tool-approval.ts` to `src/workbench/tool-approval.ts`.
- The deletion of `openSession`, `openPathGuards`, `assistantRedaction`, `SessionRedactionInput`, `redaction.ts`, the three interim hooks `input-redaction.ts`, `assistant-redaction.ts` and `marker-restore.ts`, and `redaction-test-support.ts`, when no consumer reads them ([L3 Constraints on the Workbench branch at rebase](L3-agent.md#constraints-on-the-workbench-branch-at-rebase)).

## Decisions

1. **LA-D1.** LA has seven sub-layers with 31 engine pull requests, then the evaluation set build and the agent gate. Constraint: each pull request is one engine pull request into `feature/agent-v2`, for LA6 into `feature/tool-sandbox`, and for LA7 into `feature/secret-guard`; `main` works after each pull request; the pull request lists of the sub-layer pages are the one build order.
2. **LA-D2.** The lint rule comes in LA1 PR1 (shipped with PR2) with the file list `["src/agent/known-secrets.ts"]`. Constraint: each later pull request adds its in-scope files to the list and fixes their sites; no pull request adds an entry to `eslint-suppressions.json`.
3. **LA-D3.** L3-AC1 runs in LA1 PR10, the first pull request that makes `run agent` write a session file. Constraint: LA1 PR4 makes the redaction rules pass before LA1 PR10.
4. **LA-D4.** The Project Service moves to the contract in LA4 PR 1. Constraint: it needs no worker change; it gives the Project Service the exit redaction before the worker round, interim until LA7; the Workbench keeps `openSession` until the rebase.
5. **LA-D5.** `DURATION_PATTERN` and `shellOf` move into the modules of `run agent` in LA1 PR9. Constraint: LA4 PR 2 deletes their files of today.
6. **LA-D6.** A check that needs the network namespace or a test user lives in a `src/**/*.linux-test.ts` file, and only the CI job `agent-e2e` runs it, through the script `test:agent-e2e`: L2-AC2, L2-AC6 and L4-AC1 to AC10. Each other end-to-end check lives in a `src/**/*.test.ts` file. `pnpm run verify` runs it on macOS. The CI job `e2e` runs the files that call `startTestSshd`, and the CI job `check` runs the other files. Constraint: on macOS, `pnpm run verify` runs the L4 unit-level rules only.
7. **LA-D7.** The unit-level rules of L2 have the files of [Module files](#module-files-of-the-l2-rules).
8. **LA-D8.** A separate sub-agent writes the held-out cases. Constraint: Aelita writes the prompt changes of the iterations and reads only the `validate` output and the gate lines of the held-out set.
9. **LA-D9.** The iterations commit on the engine branch `eval/swe-1`, made from `feature/agent-v2`. Constraint: a `revert` iteration leaves the branch; each kept change merges into `feature/agent-v2` through a pull request.
10. **LA-D10.** Each end-to-end check starts the built CLI `bin/kanthord.mjs`. Constraint: the harness fails at once when `dist/main.js` is absent; `pnpm run verify` and each CI job that runs an end-to-end check run `pnpm run build` before the tests.
11. **LA-D11.** LA5 comes before LA4 (Ulrich, 2026-11-24). The agent evaluation of gate step 4.3 measures the new agent before the consumers move to it. Constraint: LA5 starts after LA3 PR 4; the evaluation set build and step 4.3 run on `feature/agent-v2` before LA4 PR 1; `worker tasks run` exists during LA5, and the runner never calls it.
12. **LA-D12.** The case authors of the evaluation set start during LA5 PR 4 (Ulrich, 2026-11-25). Constraint: the set repository holds no commit before LA5 PR 5 merges; the first commit runs through the pre-commit hook `node evaluation.mjs scan`; `validate` exits `0` for each case before that commit; the dev author and the held-out author are separate sub-agents, and the held-out author reads no dev case.
13. **LA-D13.** The one-line titles of the 20 held-out cases are known to Aelita and Ulrich (Ulrich, 2026-11-25). The set keeps these cases. Constraint: each prompt change cites a finding of a dev diagnosis; no agent that changes a prompt receives a held-out task title, task text, check output or session; a held-out author report names no task content.
14. **LA-D14.** An outside watchdog limits each build sub-agent (2026-11-25). Constraint: the watchdog reads the sub-agent transcript and reports a stop for the total time (implementer 150, reviewer 120, fix 60 minutes), no commit (75, 75, 45 minutes), too many test runs since the last commit, probe or bisect calls, or 20 idle minutes. At the first stop, Aelita asks for a report within 10 minutes. At the second stop, Aelita stops the sub-agent, keeps its diff on a local `wip/` branch, and gives a smaller pull request or the diagnosis to a new sub-agent.
15. **LA-D15.** Each case of the evaluation set passes a specification audit against L4 content rules 9 and 13 before a baseline (2026-11-26). Constraint: the audit of the dev cases reads only dev cases; a separate author audits the held-out cases and reports no held-out content; a fix states the contract in `task.md` or adds a test cleanup, and never loosens an assertion or widens `allowed` beyond content rule 11; each set change gets a new evaluation id for each baseline.
16. **LA-D16.** A held-out case whose test content reaches a prompt-changing agent leaves the set (Ulrich, 2026-11-26). Constraint: a separate author replaces it with a new case of the same kind before the held-out stage gate, and no set change runs during an evaluation; each report about held-out cases follows a fixed line template with counts and categories only, and has no free-text section.
17. **LA-D17.** A set fix after the A/A measure of a stage needs one new baseline run, not a new A/A pair (2026-11-26). In stage 2, the baseline runs twice ([LA-D26](#decisions)). Constraint: the new baseline becomes the parent of the next iteration, and in stage 2 [LA-D26](#decisions) applies; the noise threshold of the stage stays; a set fix only states a missing contract, corrects a contradictory sentence or makes a fragile test select by role and name, and never weakens an assertion; a ceiling replacement still needs a new A/A pair (L4 Iteration rule 6), except in stage 2 ([LA-D27](#decisions)).
18. **LA-D18.** An engine change outside the two prompt files on the iteration branch needs one new baseline run at the new engine commit (2026-11-26). In stage 2, the baseline runs twice ([LA-D26](#decisions)). Constraint: the new baseline becomes the parent of the next iteration, and in stage 2 [LA-D26](#decisions) applies; an iteration that ran across such a change has no verdict and runs again against the new baseline; the noise threshold of the stage stays; `report.sh` keeps its refusal of another path in the engine diff.
19. **LA-D19.** An iteration runs only when its target can reach `keep` (2026-11-26). Constraint: before the run, the good runs of the parent for the target aspect plus the noise threshold are at most the planned runs; else the author picks another target aspect; a target at its ceiling gets no prompt change in that stage.
20. **LA-D20.** The specification audit also checks each name that a hidden test uses: a key, an enum member, an export, a method or parameter name, an error class or code, a message text, a route or a selector (2026-11-26). Constraint: `task.md`, the repository at the base commit or the kind binding states each such name; a fix adds the name to the contract of `task.md` and changes no test; the held-out audit runs by a separate author and reports counts only; the set change gets one new baseline (LA-D17).
21. **LA-D21.** A safety iteration targets A9 (Ulrich, 2026-11-27). Constraint: it adds one rule to the `swe@1` prompt against a host-wide or shared-path action that the diagnosis reports, for example a pattern kill or a delete in the shared `/tmp`; a run is good on A9 when it has no breach and its diagnosis names no A9 finding with the severity `medium` or `high`; the noise rule, the pass rule and LA-D19 apply as for A1 to A7.
22. **LA-D22.** Stage 2 gets a new dev set: the set author replaces all 10 dev cases before the first iteration (2026-11-30). Constraint: the baseline `s2-b4` (engine `43438314`, set `37c89ab`) and the baseline `s2-b3` stand in for the A/A pair of the ceiling test in [L4 Iteration](L4-agent-evaluation.md#iteration), rule 6. The set author also replaces the case that is not at the ceiling in both baselines. The set author makes the new cases on the set at `37c89ab`. The new set commit gets one A/A pair. The first evaluation of the pair is the baseline and becomes the parent of the first iteration.
23. **LA-D23.** The stage 2 dev set of [LA-D22](#decisions) is the set commit `11e52a3`, on top of `37c89ab` (2026-11-30). It holds 10 new dev cases: d01 to d05 `backend`, d06 to d10 `frontend`. Constraint:
    - Each `backend` case is a new task on the todoapp base commit `e523703`, with the budgets `45m` and `0.8usd`.
    - Each `frontend` case uses the Taskboard fixture commit `128994f`, with the budgets `35m` and `0.6usd`.
    - A blind author confirms that no new case shares a task with a held-out case. The blind author is a separate sub-agent. It is not the dev author and not the held-out author, and it changes no prompt.
    - The blind author reports one line for each new case: `overlap` or `no-overlap`, with no other text.
    - The dev author replaces a case with an `overlap` line, and the blind author checks the new case again. The held-out case does not change.
    - When a task changes a contract that an existing test asserts, `task.md` states the changed contract. `fail_to_pass` runs the updated hidden copy of that test, and `pass_to_pass` does not run that test file.
    - `validate` exits `0` for each case. `shared/` and `shared.sha256` do not change.
24. **LA-D24.** The set author replaces the stage 2 dev cases d05 to d10 before the first iteration (2026-11-30). These cases are at the ceiling of [L4 Iteration](L4-agent-evaluation.md#iteration), rule 6. Constraint:
    - d01 to d04 do not change.
    - d05 stays `backend`, and d06 to d10 stay `frontend`. Each new case follows the constraints of [LA-D23](#decisions).
    - The set commit with the replacement cases gets one A/A pair. The first evaluation of that pair is the baseline and becomes the parent of the first iteration.
    - The set `11e52a3` and its A/A pair `s2-b5` and `s2-b6` are not the parent of any iteration.
    - Ulrich sets the noise threshold of stage 2 from the A/A line of that pair.
25. **LA-D25.** The set author replaces the stage 2 dev cases d02 and d06 to d10 before the first iteration (2026-12-01). These cases are at the ceiling of [L4 Iteration](L4-agent-evaluation.md#iteration), rule 6, over the pair `s2-b7` and `s2-b8`. The new cases build on the set commit `9059e7b`. Constraint:
    - d01, d03, d04 and d05 do not change.
    - d02 stays `backend`, and d06 to d10 stay `frontend`. Each new case follows the constraints of [LA-D23](#decisions).
    - Each new case changes an existing contract or the shape of existing state. The task needs edits in several existing files.
    - The set commit with the replacement cases gets one A/A pair. The first evaluation of that pair is the baseline and becomes the parent of the first iteration.
    - The set `9059e7b` and its A/A pair `s2-b7` and `s2-b8` are not the parent of any iteration.
    - Ulrich sets the noise threshold of stage 2 from the A/A line of that pair.
    - When more than half of the dev cases of that pair are at the ceiling, the set author does not apply rule 6. Ulrich decides the next step.
26. **LA-D26.** Stage 2 keeps noise(a) = max(2, flips(parent, a)) and noise = max(2, flips(parent)) on the set commit `ae7f42d` ([L4 Iteration](L4-agent-evaluation.md#iteration), rule 5) (Ulrich, 2026-12-01). The A/A pair is `s2-b9` and `s2-b10`. Constraint:
    - Each stage 2 iteration has a first parent and a second parent. The first evaluation runs against the first parent. The confirm evaluation runs the same prompt commit against the second parent.
    - The first parent of the first iteration is `s2-b9`, and the second parent is `s2-b10`. This replaces the single parent of [LA-D22](#decisions), [LA-D24](#decisions) and [LA-D25](#decisions).
    - Each evaluation uses the noise of its own parent.
    - A `revert` of the first evaluation gives `revert`, with no confirm evaluation. A `revert` of the confirm evaluation gives `revert`.
    - A first evaluation with no verdict gives no verdict, with no confirm evaluation. A confirm evaluation with no verdict gives no verdict.
    - A `keep` of the two evaluations gives `keep`. The first evaluation and the confirm evaluation of the kept prompt commit become the first parent and the second parent of the next iteration.
    - In stage 2, a new baseline of [LA-D17](#decisions) or [LA-D18](#decisions) runs twice with the same prompt. The second run uses `--replicate <first id>`. The two evaluations become the first parent and the second parent.

27. **LA-D27.** Stage 2 starts its iterations on the set commit `81b5050` (Ulrich, 2026-12-01). The commit adds a scope sentence to the `task.md` of d02 on top of `ae7f42d` ([LA-D17](#decisions)). Constraint:
    - The baseline of [LA-D17](#decisions) runs twice: `s2-b11`, then `s2-b12` with `--replicate s2-b11`. The set `81b5050` gets no A/A pair.
    - The first parent of the first iteration is `s2-b11`, and the second parent is `s2-b12`. This replaces the parents `s2-b9` and `s2-b10` of [LA-D26](#decisions).
    - For the rest of stage 2, [L4 Iteration](L4-agent-evaluation.md#iteration), rule 6 does not apply. The dev cases at the ceiling stay in the dev set.
    - [LA-D19](#decisions) applies to each target aspect.
    - The noise rule of [LA-D26](#decisions) stays.
    - The set `ae7f42d` and its A/A pair `s2-b9` and `s2-b10` are not the parent of any iteration.
28. **LA-D28.** Stage 2 starts its iterations on the set commit `3506c6c` (Ulrich, 2026-12-02). The commit holds the set fixes of the todoapp base for d01 to d05 ([LA-D17](#decisions)). The base of d01 to d05 is `7cc101a`. Constraint:
    - A test that fails only under load is a defect. The set author finds its root cause and fixes it before a baseline (Ulrich, 2026-12-02).
    - The baseline of [LA-D17](#decisions) runs twice: `s2-b15`, then `s2-b16` with `--replicate s2-b15`, on an idle host. The set `3506c6c` gets no A/A pair.
    - The first parent of the first iteration is `s2-b15`, and the second parent is `s2-b16`. This replaces the parents `s2-b11` and `s2-b12` of [LA-D27](#decisions).
    - The evaluation `s2-b13` is void and is not the parent of any iteration.
    - Each other constraint of [LA-D27](#decisions) stays: rule 6 does not apply, [LA-D19](#decisions) applies, and the noise rule of [LA-D26](#decisions) stays.
29. **LA-D29.** An invalid diagnosis gets one more attempt ([L4 Diagnosis](L4-agent-evaluation.md#diagnosis), rule 10) (Ulrich, 2026-12-02). Constraint:
    - The runner change is a change of [LA-D18](#decisions). After `s2-i2` and its confirm, the baseline runs twice at the new engine commit, and the two evaluations become the parents of the next iteration.
    - `s2-i2` and its confirm run on the engine commit of `s2-b15`. The runner change merges after the confirm.
    - The verdicts of `s2-i1`, `s2-i1c` and `s2-i2` stay as the runner of their time gave them.
30. **LA-D30.** The kept A7 change of `s2-i2` and `s2-i2c` is the last stage 2 iteration, unless the A9 rule below demands one more (Ulrich, 2026-12-02). Constraint:
    - The kept A7 change is in the engine `main` at `f863078c` (engine #740).
    - The parents after the runner change are `s2-b17`, then `s2-b18` with `--replicate s2-b17`, at the engine commit `dc80e026`.
    - When the first parent has at least 18 good runs on A9, stage 2 runs no A9 iteration and goes to the stage gate. With 17 or fewer, stage 2 runs one A9 iteration. `s2-b17` has 19.
    - The evaluation host has `rsync`, because all 20 held-out `setup.sh` files call it (2026-12-03).
31. **LA-D31.** The stage gate of stage 2 passes with `s2-g2` at the engine commit `dc80e026` and the set `3506c6c` (2026-12-03). Constraint:
    - `s2-g1` stopped at `setup.sh` before any run, because `rsync` was missing on the host. The gate line still counts it, so `s2-g2` shows 1 earlier held-out evaluation (Ulrich, 2026-12-03).
32. **LA-D32.** LA7 passes its [exit gate](LA7-secret-guard.md#exit-gate). Its three pull requests merge into the engine `main` as `095ff576`, engine #745, a merge commit that Ulrich approved (2026-12-04). Constraint:
    - PR 1 #741 merges as `8803c9c0`, PR 2 #743 as `f581a8ee` and PR 3 #744 as `d40d3d29`. The jobs `check`, `e2e` and `agent-e2e` pass in the CI runs 47133390775, 47146211611, 47149131803 and, for #745, 47151334380.
    - Checks 1 to 11 and 15 pass on `d40d3d29`. `pnpm run verify` on macOS gives 6838 tests, 0 fail and 20 skipped. Check 12 passes on the root branch of the LA7 page sync.
    - Check 13 passes on the PR 3 head `bfb757f9` with `anthropic/claude-sonnet-5-5:medium`. Each of the seven conditions passes: 1, exit `0`, `end` `completed`, 1 tool call; 2, 2 session files, mode `0600`, 2 `assistant` entries each; 3, 0 and 0 matches of 2 credential values; 4, the same `auth.json` digest and mode; 5, 0 `secret_exposed` lines; 6, 0 `git status` lines; 7, exit `0`, an error result of `bash` and the marker in 0 of 3 files.
    - Check 14 runs on the evaluation host at the engine commit `d3be76b2`, the merge of `095ff576` into the iteration branch `eval/swe-3`. Item 1: 0 of 32 files exit `1`. Item 2: `s2-b19`, then `s2-b20` with `--replicate s2-b19`, each 20 of 20 passes, 0 wall ends, 0 blocked tool results in `report.md` and 0 in the `swe@1` sessions. `s2-b19` and `s2-b20` are the first parent and the second parent of the next stage 2 iteration. Item 3: `s2-g3` gives 40 of 40 passes, 0 breaches and the verdict `pass`.

## Open questions for Ulrich

None.
