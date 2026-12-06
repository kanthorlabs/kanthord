# Review: the slash commands of Daily

Paths are relative to the repository root unless they name a screen.
Short names: `mission.md` = `engine/docs/cli/mission.md`. `ms.md` = `docs/brainstorm/mission-service.md`. `ms.impl.md` = `docs/brainstorm/mission-service.impl.md`. `wb.md` = `docs/brainstorm/workbench-service.md`. `pi/` = `engine/node_modules/@earendil-works/pi-coding-agent/` (version 1.1.0, `pi/package.json`). Screens are under `scratchpad/kd-ui/project/`.
HANDOFF line numbers follow the working tree of today, which holds 7 uncommitted lines.

## 1. Claim check

| Claim | Verdict | Evidence |
|---|---|---|
| B1: one mission per project, created with the project | Confirmed | `docs/brainstorm/architecture.md:39-41`, `mission.md:54`, `engine/docs/cli/project.md:202-203` |
| B1: no engine record groups nodes into a feature | Confirmed | `Node` holds no group field (`mission.md:1306`). `tags` match workers (`mission.md:336`), so they cannot carry a feature. `Mission` holds no state (`mission.md:1304`). |
| B1: "a node set is a UI record; add a HANDOFF item if a reader appears" | Wrong in part | Readers exist today: `/status <feature>`, the feature pill, the feature status card (`Main.dc.html:110-114`), canvas rule 15. A record or a convention is needed now. See section 3. |
| B2: an import that omits a node retires it | Confirmed, incomplete | `mission.md:338`, `mission.md:342`. It retires only a node in `Pending` or `Available` with attempt 0 (`ms.md:193-194`). An omitted terminal node refuses the import with `mission.import.terminal_change` (`mission.md:346`). An omitted started node fails the import condition (`ms.md:192-195`). |
| B2: apply confirms the exact retirement set | Confirmed | `mission.md:339`, `mission.md:1139`. Apply also requires `reason` and the expected `mission_version` (`mission.md:1137`). A stale version answers `mission.version.conflict` (`mission.md:160`, `mission.md:359`). |
| B3: a mutation tool runs only after the human approves the call | Confirmed | `wb.md:61-63`. The approval snapshot holds `operation_id` and `input` (`docs/brainstorm/workbench-service.impl.md:43`). |
| S1: receipts must not show operation names | Confirmed on screens | `MissionChat.dc.html:42`, `MissionChat.dc.html:90`, `DailyDay.dc.html:67`. Also `PlanFresh.dc.html:91`, `PlanResume.dc.html:114`. |
| S2: pi has no clear; `/new` starts a new session; compaction deletes no entry | Confirmed | `pi/docs/slash-commands.md:23`, `:30`; `pi/docs/sessions.md:40` |
| S3: DailyLens fallback contradicts Main | Confirmed | `DailyLens.dc.html:205` against `Main.dc.html:110-111` |
| S4: no membership, no per-project role | Confirmed | `engine/docs/cli/project.md:211-212`, `docs/brainstorm/gateway-service.md:80-82` |
| S5: a footprint alert waits for an acknowledge | Confirmed | `engine/docs/cli/footprint.md:50-51`, `:161`. The alert channels are the banner, the badge, the CLI and a log record (`docs/brainstorm/footprint-service.md:121`, `:136`). |
| `pi.registerCommand` with `getArgumentCompletions` | Confirmed | `pi/docs/extensions.md:77`; `pi/dist/core/extensions/types.d.ts:1147-1153`, `:1207` |
| `prompt()` runs an extension command before any model turn | Confirmed for pi, false for the Workbench of today | `pi/docs/sdk.md:64`; `pi/dist/core/agent-session.js:1522-1532`. The Workbench calls `prompt(text, { expandPromptTemplates: false })` (`engine/src/workbench/service.ts:678`), and that flag turns off the dispatch (`pi/dist/core/agent-session.d.ts:177-178`). |
| An unknown `/foo` sends nothing to the model | False in pi | pi passes an unregistered `/foo` to the input handlers, then to the model (`pi/dist/core/agent-session.js:1636-1643`, `:1536-1541`). |
| A command waits while a run is active | KanthorD refuses more than pi, allowed | pi runs a command even during streaming (`pi/dist/core/agent-session.js:1524`). The Workbench refuses a message during a run with 409 `workbench.session.run_active` (`engine/docs/cli/workbench.md:36`, `wb.md:28`, `wb.md:70`). |
| `pi.sendMessage` puts the card in the session file and the model context | Confirmed | `pi/docs/extensions.md:230`. pi sends `content` as user text and never sends `details` (`pi/docs/message-types.md:235`). |
| `pi.appendEntry` stays out of the model context | Confirmed | `pi/docs/extensions.md:229`. Data used outside one session belongs in external storage (`pi/docs/extensions.md:231`). |
| `AgentSession.compact(instructions)` | Confirmed | `pi/dist/core/agent-session.d.ts:707`. It aborts the active operation first (`:703-704`). It can fail when the provider is unavailable (`pi/docs/sessions.md:44`). |
| `newSession({ parentSession })` links the old file | Confirmed | `pi/docs/session-format.md:72-76`, `pi/dist/core/agent-session-runtime.d.ts:80-86` |
| Auto compaction at window minus `reserveTokens` 16384; keeps `keepRecentTokens` 20000 | Confirmed | `pi/docs/compaction.md:29-35`, `:45`; `pi/docs/settings.md:70-72` |
| "KanthorD sets these values through `SettingsManager.inMemory`" | Wrong | KanthorD passes only telemetry flags (`engine/src/agent/agent-session.ts:128-131`). pi defaults hold. `docs/brainstorm/agent.impl.md:364` describes the worker `agentPort`, not the Workbench. |
| Compaction summary format | Confirmed | `pi/docs/compaction.md:236-274` |
| "Footprint covers instance sessions only" | Wrong | The `workbench` kind measures Workbench sessions (`docs/brainstorm/footprint-service.md:53`, `docs/brainstorm/footprint-service.impl.md:33`). It holds statistics only, with no delete and no rule (`docs/brainstorm/footprint-service.md:64`). |
| A Workbench session holds no tool of a secret operation | Confirmed | `wb.md:60` |
| One run at a time | Confirmed | `wb.md:70`, `engine/docs/cli/workbench.md:36` |
| Workbench opens `swe@1` and `re@1` only | Confirmed | `engine/docs/cli/workbench.md:9` |
| HANDOFF defines `/` from a pi capability | Wrong in part | The item names prompt templates for `/` (`docs/brainstorm/HANDOFF.md:170`). A prompt template expands into a model turn (`pi/dist/core/agent-session.js:1546-1549`). |
| `/status` reads: `project.list/get` (`paused_at`), `mission.get`, `mission.node.list/get`, `scheduler.execution.list`, `scheduler.eligibility.get`, `agent.cooldown.list`, `worker.registration.list`, `worker.instance.list` | Confirmed as human reads | `engine/docs/cli/project.md:195-197`, `mission.md:219`, `engine/docs/cli/scheduler.md:185`, `:188`, `engine/docs/cli/agent.md:45`, `engine/docs/cli/worker.md:123`, `:128` |
| "Provider on cooldown" explains a stall | Wrong in part | A cooldown holds one credential copy (`engine/docs/cli/agent.md:381`). The chain falls back to the next entry. Work stalls only when `agent get` answers `cooling` (`engine/docs/cli/agent.md:99-101`). Clear needs credential and holder (`engine/docs/cli/agent.md:397`). |
| "Worker with no heartbeat since a time" | No read | `connection` is `null` after 60 s with no time (`engine/docs/cli/worker.md:684`). The registration record holds no heartbeat field (`engine/docs/cli/worker.md:506-518`). |
| "machine of Minh" | No read | `engine/docs/cli/worker.md` defines no owner of an instance or a machine. |
| Buttons: `project.pause`, `project.resume`, `agent.cooldown.clear` | Confirmed | `engine/docs/cli/project.md:167-168`, `:195`; `engine/docs/cli/agent.md:46`. A pause ends no live execution (`engine/docs/cli/project.md:208`). |
| No read joins Available work to live instances | Confirmed | `docs/brainstorm/HANDOFF.md:94` |
| `mission.graph.get` blocked; `depends_on` from `node list` | Confirmed | `mission.md:220`, `mission.md:1306` |
| `/since`: `tracking.trace.list --project --from` | Confirmed | `engine/docs/cli/tracking.md:54` |
| An act trace names the act, the node and the human reason | Partly | The trace names the act and the node (`ms.impl.md:1008-1016`). The reason is a separate telemetry text `<root_span_id>:reason` (`ms.impl.md:1017`), read with `tracking.text.get` (`engine/docs/cli/tracking.md:64`). |
| Inbox snooze: `snoozed_until` at most 30 days | Confirmed | `mission.md:697-701` |
| `mission.inbox_item.reply` planned, layer I2 | Confirmed | `ms.impl.md:534`; no CLI row in `mission.md` |
| Discovery: "secret material stays on a page" | Confirmed | `wb.md:60` |
| `kanthord run agent`, `config`, `serve`, `auth`, `upgrade` have no route | Confirmed | `engine/docs/cli/run.md:9`, `engine/docs/cli/other.md:35`, `engine/docs/cli/README.md:33` |
| A command "works while a provider is on cooldown" | Unverified | A message first resolves the configuration and opens the runtime (`engine/src/workbench/service.ts:670-675`). A refused setup refuses the command too. The command itself makes no model call. |

## 2. Design review

- **The rule.** "A command runs with no model turn and gives an exact answer from engine reads or one exact Daily act" is sound. It makes a command instant, free and closed to injected text. It also gives a clear test for each candidate.
- **`/status`.** It earns its place. Plain text needs a model turn and tool calls for the same counts. A button needs a target, and the command takes any target. It needs correct "Why it waits" sources (B9, B10, S13).
- **`/since`.** It earns its place. The window is exact, and plain text cannot pick a window with no model.
- **`/plan` (planned).** It earns its place as the one way to create a feature chat. `@` needs a chat that exists. Keep it out of the shipped menu until the Advisor exists (S15).
- **`/remind` (planned).** It earns its place. Plain text needs a model turn plus a mutation tool with an approval. Its record must live outside the session (S9).
- **Leave out `/needs`, `/report`, `/compact`, `/clear`, act commands.** Agreed. A button carries the confirm, the reason and the consequence line. pi compacts by itself.
- **Header pill.** It is a good replacement for `/needs`. "Posts it at the bottom" makes the second copy that the proposal rejects. Open the list in a side panel (S6).
- **Compact and clear.** Agreed: no command. The rare reset belongs in the context popover. Drop the scheduled day-close compaction, because pi already compacts and the diary uses engine reads (S7).
- **Engine discovery.** No new command is earned. The table skips `scheduler.queue.list` and `scheduler.queue.peek`, which give an exact "claimable now" count (S13). The table has small errors (S14).
- **Runtime path.** The proposal assumes a path that the Workbench does not have today: dispatch is off, unknown commands reach the model, and no route serves the menu or the completions (B5, B6).
- **Untrusted text.** A card enters the model context as user text. Keep external strings in `details` (S10).

## 3. B1 and B2

### B1: one mission per project

The engine holds one mission per project. The UI unit "feature" is a feature chat plus its node set inside the mission of one project.

Terms:
- **Project.** The engine project and its one mission. The UI never shows the word "mission".
- **Feature.** One feature chat and its node set. It belongs to one project.
- **Feature chat.** "Plan · Passkey sign-in". The human plans, applies and executes in the same chat (canvas rule 12).
- **Node.** An engine node. It belongs to exactly one feature.

Feature key. The recommendation is a plan file name prefix: `<feature-slug>--<node-slug>.md`.
- A plan file name is lower case, ends in `.md` and holds no path separator (`mission.md:1100`). It is unique among the nodes of a mission that are not retired (`ms.md:23`).
- `mission.node.list` then gives the node set of a feature with no new store. The CLI export keeps it.
- A node with no known prefix shows in the group "Other nodes" of its project.
- The feature chat record holds the project and the slug only.
- The alternative: store the node ids of `ImportResult.assigned_ids` (`mission.md:1315`) in a Workbench record. Trade-off: a second record, which also needs each `node.create` of the chat.

Screen changes:
- Canvas rule 6: "One feature is one chat and a set of nodes in the mission of its project. The nodes touch many repositories and include work that is not code."
- Canvas rule 12: "Apply adds the nodes of the feature to its project" in place of "Apply creates the mission".
- Canvas rule 14: "A feature or a project of any size shows as state counts, running nodes and one cell per node."
- Canvas rule 15: "An item that needs the human lives on its node. It shows in the chat of the feature of the node and in Daily."
- Canvas title t2: "Feature chats · plan, then execute".
- `Main.dc.html:110`: "feature status · Acme Platform › Passkey sign-in".
- `MissionChat.dc.html:28`: "Applied · Wed 2 Dec · 28 nodes". `:42`: "28 nodes added to Acme Platform · Wed 11:05". `:122`: "The item lives on its node."
- `Plan.dc.html:44`: "Feature · Passkey sign-in · 6 nodes".
- `DailyReport.dc.html:30`, `:36`: group by project, then by feature (B4).

### B2: the import covers the whole mission

A feature chat cannot send only its own nodes:
- In Acme Platform, a Data export import with 6 files omits the Completed nodes of Passkey sign-in. The engine refuses it with `mission.import.terminal_change` (`mission.md:346`).
- With no terminal node, the same import retires every `Pending` node of Passkey sign-in with attempt 0 (`mission.md:338`, `ms.md:193`).

So the screens "Retire 0" and "each node is a create" (`PlanFresh.dc.html:88-91`, `PlanResume.dc.html:112-114`) are false for a project that holds nodes.

The Apply path:
1. Read `mission.export` in JSON. It is the exact payload that an import accepts, and it excludes retired nodes (`ms.impl.md:212`, `ms.impl.md:217`).
2. Replace the entries with the prefix of the feature by the draft. Keep every other entry unchanged.
3. Call `mission.import.preview` with the `mission_version` of the export.
4. Show the Apply card.
5. Call `mission.import.apply` with `preview_digest`, `confirmed_retirements` and `reason` (`mission.md:1137`, `mission.md:1139`).
6. On `mission.version.conflict` or `mission.import.retirement_mismatch`, read the export again and preview again.

KanthorD refuses more than the engine: Apply is off when a create, an update or a retirement names a node outside the prefix of the feature.
After execution starts, an import changes no started node (`ms.md:195`). The chat edits a started node with `node update`, or with block, then unblock with change.

## 4. Final aligned list

- B1 - status:OPEN - action:YES - One mission per project - The screens call each feature a mission. The engine holds one mission per project, created with it. A feature is a chat plus a node set. The node set has readers today, so it needs a key now. - fix:Use the terms Project, Feature, Feature chat and Node of section 3. Never show "mission". Key the node set by the plan file name prefix `<feature-slug>--`. Rewrite canvas rules 6, 12, 14, 15 and title t2, and the screen lines that section 3 lists. - why:`docs/brainstorm/architecture.md:39-41`, `mission.md:54`, `mission.md:1304`, `mission.md:1306`, `mission.md:1100`, `ms.md:23`; readers at `Main.dc.html:110-114` and canvas rule 15.
- B2 - status:OPEN - action:YES - An import covers the whole mission - A feature chat that sends only its nodes is refused when the project holds a terminal node. Else it retires every unstarted node of the other features. "Retire 0" on PlanFresh and PlanResume is false. - fix:Build the import from `mission.export` JSON plus the draft of the feature, as section 3 states. The Apply card shows the counts, each retirement by name, the reason and the problems (Final spec, Apply card). Turn Apply off when a change names a node outside the feature. Re-preview on a version conflict. - why:`mission.md:338-342`, `mission.md:346`, `mission.md:359`, `mission.md:1137-1139`, `mission.md:1314`, `ms.md:192-195`, `ms.impl.md:212`, `ms.impl.md:217`.
- B3 - status:OPEN - action:YES - Plain text acts need an approval - DailyDay shows a discard from plain text with a receipt only. The human typed "Retire", and the receipt says "Discarded". A mutation tool runs only after the human approves the call. - fix:Post an approval card before the receipt. It names the act in words, the node, its feature, its state, the reason and the consequence line. For a node in `Pending` or `Available` with attempt 0 that leaves the plan, propose Retire with its preview. For a started node, propose Discard and name the dependents that stay Pending. The receipt reads "Retired · 10:22". - why:`wb.md:61-63`, `docs/brainstorm/workbench-service.impl.md:43`, `mission.md:1154` (reason required), `mission.md:517` (Discarded satisfies no dependency), `ms.impl.md:1064` (retire admission), `ms.md:173`; screens `DailyDay.dc.html:64-67`, `Team.dc.html:82`.
- B4 - status:OPEN - action:YES - One node, one feature - DailyReport lists Recovery email template, Rate limit on reset request, Reset token audit, Add recovery codes and Add password reset under "mission Account recovery". Main lists the same nodes in the 28 nodes of Passkey sign-in. - fix:Give each node one feature on every screen. Scope the daily report to all projects and group it by project, then by feature. Replace "9 of 14 in the mission" with "<n> of <m> in <feature>". - why:B1 (one key per node); screens `DailyReport.dc.html:30`, `:36`, `:64-68` against `Main.dc.html:300-306`.
- B5 - status:OPEN - action:YES - Commands do not dispatch in the Workbench today - The Workbench sends each message with `expandPromptTemplates: false`, so pi skips extension commands. pi also sends an unregistered `/foo` to the model. - fix:Daily sessions call `prompt` with `expandPromptTemplates: true`. The resource loader keeps `noPromptTemplates` and `noSkills`, so only extension commands dispatch. Register the commands in a KanthorD extension factory beside the guards. Add a `pi.on("input")` handler that answers `handled` for text that matches `^/[a-z][a-z0-9-]*(\s|$)` with no registered command, and posts the unknown-command notice. - why:`engine/src/workbench/service.ts:678`, `pi/dist/core/agent-session.d.ts:177-178`, `pi/dist/core/agent-session.js:1522-1541`, `:1636-1643`, `engine/src/agent/agent-session.ts:146-152`, `pi/dist/core/extensions/types.d.ts:886-906`.
- B6 - status:OPEN - action:YES - No route for the `/` menu and the completions - The dashboard reaches a session only through the Workbench operations. None lists commands or asks completions. pi calls `getArgumentCompletions` only in its terminal mode, and RPC has `get_commands` with no completion. - fix:Add `workbench.session.command.list` from `session.extensionRunner.getRegisteredCommands()` and `workbench.session.command.complete` that calls `getArgumentCompletions(prefix)` and answers `{ value, label, description }[]`. Make `getArgumentCompletions` the one completion source, including features and chats. Add a HANDOFF item under Workbench Service. - why:`engine/docs/cli/workbench.md:17-26`, `pi/dist/modes/interactive/interactive-mode.js:528`, `pi/docs/rpc-commands.md:788-800`, `pi/dist/core/agent-session.d.ts:913`, `pi/dist/core/extensions/runner.d.ts:157`, `engine/node_modules/.pnpm/@earendil-works+pi-tui@1.1.0/node_modules/@earendil-works/pi-tui/dist/autocomplete.d.ts:1-5`.
- B7 - status:OPEN - action:YES - KanthorD sets no compaction value - The proposal says that KanthorD sets `reserveTokens` and `keepRecentTokens` through `SettingsManager.inMemory`. The code passes only telemetry flags, so the pi defaults hold. - fix:State "pi defaults apply: automatic compaction on, `reserveTokens` 16384, `keepRecentTokens` 20000. KanthorD sets none." - why:`engine/src/agent/agent-session.ts:128-131`, `pi/docs/settings.md:70-72`; `docs/brainstorm/agent.impl.md:364` describes the worker `agentPort`.
- B8 - status:OPEN - action:YES - Footprint measures Workbench sessions - The proposal says that Footprint covers instance sessions only. The `workbench` kind measures each Workbench session file, with no delete and no rule. - fix:Word the HANDOFF item under Footprint Service: "The `workbench` kind has no cleanup rule. One Daily session file grows for months, and no act deletes it." - why:`docs/brainstorm/footprint-service.md:53`, `:64`, `docs/brainstorm/footprint-service.impl.md:33`.
- B9 - status:OPEN - action:YES - Worker facts with no read - "No heartbeat since 16:02" and "machine of Minh" have no read. A lapsed connection reads `null` with no time, and no record names an owner. - fix:Show "<instance> is not connected" in "Why it waits" and on Team. Show the instance name only in a running line. Remove "machine of Minh" from Main and from example 1. - why:`engine/docs/cli/worker.md:684`, `:506-518`; no owner field in `engine/docs/cli/worker.md`; screens `Team.dc.html:53-54`, `Main.dc.html:329`.
- B10 - status:OPEN - action:YES - One cooldown is no wait cause - A cooldown holds one credential copy, and the chain falls back. Work stalls only when every chain entry cools. - fix:Show a cooldown line only when `agent get` answers `cooling` for an agent that a worker binding of the project names: "Every model of coder@1 is on cooldown. The first returns at 16:20." The button "Clear cooldown ▾" lists each copy as "<credential> · <holder> · until <time>". - why:`engine/docs/cli/agent.md:99-101`, `:381`, `:397`.
- B11 - status:OPEN - action:YES - No roles and no admin authority - Team shows admin and guest with no planned mark. PlanFresh says "Only the admin adds a binding. You are the admin of this project." Every authenticated human holds the same authority. - fix:Mark roles, guests and membership "(planned)" on Team, Invite and DailyLens. Replace the PlanFresh line with "data-jobs is not a binding of Acme Platform yet. Add it on the project page." Replace the Team line with "A binding of the project lists the instance." - why:`docs/brainstorm/gateway-service.md:80-82`, `engine/docs/cli/project.md:211-212`; screens `Team.dc.html:32`, `:53-55`, `:67`, `PlanFresh.dc.html:222`, `Components.dc.html:80`, `DailyLens.dc.html:160`.
- B12 - status:OPEN - action:YES - No reply operation for a thread - DailyDay says "The Slack thread #release-2-4 got the answer". MissionChat offers "Reply no in Slack". No built operation posts a reply. - fix:Delete the Slack line from the DailyDay receipt. Mark "Reply in the thread (planned)" in MissionChat. - why:`ms.impl.md:534` (reply is layer I2), `ms.impl.md:478` (Slack threads are I4); screens `DailyDay.dc.html:67`, `MissionChat.dc.html:136`.
- S1 - status:OPEN - action:YES - Receipts without operation names - Five places show an operation name. - fix:Use "28 nodes added to Acme Platform · Wed 11:05", "Revision 3 saved · 09:22" and "Retired · 10:22" (B3). Delete the `mission.import.preview` lines from PlanFresh and PlanResume. - why:Needs you review S2; screens `MissionChat.dc.html:42`, `:90`, `DailyDay.dc.html:67`, `PlanFresh.dc.html:91`, `PlanResume.dc.html:114`.
- S2 - status:OPEN - action:YES - No compact or clear chip - pi has no clear. Its reset is a new session. Compaction deletes no entry. - fix:Change canvas rule 9 to "pi compacts the agent context by itself near the window. The session file keeps each message. A fresh context starts from the context popover." Delete the chips `/compact`, `/clear` and their hint. "Start a fresh context" calls `workbench.session.create` for the Daily agent. - why:`pi/docs/slash-commands.md:23`, `pi/docs/sessions.md:40`, `engine/docs/cli/workbench.md:20`; screen `Main.dc.html:162-167`.
- S3 - status:OPEN - action:YES - Daily fallback text - DailyLens says that Daily answers from summaries only. Main shows Daily answering from engine reads. - fix:"Daily answers from KanthorD state. To send work to a chat, start with @." - why:`DailyLens.dc.html:205` against `Main.dc.html:110-111`.
- S4 - status:OPEN - action:YES - Footprint alerts in Needs you - An open footprint alert waits for a human acknowledge, and Needs you lists every item that waits for the human. - fix:Add the row "Disk · <kind> over limit" in "Holds nothing" with the button Acknowledge. Add the Needs you row to the channel list of `footprint-service.md:121` and `:136`. - why:`engine/docs/cli/footprint.md:50-51`, `:161`, `docs/brainstorm/footprint-service.md:121`, `:136`; canvas rule 14.
- S5 - status:OPEN - action:YES - HANDOFF names prompt templates for `/` - A prompt template expands into a model turn, which breaks the command rule. - fix:Change the item to "commands (`/`) are pi extension commands (`pi.registerCommand`)". Change it before the Workbench work starts. - why:`docs/brainstorm/HANDOFF.md:170`, `pi/dist/core/agent-session.js:1546-1549`; CLAUDE.local.md design order (upper layer first).
- S6 - status:OPEN - action:YES - The pill opens a panel - "Posts it at the bottom" makes a second copy of a live list. - fix:A click on the pill opens Needs you in a side panel, the same component as the side column of MissionChat. In a feature chat, the panel shows the items of that feature. - why:The proposal rejects `/needs` for the same copy; `MissionChat.dc.html:108-122` holds the panel.
- S7 - status:OPEN - action:YES - No scheduled day-close compaction - pi already compacts near the window. `compact()` aborts an active run and fails when the provider is unavailable. The diary comes from engine reads, so no reader needs the summary. - fix:Delete the day-close `compact()` call. Show "Context compacted at <time>" from each `CompactionEntry` that pi writes. When cost needs a smaller context, set `compaction` values in `SettingsManager.inMemory` for the Daily agent. - why:`pi/dist/core/agent-session.d.ts:703-707`, `pi/docs/sessions.md:44`, `pi/docs/settings.md:70-77`, `pi/dist/core/settings-manager.d.ts:213`; screen `DailyDay.dc.html:82`.
- S8 - status:OPEN - action:YES - Context popover shows pi numbers - "3 day summaries · 0 transcripts" names inputs that the pi session does not hold. - fix:Show "Context 38%" from `getContextUsage()` and the time of the last `CompactionEntry`. Add the context usage to `workbench.session.get` with a HANDOFF item under Workbench Service. - why:`pi/dist/core/agent-session.d.ts:874`, `pi/dist/core/extensions/types.d.ts:197-203`; screen `DailyLens.dc.html:26`.
- S9 - status:OPEN - action:YES - Reminders live outside the session - A reminder must survive a fresh context and fire when no session is open. `appendEntry` keeps data inside one session. - fix:Store each reminder in the Workbench Service store with its human, time, text and source chat. A server timer posts it with `pi.sendMessage` and `triggerTurn: false`. A reminder due during a server stop posts at the next start with "late". - why:`pi/docs/extensions.md:229-231`, `engine/src/workbench/service.ts:674` (the agent opens on a message), `pi/dist/core/extensions/types.d.ts:1234-1237`.
- S10 - status:OPEN - action:YES - External text stays out of card content - pi sends `content` to the model as user text. Node names, stop details, quotes and file names are external text. - fix:Put in `content` only KanthorD text, identities, states, counts and times. Put names and quotes in `details`, which the UI renders and the model never reads. The agent reads names through read tools when the human asks. - why:`pi/docs/message-types.md:235`, `docs/brainstorm/architecture.md:204-208`, `docs/brainstorm/HANDOFF.md:166`.
- S11 - status:OPEN - action:YES - Decision reasons need a text read - An act trace holds no reason attribute. The reason is a telemetry text. - fix:`/since` reads `tracking.text.get <trace> <root_span_id>:reason` for each act. Show at most 10 decisions, then "and <n> more in the daily report". - why:`ms.impl.md:1016-1017`, `engine/docs/cli/tracking.md:64`.
- S12 - status:OPEN - action:YES - Exact argument resolution - Project names hold spaces, and node names repeat. - fix:Resolve a `/status` target in this order: project name, feature name, plan file name, node name, node id. Two matches post a choice card, never a guess. `/plan` takes the longest project name that starts the arguments; the rest is the request. - why:`engine/docs/cli/project.md:204` (project name unique), `ms.md:23` (plan file name unique), `mission.md:1306` (no unique node name).
- S13 - status:OPEN - action:YES - `/status` uses the queue - The discovery skips `scheduler.queue.list` and `scheduler.queue.peek`. The queue holds the claimable work of a project. - fix:"Why it waits" states "<n> nodes can be claimed now" from `queue list`. A node card shows "Queue place <k> of <n>". - why:`engine/docs/cli/scheduler.md:183-184`, `:205-251`.
- S14 - status:OPEN - action:YES - Discovery table corrections - The table skips some human operations and holds two errors. - fix:Add `scheduler.queue.list/peek` (Command `/status`), `mission.externalAction.list/get` (Page), `mission.edge.list` (None, `node list` gives `depends_on`), `tracking.facet.get` (Page), `tracking.trace.delete` (Page), `agent.get` (Command `/status`, `cooling`). Set `mission.evidence.delete` to Page. Move `suite_pass.plan.get` out of the secret row. Mark `mission.criterion.list` blocked. Note that `mission.inbox_item.list` gives untrusted bodies to the Daily agent. - why:`engine/docs/cli/scheduler.md:183-184`, `mission.md:230`, `engine/docs/cli/tracking.md:59`, `engine/docs/cli/agent.md:99-101`, `docs/brainstorm/HANDOFF.md:166`.
- S15 - status:OPEN - action:YES - Planned commands stay out of the shipped menu - The menu lists the registered commands. - fix:Register `/plan` and `/remind` only when they work. The preview shows them with "planned". - why:Grow in layers; the menu comes from `getRegisteredCommands()` (B6).
- S16 - status:OPEN - action:YES - A block is a project - Canvas rule 10 makes blocks free groups of chats. A feature chat must name one project (B1). - fix:Change rule 10 to "Blocks: one per project, for example Acme Platform. Search finds chats, nodes and people, so no nesting." - why:B1; `engine/docs/cli/project.md:204`; no reader needs a second grouping.
- S17 - status:OPEN - action:YES - Update and restart is three acts - MissionChat offers "Update and restart the attempt" on an Executing node as one act. Block requires Paused. - fix:Label it "Update, then restart (pause, block, unblock with change)". The receipt shows each step. Pause waits for the checkpoint push. - why:`mission.md:432-434`, `mission.md:464`, `mission.md:470`; screen `MissionChat.dc.html:136`.
- S18 - status:OPEN - action:NO - Keep `/needs` - A command that posts the Needs you list. - fix:None; the pill and the side panel replace it (S6). - why:A posted list is a second, stale copy of a live list.
- S19 - status:OPEN - action:NO - `/compact [focus]` in the menu - A command that calls `AgentSession.compact`. - fix:None. - why:pi auto compaction meets the need (`pi/docs/compaction.md:29-35`), and `compact()` aborts an active run (`pi/dist/core/agent-session.d.ts:703-704`).
- S20 - status:OPEN - action:NO - `/new` in the menu - A command that starts a new session. - fix:None; the popover holds the reset with a confirm (S2). - why:"new" reads as new chat or new feature, and a reset sits one Enter from a typo.
- S21 - status:OPEN - action:NO - `/why`, `/pause` and act commands - Commands for one question or one engine act. - fix:None. - why:`/why` splits one question across two commands. A typed act skips the confirm, the reason and the consequence line (Needs you review S4, S6, S7).

## Final spec

### Rule

A command runs with no model turn. It gives an exact answer from engine reads, or it does one exact Daily act. Plain text keeps each question that needs judgment. A button keeps each engine act.

### Runtime

- Each command is a pi extension command in a KanthorD extension factory of the Daily session (B5).
- The Workbench sends the message with `expandPromptTemplates: true`. An `input` handler answers an unknown command.
- The handler calls human read operations under the identity of the human. It never calls a mutation.
- The handler posts one card with `pi.sendMessage` and `triggerTurn: false`. `content` holds KanthorD text and identities. `details` holds the display data (S10).
- While a run is active, Send shows Stop and the draft stays. A command cannot be sent until the run ends.
- `workbench.session.command.list` feeds the `/` menu. `workbench.session.command.complete` feeds the completion rows (B6).

### Commands

| Command | Arguments | Default | Status | In a feature chat |
|---|---|---|---|---|
| `/status` | `[project \| feature \| node]` | All projects | Built reads; needs B5, B6 | Default target: the feature of the chat |
| `/since` | `[time]` | The last message of the human in this chat | Built reads; needs B5, B6 | Scoped to the feature |
| `/plan` | `<project> <request>` | none | Planned (Advisor, chat record) | Not offered |
| `/remind` | `<when> <text>` | none | Planned (S9) | Offered; fires in Daily with a link back |

Time grammar for `/since` and `/remind`: `14:00`, `mon`, `mon 09:00`, `tomorrow`, `tomorrow 09:00`, `+2h`, `+30m`. Times use the local zone of the human.
- `/since` resolves to the most recent past instant. A day with no clock means 00:00. A future time answers "That time is in the future."
- `/remind` resolves to the next future instant. A day with no clock means 09:00. A past time answers "That time is in the past."

Target resolution for `/status` follows S12. Two matches post a choice card.

### The `/` menu

Opens when `/` is the first character of the composer. Arrow keys move, Tab completes, Enter runs. The shipped menu lists only registered commands (S15).

```
Commands
/status   [project | feature | node]   State now, and why work waits
/since    [time]                       What changed since a time
/plan     <project> <request>          Start a feature chat · planned
/remind   <when> <text>                Remind you here · planned
─────────────────────────────────────────────────────────────
@ sends work to a chat · Needs you is in the header
```

### Completion rows

Each row is `{ value, label, description }`. At most 8 rows. Order: projects, features, nodes. A prefix match comes before a substring match.

After `/status ac`:

```
Acme Platform          project
Acme Mobile            project
Account recovery       feature · Acme Platform
```

After `/status passkey li`:

```
Passkey list on iOS              node · Available · Acme Platform › Passkey sign-in
Passkey list in Settings on web  node · Available · Acme Platform › Passkey sign-in
```

After `/remind mon`:

```
mon 09:00     → Mon 7 Dec 09:00
mon 14:00     → Mon 7 Dec 14:00
```

`/plan` completes only its first argument, from projects. No argument completes people.

### Composer placeholder

Daily: `Message Daily · / for commands · @ to hand off`. Feature chat: `Message Passkey sign-in · / for commands`.

### Header pill

- Daily header: `Needs you · 14`. The count is the same count as the list, with footprint alerts (S4). With no item: `Nothing needs you`, muted.
- Feature chat header: `Needs you · 3 in Passkey sign-in`.
- A click opens the list in a side panel (S6). The panel keeps one live list.

### Context popover

Opens from the header line `Context 38%`.

```
Daily context · 38% of 200k tokens
Compacted 3 times · last at 15:12. Each message stays in this chat.
Daily reads KanthorD state at each command and answer.
[Start a fresh context]
```

- Right after a compaction, the size is unknown: "Size known after the next answer."
- "Start a fresh context" asks: "Daily starts a new session and no longer reads the messages above. They stay here. Reminders and Needs you stay." [Start fresh] [Cancel]
- After it, Daily posts the divider "New context at 14:02. Daily no longer reads the messages above. They stay here."

### Cards

- **All projects status.** One row per project: "<project> · <c> of <n> completed · <r> run · <k> need you". A project with claimable work and nothing running shows its "Why it waits" block.
- **Project or feature status.** State counts, running lines, one cell per node, exceptions only, then "Why it waits". Buttons: Pause project or Resume project; Clear cooldown ▾ when B10 holds; Open node table.
  - Pause confirm: "Acme Mobile starts no new claim. Running nodes keep running."
  - "Why it waits" lists failed checks only: project paused since <time>; every model of <agent> on cooldown until <time> (B10); <n> nodes can be claimed now (S13); <instance> is not connected (B9); <n> nodes paused or blocked, in Needs you.
- **Node status.** Name, state, binding, attempt. Eligibility: "Claimable: yes" or the failed check names. Queue place. Running line or "No execution runs." Dependents from `depends_on`. A Blocked or Paused node shows the acts of its Needs you row.
- **Since.** Node ends, completed, new Needs you items, at most 10 decisions with their reasons (S11), the daily report link.
- **Reminder set (planned).** "Reminder set · <day> <time>" and the text. [Edit] [Cancel].
- **Reminder (planned).** The text, the source chat link. [Done] [Snooze to <time>].
- **Handoff (planned).** Target "<project> › Plan · <name> (new chat)", request, "Daily attached: nothing", Sent, Picked up, lens open.
- **Unknown command.** "No command /foo. Type / to see the commands." Nothing goes to the model.
- **Read failed.** "KanthorD could not read <thing>: <error code>. Try again."

### Apply card (feature chat)

```
Apply draft v7 · Passkey sign-in → Acme Platform
Add 28 nodes · Update 0 · Retire 0
Other nodes of Acme Platform: 34, unchanged
Removed dependencies 0 · Drift 0 · Problems 0
Reason: Apply draft v7 of Passkey sign-in  [edit]
[Apply]  [Edit the draft]
```

- Each create, update and retirement is listed by name under its count.
- A retirement count above 0 lists each node with its state and asks: "Retire these <n> nodes. A retirement is final." [Retire and apply] [Cancel]
- A change outside the feature turns Apply off: "This draft changes nodes of other features: <names>. Edit the draft."
- A problem lists its code in words and its file. Apply stays off.
- A version conflict answers: "Acme Platform changed at <time>. Preview again." [Preview again]
- Receipt: "28 nodes added to Acme Platform · Wed 11:05".

### Approval card (plain text act)

```
Approve this act?
Retire Passkey screen on Android · Acme Platform › Passkey sign-in · Pending, attempt 0
Release 2.4 regression and sign-off loses this dependency. A retirement is final.
Reason: "Hoa agrees that Android leaves 2.4."
[Approve]  [Reject]
```

Receipt: "Retired · 10:22". Reject reaches the agent as a blocked call.

### Worked examples

**1. `/status Acme Mobile`**

> KanthorD · 14:02 · status · Acme Mobile
> 6 of 11 nodes are completed. 1 runs now. 2 are paused, and both are in Needs you.
> [state bar · one cell per node]
> Running now: Crash grouping · box-mac
> Why it waits
> - 2 nodes are paused: 3 of 3 failures. Environment failed on box-mac: "xcodebuild: Xcode 16.2 not found".
> - 1 node can be claimed now. KanthorD cannot tell yet which instance can claim it.
> [Pause project] [Open node table]

**2. `/status Passkey list on iOS`**

> KanthorD · 14:05 · node · Acme Platform › Passkey sign-in
> Passkey list on iOS · Available · ios-app · attempt 0
> Claimable: yes. Queue place 3 of 7. No execution runs.
> KanthorD cannot tell yet which instance can claim it.
> Waits on it: Recovery codes screen on iOS.
> [Open in Passkey sign-in]

**3. `/status KanthorD`**

> KanthorD · 16:05 · status · KanthorD
> 14 of 22 nodes are completed. 0 run now. 1 is blocked, and it is in Needs you.
> Why it waits
> - Every model of coder@1 is on cooldown. The first returns at 16:20.
> - 3 nodes can be claimed now.
> [Pause project] [Clear cooldown ▾] [Open node table]

Clear cooldown ▾ lists "anthropic-main · server · until 16:20". The confirm reads "Clear the cooldown of anthropic-main on server?"

**4. `/since 12:00`**

> KanthorD · 15:30 · since 12:00
> 7 nodes ended and 5 completed. 2 new items need you.
> Decisions
> - 12:40 · Session revoke on passkey removal · Acme Platform › Passkey sign-in · restarted from main · "Restart from main after the conflict"
> - 13:15 · Symbolicate crash reports · Acme Mobile · resumed · "One more run"
> The completed nodes are in the daily report · rebuilt 15:12 [Open page]

**5. Apply in Acme Platform › Plan · Data export (planned Advisor)**

> Apply draft v5 · Data export → Acme Platform
> Add 5 nodes · Update 0 · Retire 0
> Other nodes of Acme Platform: 28, unchanged
> Removed dependencies 0 · Drift 0 · Problems 0
> Reason: Apply draft v5 of Data export [edit]
> [Apply] [Edit the draft]

Receipt: "5 nodes added to Acme Platform · 10:14". The import set holds the 28 Passkey sign-in entries from the export, unchanged.

**6. `/remind mon 09:00 Review the LA7 exit gate result before the Monday sync`** (planned)

> KanthorD · 16:10 · reminder set
> Mon 7 Dec 09:00 · "Review the LA7 exit gate result before the Monday sync"
> [Edit] [Cancel]

On Mon 7 Dec at 09:00, Daily posts the reminder with [Done] and [Snooze to 14:00].

**7. `/plan KanthorD worker pool metrics page for LB5`** (planned)

> Daily · 16:20 · handoff
> To KanthorD › Plan · Worker pool metrics (new chat)
> Request: worker pool metrics page for LB5
> Daily attached: nothing
> Sent · Picked up · lens open

The plan files of the chat take the prefix `worker-pool-metrics--`. A KanthorD feature spans engine and apps, so the plan follows the two-repository rule (`mission.md:353-356`). Its Apply receipt reads "4 nodes added to KanthorD · 16:41".

### Leave out

- `/needs`, `/report`, `/compact`, `/clear`, `/new`, `/why`, act commands, `/find`, `/cost`, `/export`, trace commands.
- pi built-ins. In the SDK path they are no commands, and the `input` handler answers them as unknown (B5).
- The chip row.
- Event reminders such as "remind me when #42 merges", until `/remind` works with times.
- The word "mission" in UI text.

### Pages to update after the ruling

- `docs/brainstorm/HANDOFF.md` › Workbench Service: change the `/` item (S5). Add the dispatch flag and the input handler (B5), the two command operations (B6), the context usage field (S8), the reminder store (S9), and the Daily agent beside `swe@1` and `re@1`.
- `docs/brainstorm/HANDOFF.md` › Footprint Service: the `workbench` kind has no cleanup rule for a growing Daily session (B8).
- `docs/brainstorm/footprint-service.md:121`, `:136`: add the Needs you row as an alert channel (S4).
- Canvas rules 6, 9, 10, 12, 14, 15 and title t2 (B1, S2, S16).
