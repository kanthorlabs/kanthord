# Proposal: the slash commands of Daily

Paths are relative to the repository root unless they name a screen. Screens are under `scratchpad/kd-ui/project/`. "pi docs" means `engine/node_modules/@earendil-works/pi-coding-agent/docs/` (pi-coding-agent 1.1.0, `docs/brainstorm/agent.impl.md:13`).

## Engine facts that the current screens get wrong

- B1 - status:OPEN - action:YES - One mission per project - The screens treat each feature as a mission. Apply "creates the mission", and the report names "mission Account recovery". The engine holds exactly one mission per project, created with the project. A feature such as Passkey sign-in is a set of nodes in the Acme Platform mission. No engine record groups those nodes. - fix:Call the unit "feature" in the UI. Apply reads "28 nodes added to Acme Platform". The feature chat owns its node set, and the node set is a UI record. Add a HANDOFF item under Mission Service for a read that groups nodes, if a reader appears. - why:`docs/brainstorm/architecture.md:40`; `engine/docs/cli/mission.md:219` (`mission get <project-id>`); `engine/docs/cli/mission.md:1304` (Mission holds no state); screens `MissionChat.dc.html:42`, `DailyReport.dc.html:30`, canvas rules 6 and 12.
- B2 - status:OPEN - action:YES - An import covers the whole mission - An import that omits a current node retires it. A feature chat that sends only its own nodes retires every other node of the project. - fix:The planning chat sends the full current node set plus its changes. The Apply card shows the retirement count. Apply with a nonzero count needs a confirm that names each retired node. - why:`engine/docs/cli/mission.md:342`, `engine/docs/cli/mission.md:339`, `engine/docs/cli/mission.md:1139` (`confirmed_retirements`).
- B3 - status:OPEN - action:YES - Plain text acts need an approval - DailyDay shows that Daily discards a node from plain text and posts only a receipt. The chat runtime runs a mutation tool only after the human approves that call. - fix:Show an approval card before the receipt: "Discard Passkey screen on Android? Reason: Hoa agrees that Android leaves 2.4." with Approve and Reject. - why:`docs/brainstorm/workbench-service.md:61`; screen `DailyDay.dc.html:64-67`.
- S1 - status:OPEN - action:YES - Operation names in receipts - Three receipts show an operation name. - fix:Use "28 nodes added · Wed 11:05", "Revision 3 saved · 09:22" and "Discarded · 10:22". - why:Needs you review S2; screens `MissionChat.dc.html:42`, `MissionChat.dc.html:90`, `DailyDay.dc.html:67`.
- S2 - status:OPEN - action:YES - "clear" is no pi mechanism - pi has no clear. Its mechanism is a new session (`/new`). A compaction never deletes a session entry. - fix:Change rule 9 to "KanthorD compacts the agent context by itself. The session file keeps each message." Delete the chips `/compact` and `/clear` and the hint. - why:pi docs `slash-commands.md:23`, `slash-commands.md:30`, `sessions.md:40`; screen `Main.dc.html:165-167`; canvas rule 9.
- S3 - status:OPEN - action:YES - Daily fallback text contradicts Main - DailyLens says that Daily answers from summaries only. Main shows Daily answering a mission status from engine reads. - fix:"Daily answers from KanthorD state and the day summaries. To send work to a chat, start with @." - why:Screen `DailyLens.dc.html:205` against `Main.dc.html:110`.
- S4 - status:OPEN - action:YES - Roles have no engine record - Team shows admin and guest roles with no planned mark. The engine has no membership and no per-project role. - fix:Mark the roles "(planned)", as Invite does. - why:`engine/docs/cli/project.md:211`, `docs/brainstorm/gateway-service.md:82`; screen `Team.dc.html:32`, `Team.dc.html:53-55`.
- S5 - status:OPEN - action:YES - Needs you misses footprint alerts - A firing footprint alert waits for a human acknowledge. Needs you lists node items only. - fix:Add a row "Disk · <kind> over limit" in "Holds nothing" with the button Acknowledge. - why:`engine/docs/cli/footprint.md:50-51`, `engine/docs/cli/footprint.md:161`; canvas rule 14 ("every item that waits for the human").

## Decision

Daily keeps **4 commands**: `/status`, `/since`, `/plan` and `/remind`. Two are built on engine reads of today. Two are planned.

Daily drops `/needs`, `/report`, `/compact` and `/clear`, and drops the chip row.

A command earns its place by one rule. It runs with no model turn, and it gives an exact answer from engine reads or one exact Daily act. That makes it instant and free. It works while a provider is on cooldown. It needs no tool approval, and no external text can steer it. Plain text keeps every question that needs judgment. A button keeps every engine act, because a button carries the confirm and the reason (canvas rule 4).

## How a command runs

- Each command is a pi extension command. Daily registers it with `pi.registerCommand`, with `getArgumentCompletions` for the arguments (pi docs `extensions.md:77`, `dist/core/extensions/types.d.ts:1151`). `prompt()` runs an extension command before any model turn (pi docs `sdk.md:64`). This follows the HANDOFF rule that defines `/` from a pi capability (`docs/brainstorm/HANDOFF.md:170`).
- The handler calls human operations under the identity of the human, as the Workbench tools do (`docs/brainstorm/workbench-service.md:58`). It never calls a mutation.
- The handler posts its card with `pi.sendMessage`. The card enters the session file and the model context (pi docs `extensions.md:230`). So the UI keeps it, and the agent can answer a follow-up such as "why is cell 7 blocked?".
- One run at a time holds for commands too. While a run is active, Send shows Stop, and a command waits (`docs/brainstorm/workbench-service.md:28`, `engine/docs/cli/workbench.md:36`).

## Kept commands

### `/status [project | feature | node]`

- **Does:** shows the state now, and why work waits. With no argument, it covers every project.
- **Posts:** the mission status component (state counts, running nodes, one cell per node, exceptions only), plus a "Why it waits" block. A node target posts a node card.
- **Why it waits** lists only failed checks: project paused, provider on cooldown until a time, worker with no heartbeat since a time, node not claimable with the failed check name.
- **Buttons on the card:** Pause project or Resume project. Clear cooldown when a cooldown holds. A node card in Blocked or Paused shows the same acts as its Needs you row.
- **Engine reads (built):** `project.list`, `project.get` (`paused_at`), `mission.get`, `mission.node.list`, `mission.node.get`, `scheduler.execution.list`, `scheduler.eligibility.get`, `agent.cooldown.list`, `worker.registration.list`, `worker.instance.list`.
- **Engine acts by button (built):** `project.pause`, `project.resume`, `agent.cooldown.clear`.
- **Gaps:** a feature target needs the UI node set of the feature chat (B1). No read joins `Available` work to the live instances that can claim it, so the card says "KanthorD cannot tell which worker can claim it" (`docs/brainstorm/HANDOFF.md:94`). `mission.graph.get` is blocked, so dependents come from `depends_on` of `node list` (`engine/docs/cli/mission.md:220`).
- **Mission chat:** yes. With no argument, the target is the feature of the chat.

### `/since [time]`

- **Does:** tells what changed in a time window. With no argument, the window starts at the last Daily message of the human.
- **Posts:** the summary card: node ends, completed, human decisions with their reasons, new Needs you items, and a link to the daily report page. It is the card that Main posts at 07:00.
- **Engine reads (built):** `tracking.trace.list --project --from` for execution traces and act traces. An act trace names the act, the node and the human reason (`docs/brainstorm/mission-service.impl.md:1008`). `mission.node.list` for the states now. The Needs you reads for new items.
- **Gap:** no project feed of node ends exists. The count joins traces and node states.
- **Mission chat:** yes, scoped to the feature of the chat.

### `/plan <project> <request>` (planned)

- **Does:** starts a planning chat in the block of the project, sends the request as its first message, and opens the chat as a lens.
- **Posts:** the handoff component with "Daily attached: nothing". A planning chat starts with the resources that the request names only (canvas rule 12).
- **Engine reads:** `project.list`, `project.get`, `mission.get`. The planning chat later calls `mission.import.preview` and `mission.import.apply` under B2.
- **Gaps:** the Advisor and the chat record are planned. No engine record holds a chat or a feature.
- **Why a command:** it creates a chat. Plain text "plan X" is ambiguous: a question to Daily, or a new chat.
- **Mission chat:** no. A feature chat plans in place.

### `/remind <when> <text>` (planned)

- **Does:** sets a reminder for the human. At the time, Daily posts the reminder component with Done and Snooze.
- **Posts:** "Reminder set · Mon 7 Dec 09:00", with Edit and Cancel.
- **Engine:** none. The reminder is a Daily record. Store it as a pi custom entry with `pi.appendEntry`, which stays out of the model context (pi docs `extensions.md:229`).
- **Gap:** the engine has no timer for a chat. A Daily timer fires the reminder.
- **Rule:** a reminder on an engine inbox thread uses the Snooze button of its row (`mission.inbox_item.done` with `snoozed_until`, at most 30 days, `engine/docs/cli/mission.md:697-701`). `/remind` is for free text only.
- **Mission chat:** yes. The reminder fires in Daily and links back to the chat.

## compact and clear

**Recommendation: no command for either. KanthorD manages the context by itself.**

- **The UI keeps every message because pi does.** The pi session file stores each entry. A compaction appends a `CompactionEntry` and deletes nothing (pi docs `sessions.md:40`, `compaction.md:45-49`). Daily renders from the session file. KanthorD builds no second message store.
- **Compact maps to pi compaction.** pi compacts by itself when the context passes the window minus `reserveTokens` (16384). It keeps the last `keepRecentTokens` (20000) (pi docs `compaction.md:29-35`, `settings.md:66-73`). KanthorD sets these values through `SettingsManager.inMemory` (`docs/brainstorm/agent.impl.md:364`).
- **Day close.** At day close, KanthorD calls `AgentSession.compact(instructions)` (`dist/core/agent-session.d.ts:707`). The instructions keep open Needs you items, open decisions and reminders. The DailyDay line "Context compacted at 22:00" shows that entry.
- **The diary entry is not the compaction summary.** The pi summary is cumulative and has a model format: Goal, Progress, Critical Context, file lists (pi docs `compaction.md:236-270`). The diary entry comes from engine reads of the day: node ends, human acts with their reasons, and carried items.
- **Clear maps to a new pi session.** pi has no clear. `/new` starts a new session, and `newSession({ parentSession })` links the old file (pi docs `slash-commands.md:23`, `session-format.md:72-75`). The human needs it rarely: when injected external text or a wrong fact stays in the context. Daily reads engine state at each command and answer, so stale context costs little.
- **Where the rare reset lives.** The header line "Daily context: 3 day summaries · 0 transcripts" (`DailyLens.dc.html:26`) opens a popover. It states what Daily reads now and offers "Start a fresh context" with a confirm. After it, Daily posts the divider "New context at 14:02. Daily no longer reads the messages above. They stay here."
- **Gap:** one Daily session file grows for months. Footprint covers instance sessions only. Add a HANDOFF item under Workbench Service.

Alternatives:
- Keep `/compact [focus]` in the `/` menu, not as a chip. It maps 1:1 to `AgentSession.compact`. Trade-off: one more command for a need that auto compaction and day close already meet.
- Keep `/new` in the `/` menu. Trade-off: "new" reads as "new chat" or "new feature" in Daily, and a destructive reset sits one Enter from a typo.

## Discovery and input

- **The `/` menu** opens when `/` is the first character of the composer. It shows the 4 commands, their argument hint and one line each. Arrow keys move, Tab completes, Enter runs.
- **No chip row.** Four commands fit the menu. The chips taught two commands that the human does not need. The placeholder teaches both keys: "Message Daily · / for commands · @ to hand off".
- **Needs you replaces `/needs`.** The Daily header shows a sticky pill "Needs you · 9". A click scrolls to the live list, or posts it at the bottom when it is out of view. In a feature chat, the pill counts the items of the feature.
- **Argument completion.** The engine supplies projects (`project.list`) and nodes (`mission.node.list` of each project, matched by name on the client). The UI supplies features and chats. Each row shows its type and its project: "Backfill credential ids · node · Acme Platform".
- **Dates.** `/since` and `/remind` accept `14:00`, `mon`, `mon 09:00`, `tomorrow`, `+2h`. The completion row shows the resolved time: "mon 09:00 → Mon 7 Dec 09:00". Times use the local zone of the human.
- **People.** No argument completes people. The engine has no membership (S4). Mentions stay in the planned Team design.
- **Unknown command.** "No command /foo. Type / to see the commands." Nothing goes to the model.
- **Command against `@chat`.** A command runs in Daily, with no model, and posts its card in Daily. `@chat` sends a request to another chat; that chat works with its own model and context, and Daily keeps only the summary. `/plan` is the one bridge: it creates the chat and then hands off.

## What to leave out

- **`/needs`.** The header pill reaches the live list in one click at any hour. A command posts a second copy of a live list.
- **`/report`.** The `/since` card and the 07:00 card link the daily report. Each diary day links its report.
- **`/compact`, `/clear`.** See above.
- **Act commands** such as `/unblock`, `/discard`, `/resume`, `/pause`. A button carries the confirm, the reason and the consequence line (Needs you review S4, S6, S7). A typed act skips them.
- **`/find`.** The rail search finds chats, nodes and people (canvas rule 10).
- **`/cost`, `/export`, trace commands.** These are page content.
- **pi built-ins** such as `/model`, `/tree`, `/fork`, `/share`, `/export`, `/login`. Daily is one line per human. `/share` and `/export` can carry credentials (pi docs `slash-commands.md:42`).
- **Event reminders** such as "remind me when #42 merges". Add them after `/remind` works with times (grow in layers).

## Engine discovery

Reach values: **Command**, **Button**, **Text** (plain chat text, with a tool approval for a mutation), **Page**, **None**. A Workbench session holds no tool of an operation that carries secret material (`docs/brainstorm/workbench-service.md:60`). So every credential write stays on a page.

| Capability (operations) | What it does | Status | Daily reach | Reason |
|---|---|---|---|---|
| `mission.get`, `mission.node.list`, `mission.node.get` | Mission and node state, `depends_on`, blocked or paused context | Built | Command `/status` | Exact snapshot with no model turn. |
| `mission.graph.get` | Whole graph with closures | Blocked (`mission.md:220`) | None | `node list` gives `depends_on`. |
| `mission.node.create`, `node.update`, `criterion.set`, `dependency.add/remove`, `node.retire`, `node.rebind` | Plan edits | Built | Text in the feature chat, then a diff card with Save | Needs judgment and a diff to check. Not in Daily. |
| `mission.import.preview`, `mission.import.apply` | Whole-mission plan import | Built | Button Apply in the planning chat | One act after a preview. B2 applies. |
| `mission.export` | Markdown or JSON of the mission | Built | Page | A file, not a chat answer. |
| `mission.node.priority.set` | Claim order | Built | Text in the feature chat | Rare. Needs a target and a reason. |
| `mission.node.pause/resume/block/unblock/ready/override/discard` | Human control acts | Built | Button | Confirm and reason (canvas rule 4). |
| `mission.proposal.list/decide` | Fix-node proposals | Built | Button (Needs you D) | Per-proposal decision. |
| `mission.followup.list/decide` | Follow-ups on ended nodes | Built | Button (Needs you M) | Per-proposal decision. |
| `mission.inbox_item.list/done` | Mentions, snooze | Built | Button (Needs you O) | One click with a fixed snooze. |
| `mission.inbox_item.reply` | Reply on the thread | Planned, I2 (`mission-service.impl.md:534`) | Button Reply with a text field | The reply text is the input. |
| `mission.finding.*` | Findings: list, decide, create, update | Built | Button (Needs you N); create by text in the feature chat | Decision per finding. |
| `mission.attempt/evidence/assessment/outcome` reads | Attempt history and proof | Built | Page (node page); text in the feature chat | Detail, not Daily triage. |
| `mission.evidence.delete`, `evidence.asset.delete` | Retention deletes | Built | None | Rare and destructive. Page only. |
| `mission.node.check` | Check an external request now | Built | Button Check now (merge row) | Exists on the row. |
| `mission.link_update.list` | Thread updates of a node | Built | Page | Detail of one node. |
| `project.list`, `project.get` | Projects and pause state | Built | Command `/status`; completion source | Argument completion and the pause line. |
| `project.pause`, `project.resume` | Stop or restart claims of a project | Built | Button on the `/status` project card | Mutation with a confirm. The card shows the state first. |
| `project.create`, `project.rename` | Project lifecycle | Built | Page | Admin setting. |
| `project.bindingSet.get/write`, `binding.check/verify`, `bindingRevision.list`, `agentConfiguration.list/get` | Bindings and worker entries | Built (`binding.list/get` blocked) | Page; planning chat Add resource | Admin setting. Rule 12 adds resources in the planning chat. |
| `project.binding.environment.*`, `environment.list`, `suite_pass.plan.get`, `credential` writes | Environments and secrets | Built | Page | Secret material. |
| `scheduler.eligibility.get` | Admission checks of one node | Built | Command `/status <node>` | Answers "why does it not run" with no model. |
| `scheduler.execution.list/get` | Executions and claims | Built | Command `/status`, `/since` | Running lines and counts. |
| `tracking.trace.list`, `timeline.list` | Execution and act traces in a window | Built | Command `/since` | Window counts and decision reasons. |
| `tracking.trace.get`, `span.list`, `session.entry.*`, `text.get` | Trace detail | Built | Page (trace pages) | Detail. |
| `tracking.analytics.cost/duration/flow` | Cost, time and flow | Built | Page (daily report); text | Charts belong on a page. |
| `tracking.cause.label` | Label the cause of a trace | Built | Page (trace page) | Needs the trace in view. |
| `worker.catalog.*`, `worker.placement.list` | Worker catalog | Built | Page | Reference data. |
| `worker.registration.list/get` | Live registrations, heartbeat | Built | Command `/status` | Capacity line. |
| `worker.registration.resume` | Reopen a registration that holds a live execution | Built | Page (Team) | Rare rescue act. |
| `worker.instance.*`, `worker.machine.*` | Capacity records, keys | Built | Page (Team); list feeds `/status` | Create and rotate show secret configuration once. |
| `agent.list`, `agent.enablement.*`, `agent.model.list`, `provider.model.list` | Agents and providers | Built | Page (Agents) | Admin setting. |
| `agent.cooldown.list` | Provider cooldowns | Built | Command `/status` | Explains a stall when nothing runs. |
| `agent.cooldown.clear` | End a cooldown | Built | Button on the cooldown line | Mutation with a confirm. |
| `agent.prompt.resolve` | Prompt of an execution | Built | Page (trace prompt block) | Detail. |
| `llm.credential.*`, `llm.provider.check`, `llm.model.check` | LLM credentials and OAuth login | Built | Page | Secret material. A login code never goes through chat. |
| `repository.credential.*`, SSH keys, host keys | Repository credentials | Built | Page | Secret material. |
| `storage.credential.*` | Storage credentials | Built | Page | Secret material. |
| `intake.inbound.*`, `inbound.event.*`, `outbound.request.*`, `intake.credential.*` | Webhooks, polls, events, outbound requests | Built | Page | Operator data. |
| `footprint.summary/kind/candidate/item/cleanup.*`, `measure.run` | Disk use and cleanups | Built | Page | Admin. A cleanup deletes data. |
| `footprint.alert.list/acknowledge` | Disk alerts | Built | Button (new Needs you row, S5) | An item that waits for the human. |
| `gateway.verify`, `gateway.liveness` | Identity and liveness | Built | None | The UI calls them silently. |
| `workbench.session.*` | Human-driven pi session | Built (`swe@1`, `re@1` only, `workbench.md:9`) | Runtime of Daily | Daily needs its own agent and role (planned). |
| `kanthord run agent`, `config`, `serve`, `auth`, `upgrade` | Local and operator commands | Built | None | No route. Operator only. |

### New commands that the discovery earns

**None.** Each human capability is one of four kinds:
- a mutation, which needs the confirm and the reason of a button;
- secret material, which stays on a page;
- an admin setting, which belongs on a page;
- a read.

The reads that beat plain text already belong to `/status` and `/since`. The discovery adds to them:

- `/status` gains the "Why it waits" block: `scheduler.eligibility.get`, `project.get` pause, `agent.cooldown.list`, `worker.registration.list` heartbeat.
- `/status` cards gain 3 buttons: Pause project, Resume project, Clear cooldown.
- `/since` gains the decision reasons from act traces.
- Needs you gains the footprint alert row (S5). This change is outside the command set.

Alternatives:
- `/why <node>` as its own command. It reads `scheduler.eligibility.get` and the node context. Trade-off: it splits one question ("where is it, and why") into two commands.
- `/pause <project>` as a command. Trade-off: the same 2 steps as `/status` plus a click, and no state view before a stop.

## Sample

### The `/` menu

```
Commands
/status   [project | feature | node]   State now, and why work waits
/since    [time]                       What changed since a time
/plan     <project> <request>          Start a planning chat · planned
/remind   <when> <text>                Remind you here · planned
─────────────────────────────────────────────────────────────
@ sends work to a chat · Needs you is in the header
```

After `/status ac`:

```
Acme Platform        project
Acme Mobile          project
Passkey sign-in      feature · Acme Platform
Account recovery     feature · Acme Platform
```

### Worked examples

**1. `/status Acme Mobile`**

> KanthorD · 14:02 · status · Acme Mobile
> 6 of 11 nodes are completed. 1 runs now. 2 are paused.
> [state bar · cells]
> Running now: Crash grouping · box-mac · machine of Minh · verify
> Why it waits
> - 2 nodes are paused: environment failed on box-mac, "xcodebuild: Xcode 16.2 not found". Both are in Needs you.
> - The LLM credential anthropic-main is on cooldown until 14:20.
> [Pause project] [Clear cooldown] [Open mission page]

**2. `/status Passkey list on iOS`**

> KanthorD · 14:05 · node · Acme Platform › Passkey sign-in
> Passkey list on iOS · Available · ios-app · attempt 0
> Claimable: yes. No execution runs.
> KanthorD cannot tell which worker can claim it (planned).
> Waits on it: Recovery codes screen on iOS.
> [Open in feature chat]

**3. `/since 12:00`**

> KanthorD · 15:30 · since 12:00
> 7 nodes ended and 5 completed. 2 new items need you.
> Decisions
> - 12:40 · Session revoke on passkey removal · restarted from main · "Restart from main after the conflict"
> - 13:15 · Symbolicate crash reports · resumed for one more run · "One more run"
> The completed nodes are in the daily report · rebuilt 15:12 [Open page]

**4. `/remind mon 09:00 Review the LA7 exit gate result before the Monday sync`** (planned)

> KanthorD · 16:10 · reminder set
> Mon 7 Dec 09:00 · "Review the LA7 exit gate result before the Monday sync"
> [Edit] [Cancel]

On Mon 7 Dec at 09:00, Daily posts the reminder component with Done and "Snooze to 14:00".

**5. `/plan KanthorD worker pool metrics page for LB5`** (planned)

> Daily · 16:20 · handoff
> To KanthorD › Plan · Worker pool metrics (new chat)
> Request: worker pool metrics page for LB5
> Daily attached: nothing
> Sent · Picked up · lens open

The lens opens beside Daily. The Advisor asks for each resource.
