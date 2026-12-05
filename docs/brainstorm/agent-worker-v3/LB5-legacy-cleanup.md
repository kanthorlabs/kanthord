# LB5. Legacy cleanup

Status: `reviewed`. Parent: [LB](LB-worker-build.md). Base: engine `feature/worker-v3` after LB4 PR 2. Line numbers are of engine `43438314`, unless a citation names another commit.

## Goal

LB5 deletes the legacy open path of the worker after the switch of `agent.open` (LB2 PR 4). After LB5, the worker opens each session only through `openAgent`. No code, test or current-state page reads `agentPort`, `openSessionRuntime` or the `finishTurn` patch of the worker. Each symbol that a reader outside the worker still reads stays. LB5 changes no behavior: `chain-golden.txt` stays byte-identical.

## Entry state

LB5 starts after LB4 PR 2. Before PR 1, tag the merge commit of LB4 PR 2 as `lb5-base`. Each check of LB2 and LB3 passes, and the CI checks of LB4 pass: L4-AC1 to AC12 and L7-U1 to U6.

1. **Switch.** The port `agent.open` of `src/worker/unit/agent-open.ts` calls `openAgent` ([L6 The port `agent.open`](L6-worker.md#the-port-agentopen)). No file other than `agent-port.ts` and `agent-port.test.ts` imports `src/worker/unit/agent-port.ts`. `testSessions` of `src/worker/unit/test-support.ts` opens through the new port.
2. **Budget.** `ExecutionBudget` takes its count from `turn_end` of `observe`, and `turnEnded` is gone with its readers ([L6 Budget and ends](L6-worker.md#budget-and-ends), rules 3 to 5). The worker marks the wall end after a contract wall end. The port maps an open failure by the state of the stop signal and of the budget (L6-U12), and `worker-ports.ts` does not import `endedByBudget`. `native-agent.ts` holds no patch of `finishTurn`, and `agent-open.ts` does not call `budget.agentContext`.
3. **Moved parts.** `src/worker/unit/agent-open.ts` holds the types and the functions that its consumers read: `SessionModelRequest`, `SessionModelFactory`, `SessionTrace`, `SessionTraceStart`, `SessionTraceFactory`, `SessionOpenRequest`, `planOf` and `checkoutsRootOf`. The moved `planOf` reads `getProfile(...).confined`. The test of the new port, or `src/agent/agent-contract.test.ts`, holds each case of `src/worker/unit/agent-port.test.ts` with its title. `FORBIDDEN_MODULES` of `foundry-boundary.test.ts` names `src/worker/unit/agent-open.ts`.
4. **Session.** The contract builds the session kind `directory` with `SessionManager.create(cwd, directory, { id })` (LB1 PR 3). The port gives the kind `memory` when the host gives no session root ([L6 The port `agent.open`](L6-worker.md#the-port-agentopen), input row Session).
5. **Events.** The worker reads `TurnEnd` and the events. LB2 PR 4 deletes `countTurns` (`src/agent/pinned-layers.ts:85-94`), the alias `modelOutput` (`src/agent/redaction.ts:36`, `:539` at the LB base `095ff576`), the local function that it returns (`:531`) and its cases. It removes the call of `promptStop` (`src/worker/unit/native-agent.ts:205`) and the span attributes of `ToolProcesses.take` and `takeTimeout`. `agent-telemetry.ts` imports no `ToolProcesses` and no `ToolTimeout`. `telemetry.test.ts` holds no fake of `take` or `takeTimeout`, and does not import `ToolTimeout`.
6. **Secret guard.** Each worker session holds the secret guard of the contract (LA7, LB2 PR 4). L1 U17 and U18 pass in `src/agent/agent-contract.test.ts`, and L1 U19 passes in `src/agent/hooks/secret-guard.test.ts` and, for the open that fails, in `src/agent/agent-contract.test.ts` ([L1 Unit-level rules](L1-model.md#unit-level-rules)).
7. **Orphans.** `promptStop`, `exhaustedAfterTurn` and `agentContext` stay after LB2 PR 4. Only tests read `promptStop` and `exhaustedAfterTurn`. Only `agent-port.ts` and tests read `agentContext` (`src/worker/unit/agent-port.ts:167` at engine `f4574edb`). LB5 PR 1 deletes the three ([Scope](#scope)).

## Exit state

- `src/worker/unit/agent-port.ts` and `src/worker/unit/agent-port.test.ts` do not exist.
- `src/agent/agent-session.ts` holds `openSession`, `openPathGuards`, `openContractRuntime`, `closeRuntime` and `withDeadline`. `openSession` keeps its readers `src/workbench/service.ts:409` and `src/agent/redaction-test-support.ts:210` until the Workbench rebase.
- The interim redaction module keeps each part that `openSession` reads: `src/agent/redaction.ts` and the hooks `src/agent/hooks/input-redaction.ts`, `marker-restore.ts` and `assistant-redaction.ts` ([L1 Secret guard](L1-model.md#secret-guard), rule 9). Its only parts that the worker alone reads are the alias `modelOutput` (`native-agent.ts:242`), which LB2 PR 4 deletes, and `openSessionRuntime`, which PR 2 deletes. `src/workbench/service.ts` reads each other export that the worker reads: `redactionSummary` and `SessionRedaction`. `KnownSecrets` lives in `src/agent/secret-scan.ts` after LA7.
- `endedByBudget` (`src/worker/unit/step-support.ts:84-90`) stays, with its readers through `budgetMapped`: `step-affected-run`, `step-agent-open`, `step-env-setup`, `step-examine-turn`, `step-inputs-read-host`, `step-judgement`, `step-setup-entries` and `step-verify-node`. The private `endedByBudget` of `chain-walk.ts:222` is another function, and it stays.
- The tests of `src/agent/agent-session.ts` live in `src/agent/`. No test of `src/worker/unit/` tests `src/agent/tool-table.ts`.
- The worker boundary of `eslint.config.js` admits only agent modules that a file of `worker-unit` or `apps-worker` imports.

## Scope

| Change  | File                                                          | Content                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Deleted | `src/worker/unit/agent-port.ts`                               | `agentPort`, `SessionBudget`, `AgentPortInput`, `PortSession`, `SessionPort`, `guardsOf`, `sessionManagerOf` with its in-memory branch                                                                                                                                                                                                                                                                                 |
| Deleted | `src/worker/unit/agent-port.test.ts`                          | The 7 cases of the old port                                                                                                                                                                                                                                                                                                                                                                                            |
| Changed | `src/worker/unit/foundry-boundary.test.ts`                    | `FORBIDDEN_MODULES` loses `src/worker/unit/agent-port.ts` (`:25`)                                                                                                                                                                                                                                                                                                                                                      |
| Changed | `src/worker/unit/budget.ts`                                   | Deletes `exhaustedAfterTurn` (`:79-81`), `agentContext` (`:88-100`), the set `agents` (`:19`) and each cancel of that set                                                                                                                                                                                                                                                                                              |
| Changed | `src/worker/unit/budget.test.ts`                              | The case `:7` loses the asserts of `exhaustedAfterTurn` and `agentContext`. The case `:65` leaves; the case `:92` covers the wall end                                                                                                                                                                                                                                                                                  |
| Changed | `src/worker/unit/steps-examine.test.ts`, `evaluation.test.ts` | The fakes at `:373` and `:580` end the wall with `budget.wallDeadlineReached()` and a thrown `DeadlineExceeded`, in place of `budget.agentContext(...)`                                                                                                                                                                                                                                                                |
| Changed | `src/worker/unit/native-agent.ts`                             | Deletes `promptStop` (`:65`) and its cases `native-agent.test.ts:746-769` and `:771-792`. L1 U18 covers their rule on the contract path ([Credential statement](#credential-statement))                                                                                                                                                                                                                                |
| Deleted | `src/worker/unit/tool-table.test.ts`                          | The case `:59` goes to `src/agent/tool-table.test.ts`, with `WallTimer` in place of `ExecutionBudget` and without the asserts of `take` (`:151-152`). The cases `:276` and `:288` go there too. The case `:155` goes to `src/worker/unit/host-tools.test.ts`, and asserts the host tool names against `getProfile(...).tools.host` in place of `allowlist` (`:173`, `:191`). The case `:194` leaves with `takeTimeout` |
| Changed | `src/agent/agent-session.ts`                                  | Deletes `openSessionRuntime` (`:258-262` at engine `f4574edb`), `guardedRuntime` (`:326`) and `RuntimeBindings` (`:83-85`). LA7 PR 2 gives `openContractRuntime` its own parts function (LA7-D4), so `openSessionRuntime` is the last caller of `guardedRuntime`                                                                                                                                                       |
| Moved   | `src/worker/unit/agent-session.test.ts`                       | To `src/agent/agent-session.test.ts`, without the case `:212-222`. It builds its model and its model runtime as `src/agent/agent-contract.test.ts` does. It imports `fauxAssistantMessage` from `@earendil-works/pi-ai` and `scriptedProvider` from `src/agent/test-support.ts`. It reads no `ExecutionSetup`                                                                                                          |
| Changed | `src/agent/catalog.ts`                                        | Deletes `isConfinedAgent` (`:165`)                                                                                                                                                                                                                                                                                                                                                                                     |
| Changed | `src/agent/tool-table.ts`                                     | Deletes `allowlist` of `sessionTools` (`:101`, `:106`, `:108`, `:158`), `take` (`:78`), `takeTimeout` (`:90`), `recordTimeout` (`:84`, `:127`), the interface `ToolTimeout` (`:34-37`), the map `ended` with its write (`:41`, `:58-59`) and the map `timeouts` (`:42`)                                                                                                                                                |
| Changed | `eslint.config.js`                                            | The worker boundary (`:626-643`) loses each agent module that no file of `worker-unit` or `apps-worker` imports: after PR 2, `agent-session`, `hooks/checkout-confinement`, `hooks/tool-allowlist` and each other name that check 6 finds                                                                                                                                                                              |
| Changed | Root `docs/`                                                  | See [Pages](#pages)                                                                                                                                                                                                                                                                                                                                                                                                    |

### Pages

The root pull request changes each sentence of today that names the legacy path to the contract path:

- `docs/brainstorm/agent.impl.md`, sections of `agentPort`, the guards, `modelOutput` and the tests of `agent-port.test.ts`;
- `docs/brainstorm/worker-service.impl.md` and `docs/brainstorm/worker-service.vocabulary.md`, the guard row and the close through `agentPort`;
- `docs/brainstorm/HANDOFF.md`, the items that name `agentPort`;
- `docs/explanation/native-agent.html`, the open through the agent port;
- `docs/explanation/coder-worker.html`, the override of `agent.finishTurn`.

The layer pages of `docs/brainstorm/agent-worker-v3/` and the pages of `docs/brainstorm/worker-execution-refactor/` stay. They record the design from the code of their base.

## Credential statement

- Same: a thrown error of `prompt` and the error text of a provider failure reach the failure reason. The contract scans that reason first ([L1 Secret guard](L1-model.md#secret-guard), rule 5). A reason with a finding becomes the blocked text. Today the cases `native-agent.test.ts:746-769` and `:771-792` prove the rule through `promptStop`, with the OAuth tokens from before and after a refresh. On the contract path, L1 U18 proves it in `src/agent/agent-contract.test.ts`, and the guard reads the known-secret source before each scan (rule 1). L1 U19 and L3-U19 hold the case of a value that the source no longer gives, so the token from before a refresh stays known. LA7 builds U18, so it passes before LB2 PR 4 removes the call of `promptStop`. LB5 PR 1 deletes the two old cases.
- Same: the case `agent-port.test.ts:353` (no `auth.json`) keeps its title in the test of the new port or in `agent-contract.test.ts`. Check 14 proves it.
- The case `agent-port.test.ts:312` (the marker, never the secret) leaves with the marker. On the contract path, a `send` whose text holds a secret refuses, so no tool gets that secret (L1 U17).

## Pull requests

Each pull request merges into `feature/worker-v3` and ships under [LB How each pull request ships](LB-worker-build.md#how-each-pull-request-ships).

| PR      | Change                                                                         | Checks                          |
| ------- | ------------------------------------------------------------------------------ | ------------------------------- |
| PR 1    | The worker side: the rows of `src/worker/unit/` of [Scope](#scope)             | Checks 2, 4, 5, 8, 10 to 12, 14 |
| PR 2    | The agent side: the rows of `src/agent/` of [Scope](#scope) and the moved test | Checks 1, 3, 7, 9 to 12, 14     |
| PR 3    | The worker boundary of `eslint.config.js`                                      | Checks 6, 10                    |
| Root PR | [Pages](#pages), on the root `feature/worker-v3`                               | Check 13                        |

## Checks

LB5 is a build step. It holds no acceptance check of its own. These gates prove that no legacy code is left. Run each from `engine/`, unless the gate names the root.

1. `rg -n -w -e agentPort -e openSessionRuntime -e PortSession -e SessionPort -e SessionBudget -e AgentPortInput -e guardsOf -e isConfinedAgent -e exhaustedAfterTurn -e agentContext -e countTurns -e modelOutput -e guardedRuntime -e RuntimeBindings -e takeTimeout -e recordTimeout -e ToolTimeout -e promptStop -e refreshSecrets -e addSecrets src scripts eslint.config.js`, `rg -n -F 'secrets: readonly string[]' src/worker/unit/native-agent.ts src/worker/unit/agent-telemetry.ts` and `rg -n -w -e matcher -e knownMatcher src/worker/unit/agent-telemetry.ts`. Pass: each command prints nothing and exits `1`.
2. `rg -n 'agent-port' src scripts eslint.config.js`. Pass: no output.
3. `rg -n -w finishTurn src`. Pass: each line lies in `src/agent/agent-contract.ts`.
4. `rg -n -w sessionManagerOf src`. Pass: each line lies in `src/agent/agent-contract.ts`.
5. `rg -n -w endedByBudget src/worker/unit/worker-ports.ts`. Pass: no output.
6. ``for n in $(sed -n '/fileInternalPath: `{\${\[/,/\]\.join/p' eslint.config.js | grep -oE '"[a-z][^"]*"' | tr -d '"'); do rg -q -g '!*.test.ts' -g '!*.linux-test.ts' -g '!**/test-support.ts' -g '!**/*-test-support.ts' "agent/$n\.ts\"" src/worker/unit src/apps/worker || echo "$n"; done``. Pass: no output. Each agent module of the worker boundary has an importer that is not a test file.
7. `test ! -e src/worker/unit/agent-port.ts && test ! -e src/worker/unit/agent-port.test.ts && test ! -e src/worker/unit/agent-session.test.ts && test ! -e src/worker/unit/tool-table.test.ts && test -e src/agent/agent-session.test.ts`. Pass: exit `0`.
8. `rg -n -w turnEnded src -g '!src/worker/unit/agent-telemetry.ts'`. Pass: no output. The private method `turnEnded` of `agent-telemetry.ts` (`:210`, `:371`) is another function.
9. `rg -n -e '\ballowlist\b' -e '\btake\(' -e 'this\.ended' -e '\bended = ' -e '\btimeouts\b' src/agent/tool-table.ts`. Pass: no output.
10. `pnpm run verify`. Pass: exit `0`.
11. `git diff --exit-code lb5-base -- src/worker/unit/chain-golden.txt`. Pass: exit `0`, and `chain-golden.test.ts` passes.
12. The CI jobs `check` and `e2e` of the pull request pass. Pass: their test logs list each of these as passed and none as skipped: the case "native turn budget aborts after the first tool turn" of `native-agent.test.ts`, L6-U11, L6-U12, L6-U13, L1 AC18 and L6-AC3.
13. From the root: `rg -n -w -e agentPort -e agent-port -e openSessionRuntime -e PortSession -e SessionPort -e guardsOf -e promptStop -e exhaustedAfterTurn -e takeTimeout -e modelOutput -e countTurns -e isConfinedAgent docs --glob '!docs/brainstorm/agent-worker-v3/**' --glob '!docs/brainstorm/worker-execution-refactor/**'`, `rg -n 'finishTurn' docs/explanation`, and `rg -n -e 'kanthord\.session\.(redaction_|unkept|restore_blocked|compaction_residual|thinking_kept)' -e '&lt;redacted:RULE&gt;' docs/explanation/worker-contract.html`. Pass: no output.
14. `for t in 'path_refused: a re@1 session refuses a read of @absolute' 'path_refused: a re@1 session over a workspace with no checkout' 'path_refused: a later handler that rewrites a checked path' 'the active tools equal the declared set' 'a capability resource starts at the open and stops at the close' 'the close ends at the cleanup deadline'; do rg -q -F "$t" src/worker/unit/agent-open.test.ts src/agent/agent-contract.test.ts || echo "$t"; done`. Pass: no output.

## Handoffs

- **To the Workbench rebase.** `openSession`, `openPathGuards`, `assistantRedaction`, `SessionRedactionInput` and `ReusedRedaction` stay for `openSession`, which the Workbench Service and `redaction-test-support.ts` read ([L3-D41](L3-agent.md#decisions)). The Workbench rebase deletes them with the interim redaction module ([L1 Secret guard](L1-model.md#secret-guard), rule 9).

## Decisions

1. **LB5-D1.** LB5 runs after LB4 and before the worker gate. Constraint: it needs only LB2 PR 4; the worker gate runs on code with no legacy open path.
2. **LB5-D2.** The worker pull request comes before the agent pull request. Constraint: `src/worker/unit/agent-port.ts` imports `openSessionRuntime` and `isConfinedAgent` (`:15`, `:18`) until PR 1 deletes it.
3. **LB5-D3.** The session manager of a worker session comes only from the contract. Constraint: no worker code calls pi `SessionManager`; an absent session root gives the kind `memory`.
4. **LB5-D4.** LB5 changes no behavior. Constraint: `chain-golden.txt` stays byte-identical; each deleted symbol has no reader at the base of LB5 other than the rows of [Scope](#scope).
5. **LB5-D5.** The root pull request changes only the current-state pages outside `docs/brainstorm/agent-worker-v3/` and `docs/brainstorm/worker-execution-refactor/`. Constraint: check 13 gives no output.
6. **LB5-D6.** L1 U18 of LA7 covers the credential rule of `promptStop` on the contract path before LB2 PR 4 removes the call of `promptStop`. L1 U19 and L3-U19 of LA7 cover the token from before a refresh. LB5 PR 1 deletes the old cases. Constraint: each credential rule keeps its strength in each pull request ([LB G4](LB-worker-build.md#goals)).

## Open questions for Ulrich

None.
