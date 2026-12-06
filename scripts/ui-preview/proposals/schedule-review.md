# Review: `/schedule` proposal (replaces `/remind`)

Paths are relative to the repository root unless they name a screen or a review.
Short names: `mission.md` = `engine/docs/cli/mission.md`. `project.md` = `engine/docs/cli/project.md`. `wb.md` = `docs/brainstorm/workbench-service.md`. `wb.impl.md` = `docs/brainstorm/workbench-service.impl.md`. `pi/` = `engine/node_modules/@earendil-works/pi-coding-agent/` (1.1.0). Screens are under `scratchpad/kd-ui/project/`. Reviews are under `scratchpad/review/`. "Proposal" is `review/schedule-proposal.md`. "Spec" is the Final spec of `review/slash-review.md`.

Checks run: each file:line of proposal section 0, sections 2 and 3, and section 9 was opened. Gateway token code, Workbench tool code, pi session persistence and pi `sendMessage` were read. `typeof Temporal` is `undefined` on Node v24.15.0. The weekdays of 4, 5, 6, 7 and 14 Dec 2026 were checked with `date`.

## Section A: Findings

### Engine and pi claims

- B1 - status:OPEN - action:YES - Three JWT kinds, not two - Section 0 says that the Gateway holds two JWT kinds. It verifies three: `human`, `client` and `worker`. The `client` kind also carries the slot token and the instance token. - fix:Write "The Gateway verifies three kinds: `human` (`sub`, `name`), `client` (one project and one worker binding) and `worker` (one instance, one hour)." - why:`engine/src/gateway/auth/jwt.ts:142-154`, `:156-173`, `:198-208`; `engine/src/gateway/auth/authentication.ts:427-430`.
- B2 - status:OPEN - action:YES - `auth_version` is no token claim - The proposal stores `auth_version` and `exp` of the approving token. No token holds `auth_version`. The signing key derives from `master_key` and `gateway.auth.version`. A `master_key` change with the same version leaves the stored value valid, so a scheduled act runs after a revocation. `HumanIdentity` also drops `exp`. - fix:Store `approval: { sub, jti, exp, key_id, at }`. `key_id` is a non-secret digest that the Gateway derives from the current signing key. At the due time the Gateway compares `key_id` and checks `exp`. The Gateway adds `exp` to the human identity that it forwards. - why:`engine/src/gateway/auth/jwt.ts:90-106`, `:108-140`; `engine/src/gateway/auth/authentication.ts:185-190`; `engine/src/kernel/caller.ts:13-18`; `docs/brainstorm/gateway-service.md:47` (a configuration change revokes every credential); `docs/brainstorm/gateway-service.impl.md:41`.
- B3 - status:OPEN - action:YES - Agent approval records the sender, not the approver - The proposal says that an approved agent call stores the identity of the approver. `workbench.session.approve` takes no caller. The approved tool runs under `session.requester`, the human who sent the message. - fix:`workbench.session.approve` passes the caller identity to the decided call. `workbench.schedule_item.create` records that identity as `approval`. - why:`engine/src/workbench/service.ts:490-505`, `:811-814`, `:670`; `engine/src/workbench/tools.ts:88-100`.
- B4 - status:OPEN - action:YES - A second MCP server breaks a page rule - The proposal mounts `/api/workbench/mcp`. The Worker page says that its MCP server is "the one MCP server of the server". No engine source implements an MCP server, and no MCP package is a dependency. The Gateway carries a `stream` route in one test only. - fix:L5 waits for the Worker MCP server. The schedule tools reuse its transport and session module at their own path. Ulrich rules the page change (Decision 4). - why:`docs/brainstorm/worker-service.impl.md:2393`; `engine/docs/cli/worker.md:1028-1030`, `:1069-1074`; `engine/src/gateway/service.test.ts:509`; `docs/brainstorm/HANDOFF.md:185`; `grep -rn "modelcontextprotocol\|McpServer" engine/src engine/package.json` finds nothing.
- B5 - status:OPEN - action:YES - pi writes no custom entry before a conversation - The timer posts into a Daily session with `appendMessage`. pi writes the session file only after the first user or assistant message. A post into a fresh Daily session stays in memory, and a restart loses it. - fix:The store is the single source of truth. The Today card and the list read the store. A session entry is a display copy, so a lost copy loses no item. Acceptance checks assert the store and the entry. - why:`pi/dist/core/session-manager.js:791-799`; `wb.impl.md:76`.
- B6 - status:OPEN - action:YES - `zone` as a generated tool parameter - The tool parameters are the input schema of the operation. A `zone` field in that input comes from the model, not from the human. The message body holds `text` only. - fix:No operation input holds `zone`. The dashboard sends the IANA zone with `workbench.daily.open` and with each message. The Workbench keeps the latest zone of each human. `create` copies it into the item. - why:`wb.impl.md:37`; `engine/src/workbench/tools.ts:63-70`; `engine/src/workbench/contract.ts:191-193`.
- S1 - status:OPEN - action:YES - Reply is planned, not absent - The proposal rejects "Reply in a thread at a time" because no reply operation exists. `mission.inbox_item.reply` is declared at layer I2. - fix:Write "Reply in a thread at a time: left out. The reply is layer I2, and a timed post to a platform cannot be undone." - why:`docs/brainstorm/mission-service.impl.md:534`.
- S2 - status:OPEN - action:YES - Resume needs `target` and has two more outcomes - The `Resume` body requires `target`. External action records take precedence over it. A kept claim with a stop order answers `mission.node.claim_live`. - fix:The approval holds `target: "Available"`. The consequence line reads "At that time the node goes to Available if it is still Paused at attempt 1. Else KanthorD runs nothing." Map `mission.node.claim_live` to "Not run · <time>" with "Crash list screen still holds its claim." - why:`mission.md:1155`, `:435-441`.
- S3 - status:OPEN - action:YES - Name the pi call that pi uses - With no open agent, the proposal calls `SessionManager.appendMessage`. pi writes a custom message through `appendCustomMessageEntry`. - fix:Call `SessionManager.appendCustomMessageEntry("kanthord.schedule", content, true, details)` when no agent is open. - why:`pi/dist/core/agent-session.js:1821-1822`; `pi/dist/core/session-manager.d.ts:286`.
- S4 - status:OPEN - action:NO - Claims that hold - The engine loops, the inbox snooze, the Scheduler scope, the tool filter, the empty Workbench migration list, `content` versus `details`, `triggerTurn: false` during a run, `registerMcpServer`, the no-delete rule and `Temporal` hold. Section 2 act rows and section 8 rows hold. - fix:None. - why:`engine/src/footprint/service.ts:1469`; `engine/src/intake/poll.ts:686`; `engine/src/mission/deferred-rounds.ts:46`; `engine/src/scheduler/wakeup.ts:49`; `mission.md:680-683`, `:697-701`; `engine/src/workbench/tools.ts:53-61`; `engine/src/workbench/migrations.ts:3`; `pi/docs/message-types.md:235`; `pi/dist/core/agent-session.js:1810-1816`; `pi/docs/extensions.md:192-204`, `:229-231`; `docs/brainstorm/footprint-service.md:14-19`; `project.md:195`, `:206-209`.

### Design

- B7 - status:OPEN - action:YES - Status needs no deferred identity - L2 waits for the Gateway change only for a read at the due time. A read is safe under a live request. `workbench.daily.open` is a live human request, and a button press is one too. - fix:A held Status reads its target inside `workbench.daily.open` under the caller identity: "read 10:12". After the first open, a fired Status posts "Status · <target> · due <time>" with [Show status]. That button sends `/status <target>`. L2 then needs no Gateway change. - why:`docs/brainstorm/gateway-service.md:53-58` (the forwarding contract); `engine/src/workbench/service.ts:670` (identity from the request).
- B8 - status:OPEN - action:YES - The state set misses outcomes and repeats - Receipts read "Rejected", "Replaced" and a late act with no decision, but no state holds them. One `state` cannot hold "posted, not done" and "next occurrence scheduled" for a repeating item. - fix:Use `state` for the lifecycle: `scheduled`, `open`, `ended` (L1), `off` (L2), `proposed` (L5). Use `result: { code, at }` for the receipt. A repeating item keeps `last: { due_at, code, open }`. Section C lists the codes per layer. - why:Proposal lines 80-82, 136, 174, 181; ruling "<Result> · <time>".
- B9 - status:OPEN - action:YES - Schedule requests belong in Needs you - The Today card adds "Waiting for your approval" with its own buttons. An outside request waits for a human decision, so Needs you lists it. A posted list is a stale second copy. - fix:Needs you shows the request row in "Holds nothing", and the pill counts it. Daily posts the same card on arrival, as for each new item. A decision in one place closes both. The Today card and the list show "1 schedule request waits in Needs you." only. - why:`canvas.json` rules 14 and 15; `Main.dc.html:95` ("KanthorD posts here when a new item arrives"); Spec S6 and S18 (`review/slash-review.md:135`, `:147`).
- B10 - status:OPEN - action:YES - Two windows for the summary card - Section 4 says "since the previous day open". Scenario 4 shows "since Sat 5 Dec 16:12", the last message. No record holds a previous open time except the new Today record. - fix:The summary card uses the `/status` default window, `from=last`: "<time> · summary since your last message · <day> <time>". - why:Proposal lines 167, 205; Spec Commands default (`review/slash-review.md:172`); `review/slash-status-merged-review.md` S3.
- B11 - status:OPEN - action:YES - The Workbench boundary forbids a timed act - `wb.md` says that every action of the Workbench Service comes from a human. A timer that posts or acts contradicts the line as written. The upper page changes first. - fix:Change `wb.md:15` and `:29` to "Every action of the Workbench Service comes from a human, at the request or at a time that the human approved." - why:`wb.md:15`, `:29`; CLAUDE.local.md "Design order" (change the upper layer first).
- B12 - status:OPEN - action:YES - Edit creates an item, but `update` exists - The proposal lists `workbench.schedule_item.update`, yet Edit sends a new command and marks the old card "Replaced". No caller reads `update`, and no state holds "Replaced". A command handler gets one `args` string, so it cannot name the old item. - fix:Edit fills the composer and shows the chip "Editing the reminder for Mon 7 Dec 09:00". Send calls `update` with the text after `/schedule`, not a session message. The card changes in place: "Changed · <time>". An act item has no Edit. - why:Proposal lines 174, 243; `pi/dist/core/extensions/types.d.ts:1152`; `review/slash-remind-review.md` B5.
- S5 - status:OPEN - action:YES - Cut Check node - A timed node check has no clear human need. KanthorD checks a pending pull request every 60 s, and Needs you holds the check button. - fix:Move Check node to "Left out". L4 holds pause and resume of a project and of a node. - why:`mission.md:905-915`; grow in layers.
- S6 - status:OPEN - action:YES - Other humans cannot see a scheduled act - Every human holds the same authority. A pause at 19:00 that only Minh sees surprises Hoa. - fix:The `/status` card of a project adds the line "Scheduled: Pause Acme Mobile · every weekday 19:00 · Minh" (L4). - why:`docs/brainstorm/gateway-service.md:80-82`; `docs/brainstorm/project-service.md:173-176`.
- S7 - status:OPEN - action:YES - A repeating act has no visible end - A repeating project act runs while the approving token is valid, by default up to one year. - fix:The confirm card and the item card show "Runs until your token expires on <date>." Turn on asks for a fresh confirm and records the new approval. - why:`docs/brainstorm/gateway-service.impl.md:40`.
- S8 - status:OPEN - action:YES - `source` has no reader - The list reads `source_chat`, and the request card reads the client name. No rule reads `source` after the item exists. - fix:Delete `source`. Keep `source_chat` (null for an outside client) and `client_id`, `client_name` (L5). - why:Proposal line 79; CLAUDE.local.md "No reader, no record".
- S9 - status:OPEN - action:YES - The client token names no client - `schedule_client` with `sub` = the human gives two clients of one human one identity. `schedule_get` cannot scope to "this client". - fix:Claims `kind: "schedule_client"`, `sub: "schedule_client_<ulid>"`, `human: <username>`, `name: <display>`. The item stores `client_id` = `sub`. - why:Proposal lines 130, 133; the machine token pattern `engine/src/gateway/auth/jwt.ts:156-173`.
- S10 - status:OPEN - action:YES - Today card order and length - "Still open from earlier days" comes before today. The card has no row limit. - fix:Order: "Fired before you opened Daily", "Later today", "Still open from earlier days", then the Needs you line. At most 5 rows per section, then "and <n> more · /schedule". - why:Owner request 2026-12-05 (the day first); `canvas.json` rule 14 (carried items marked by source day).
- S11 - status:OPEN - action:YES - Names and world values - The proposal writes "Crash list screen · Acme Mobile" and "6 of 11 completed · 1 runs". The board world holds the feature Crash triage and the merged `/status` values. - fix:Write "Crash list screen · Acme Mobile › Crash triage". Use "7 of 13 completed · 0 run · 2 paused · 1 blocked" at 16:10. After the 09:00 resume, use "1 run · 1 paused" and pill "Needs you · 12". - why:`SlashStatusMerged.dc.html:333`; `review/cross-screen-todo.md:64`; Spec B1 names.
- S12 - status:OPEN - action:NO - Repeating Status with a "since" block - A repeating Status could show what changed since its last occurrence. - fix:None. - why:The summary card already shows the window since the last message (B10).
- S13 - status:OPEN - action:NO - Quiet day posts every day - A one-line card posts also with no item. - fix:None. - why:Owner request 2026-12-05: the routine shows the schedule every day.
- S14 - status:OPEN - action:NO - Further kinds from the engine - A scan of every `human` mutation of `engine/docs/cli/*.md` finds no further safe timed act. Section 8 holds. Inbox Snooze already times a thread. - fix:None. - why:`mission.md:697-701`; proposal section 8 rows checked.
- S15 - status:OPEN - action:YES - Receipt format - "Not run at 09:00 · KanthorD was stopped", "Expired · not approved before …" and "Turned on · next … · 16:12" break "<Result> · <time>". "Resumed · Available · 09:41" adds a state. - fix:Receipts are "Not run · 09:00", "Expired · 20:00", "Turned on · 16:12", "Resumed · 09:41". The cause or the next time goes on its own line. - why:Ruling "<Result> · <time>"; proposal lines 137, 176, 181, 226.

### Proposal section 9 (current boards and spec)

- B13 - status:OPEN - action:YES - Proposal B1, command rule - Valid. Spec Runtime line 162 forbids the Daily act that rule line 156 allows. - fix:As proposed. - why:`review/slash-review.md:156`, `:162`.
- B14 - status:OPEN - action:YES - Proposal B2, item text in `content` - Valid. - fix:As proposed. - why:`pi/docs/message-types.md:235`; `review/slash-review.md:139`.
- B15 - status:OPEN - action:YES - Proposal B3, agent promise with no tool - Valid. The Daily agent is planned, so the board shows the approval card with the planned badge. - fix:Replace the reply at `DailyContext.dc.html:171` with the approval card of scenario 9, marked planned. - why:`DailyContext.dc.html:171`; `wb.md:61`.
- B16 - status:OPEN - action:YES - Proposal B4, fixed 07:00 summary - Valid, with the window of B10. - fix:Sender "<open time> · summary since your last message · <day> <time>", after the Today card. - why:`Main.dc.html:35`; `DailyDay.dc.html:43`; B10.
- B17 - status:OPEN - action:YES - Proposal B5, `/remind` in menus and chips - Valid. The chip row deletion is Spec S2, not line 174. - fix:As proposed. Cite `review/slash-review.md:131`. - why:`Main.dc.html:163`; `SlashPlan.dc.html:245`; `review/slash-review.md:131`, `:191`.
- B18 - status:OPEN - action:YES - Proposal B6, canvas entry - Valid. - fix:As proposed. - why:`canvas.json:166-170`, `:261`.
- B19 - status:OPEN - action:YES - Proposal B7, Main 09:00 reminder - The fix misreads the hold rule. The hold applies only before the first open. Main can show an open before 09:00. - fix:Add a Today card at 08:05 before the summary, with "Later today · 09:00 · Reminder". Keep the 09:00 post with the `/remind` cross-screen fixes. - why:Proposal lines 145-146; `Main.dc.html:35`, `:101-105`; `review/cross-screen-todo.md` (`/remind` items).
- S16 - status:OPEN - action:YES - Proposal S1, fresh context text - Valid. - fix:As proposed. - why:`DailyContext.dc.html:46`.
- S17 - status:OPEN - action:YES - Proposal S2, spec time grammar - Valid. - fix:As proposed, with `<mon>` defined. - why:`review/slash-review.md:176-178`.
- S18 - status:OPEN - action:YES - Proposal S3, event items in "Leave out" - Valid. - fix:As proposed. - why:`review/slash-review.md:369`; `docs/brainstorm/architecture.md:220`.
- S19 - status:OPEN - action:YES - Proposal S4, carry the `/remind` board fixes - Valid. S6 now uses the merged `/status` row. - fix:Carry `/remind` review B1, B2, S4, S5, S6, S7, S8 and S10. Menu `/status` row: "[target] [from=<when>] State now, or what changed since a time". - why:`review/slash-remind-review.md`; `review/slash-status-merged-review.md` S1.
- S20 - status:OPEN - action:YES - Proposal S5, pages-to-update names - Valid. - fix:As proposed, with the Section D items. - why:`review/slash-review.md:374`.
- S21 - status:OPEN - action:NO - Proposal S6, `/remind` alias - Valid rejection. - fix:None. - why:One word per meaning; `/remind` never shipped.

### Proposal section 7 (HANDOFF gaps)

- S22 - status:OPEN - action:YES - Gap W1, schedule item store - Keep, with the fields of Section C. - fix:Fields grow per layer; no `source`; `approval` per B2. - why:`engine/src/workbench/migrations.ts:3`.
- S23 - status:OPEN - action:YES - Gap W2, schedule timer - Keep. - fix:As proposed. - why:`setTimeout` holds at most 2^31−1 ms; no engine loop serves a human.
- S24 - status:OPEN - action:YES - Gap W3, operations - Keep, split per layer. Edit uses `update` (B12). Approve and reject serve L5 only. - fix:L1 `list`, `create`, `update`, `cancel`, `done`, `snooze`. L2 `turn_off`, `turn_on`. L5 `approve`, `reject`. - why:Each button needs one operation; grow in layers.
- S25 - status:OPEN - action:YES - Gap W4, tool filter - Keep. - fix:As proposed (L3). - why:`engine/src/workbench/tools.ts:53-61`.
- S26 - status:OPEN - action:YES - Gap W5, post with no open agent - Keep, with B5 and S3. - fix:Name `appendCustomMessageEntry`; the store stays the truth. - why:`engine/src/workbench/service.ts:674-675`; `pi/dist/core/session-manager.js:791-799`.
- S27 - status:OPEN - action:YES - Gap W6, `workbench.daily.open` - Keep, with the zone of B6 and the Status reads of B7. - fix:It takes `{ zone }`, posts once per local date and reads held Status targets. - why:No operation knows the first open of a day.
- S28 - status:OPEN - action:YES - Gap W7, Daily session records its human - Keep. - fix:As proposed, joined with S23 of `review/daily-context-review.md`. - why:`engine/src/workbench/service.ts:670`.
- S29 - status:OPEN - action:YES - Gap W8, MCP endpoint - Change per B4. - fix:"Schedule MCP tools on the shared MCP server module, after the Worker MCP server." - why:`docs/brainstorm/worker-service.impl.md:2393`.
- S30 - status:OPEN - action:YES - Gap G1, deferred human identity - Change per B2 and B7: acts only (L4), `key_id` not `auth_version`. - fix:As in Section D. - why:`engine/src/gateway/auth/jwt.ts:90-106`.
- S31 - status:OPEN - action:YES - Gap G2, `schedule_client` kind - Keep, with the claims of S9. - fix:As in Section D. - why:`docs/brainstorm/gateway-service.md:80-82`.
- S32 - status:OPEN - action:YES - Gap M1, change notice - Keep for "Later". - fix:As proposed. - why:`docs/brainstorm/architecture.md:220`.

### Proposal section 6 (board scenarios)

- S33 - status:OPEN - action:YES - Scenario 1 shows no input error - The keyword refusal is the main new rule of the grammar. A separate scenario costs a slot. - fix:Scenario 1 adds a second input `/schedule 18:00 status call with Hoa` and its refusal. - why:Proposal line 107.
- S34 - status:OPEN - action:YES - Scenario 3 act card - The item card offers Edit, and the consequence line has no "else". - fix:Item card [Cancel] only. Consequence line per S2. Names per S11. - why:B12; `mission.md:1155`.
- S35 - status:OPEN - action:YES - Scenario 4 Today card - Order, Status values and the summary window change. - fix:Apply S10, B7, S11 and B10. Pill "Needs you · 12". - why:As cited in S10, B7, S11, B10.
- S36 - status:OPEN - action:YES - Scenario 6 list - The act row offers Edit. Proposals are in the list. - fix:Act row [Cancel] only. Proposals show as the Needs you line. - why:B9; B12.
- S37 - status:OPEN - action:YES - Scenario 10 outside request - The request shows in Daily only, and the pill stays 13. - fix:Needs you row plus the Daily card. Pill 14 until a decision. Receipts per S15. - why:B9; `canvas.json` rule 15.
- S38 - status:OPEN - action:NO - Scenarios 2, 5, 7, 8 and 9 - Each shows one distinct case. - fix:None, except the texts of S11 and S15. - why:Ten scenarios cover each layer once and each failure path once.

## Section B: Decisions for Ulrich

Each decision changes more than one component (Workbench, Gateway, Worker), so each needs Ulrich.

1. Token for the outside client (L5).
   - I want to add the JWT kind `schedule_client`, with `sub: schedule_client_<ulid>`, `human`, `name`. It reaches only the schedule MCP tools. Reason: a new kind fails closed on every human route, and the defense holds when the client follows injected text.
   - Alternative: the client uses a human token. Trade-off: no new kind, but the client can call every human route directly.
   - Alternative: a `scope` claim on the `human` kind. Trade-off: no new kind, but each route must check the scope, so a missed check fails open.
   - Alternative: no MCP surface until later. Trade-off: no Gateway change, but the owner request stays incomplete.
2. Identity for a timed act (L4 only).
   - I want a deferred human identity for acts only: `sub`, `jti`, `exp` and `key_id` of the approving request. The Gateway checks `key_id` and `exp` at the due time. Reason: the act keeps its human actor, and a key change or an expiry stops it. Status reads need no deferred identity (B7).
   - Alternative: prompt at the time ("Pause Acme Mobile now?"). Trade-off: no Gateway change, but nothing runs when no human is online.
   - Alternative: a service identity runs the act. Trade-off: the act loses its human actor, and a caller nominates itself.
   - Alternative: no act kinds. Trade-off: no Gateway change, but "everything" shrinks to reminders and status.
3. Layer order.
   - I want L1 Reminder and Today card, then L2 Status and repeat, then L3 and L4 in the order that their dependency lands, then L5. Reason: L2 no longer needs the Gateway (B7). L3 waits for the Daily agent, and L4 waits for Decision 2.
   - Alternative: strict L1 to L5. Trade-off: one fixed order, but L4 waits for the Daily agent for no reason.
   - Alternative: L4 before L2. Trade-off: acts come earlier, but the Gateway change lands before the simpler value.
4. One MCP server rule (new, from B4).
   - I want to change "the one MCP server of the server" to "one MCP server module, mounted at `/api/worker/mcp` and `/api/workbench/mcp`". Each path keeps its own credential and checks. Reason: the worker path requires a registration and an execution proof that a schedule client never holds.
   - Alternative: schedule tools on `/api/worker/mcp`. Trade-off: one path, but the worker admission rules do not fit a schedule client.
   - Alternative: no change; drop the MCP surface. Trade-off: the page stays as it is, but the owner request stays incomplete.

## Section C: Final spec for `SlashSchedule.dc.html`

The board replaces `SlashRemind.dc.html`. Everything on it is planned. World clock: Sat 5 Dec 2026 16:10.

### C.1 Names

- Command: `/schedule`. Record: schedule item. The items of one human: the schedule. Day card title: "Today's schedule".
- Owner: the Workbench Service. Operation IDs: `workbench.schedule_item.<verb>`. No visible text says "Scheduler", "job", "claim" or "mission".
- Kind labels: "Reminder", "Status" and the act in words: "Pause Acme Mobile", "Resume Crash list screen".
- "Pause" names an engine act only. A repeating item uses "Turn off" and "Turn on".

### C.2 Kinds per layer

| Kind | At the due time | Layer |
|---|---|---|
| Reminder | Posts the text with [Done] and [Snooze to <time>] | L1 (planned) |
| Status | Before the first open: a row of the Today card, read at the open. After it: a card with [Show status] | L2 (planned) |
| Repeat `every day`, `every weekday`, `every <day>` | Computes the next occurrence. Reminder, Status, project acts | L2 (planned); L4 for acts |
| Agent tool `workbench--schedule_item--create` | Creates an item after the approval card | L3 (planned) |
| Pause project, Resume project | `project.pause`, `project.resume`. One-shot or repeat | L4 (planned) |
| Pause node, Resume node | `mission.node.pause` (`HumanAct`), `mission.node.resume` (`Resume`, `target: "Available"`). One-shot only | L4 (planned) |
| Outside request `schedule_propose`, `schedule_get` | Creates a `proposed` item; Needs you holds it | L5 (planned) |
| Event item "when <node> completes" | Waits for the Mission change notice | Later |

Left out: delete at a time, retire, discard, override, unblock, model turn at a time, reply in a thread, merge, Check node, priority set, ready, decide acts, import apply, footprint acts, cooldown clear, credential verify, cost report. Inbox Snooze times a thread.

Act rules:
- A node act needs a reason. The default is "Scheduled on <day> <time> in Daily", and the human edits it. A project act has no reason.
- At create, KanthorD refuses more than the engine. Resume needs `Paused` or a paused project now. Pause needs an eligible state or an active project now.
- Resume node keeps `expected_state` `Paused`, `expected_attempt` and `target` from the confirm. It reads `expected_mission_version` at the due time.
- Pause node reads its expected values from `mission.node.get` at the due time.
- An act runs only while the approval verifies: same `key_id`, a time before `exp`. KanthorD never retries an act.

### C.3 Record and timer

Record `workbench_schedule_item`:
- L1: `id` (`schedule_item_<ulid>`), `human` (username), `zone` (IANA), `kind`, `text` (1 to 500 characters), `due_at` (UTC ms), `source_chat` (session ID), `created_at`, `state`, `result: { code, at }`.
- L2: `target` (`{ project_id }`, `{ project_id, feature }` or `{ node_id }`), `repeat` (`null` or `{ every, clock }`), `last: { due_at, code, open }`.
- L4: `act`, `act_input: { expected_state, expected_attempt, target, reason }`, `approval: { sub, jti, exp, key_id, at }`.
- L5: `client_id`, `client_name`.

States: `scheduled`, `open`, `ended` (L1); `off` (L2); `proposed` (L5). `open` means fired and waits for the human.

Result codes: `done`, `canceled`, `changed` (L1); `posted` for a Status (L2); `ran`, `not_run.<engine code>`, `missed`, `approval_invalid` (L4); `rejected`, `expired` (L5).

Timer:
- One wait for the earliest `due_at` of a `scheduled` item. Each wait is at most 24 h. Each write arms the wait again.
- At start, each `scheduled` item with a past `due_at` fires late. A late act does not run: `open` with `missed`.
- A repeating item that missed more than one occurrence posts once, then computes the next occurrence from now.
- A repeat computes the wall clock in `zone`. A clock absent on a DST day moves to the first instant after it. A clock that occurs twice takes the first instant.

Post:
- Target: the newest Daily session of the human.
- With an open agent: `pi.sendMessage` with `triggerTurn: false`. Else: `SessionManager.appendCustomMessageEntry`. `customType`: `kanthord.schedule`.
- `content` holds kind, time, state and counts. `details` holds text, names, quotes and IDs.
- The store is the truth. The Today card and the list read the store.

Hold:
- Before the first open of a local date, a fired Reminder or Status does not post. It waits for the Today card.
- A fired act runs at its time. Its receipt waits for the Today card.
- After the first open, each fired item posts at its time. At local midnight the hold starts again.

### C.4 Grammar

```
/schedule                       list the schedule
/schedule <when> <what>

<when>  := <once> | every <rule> [HH:MM]
<once>  := HH:MM | <day> [HH:MM] | tomorrow [HH:MM] | <d> <mon> [HH:MM] | +<n>h | +<n>m
<day>   := mon | tue | wed | thu | fri | sat | sun
<mon>   := jan | feb | mar | apr | may | jun | jul | aug | sep | oct | nov | dec
<rule>  := day | weekday | <day>
<what>  := "<text>" | <text>                                   L1
         | status [<target>]                                   L2
         | pause <project | node> | resume <project | node>    L4
```

- `<when>` resolves to the next future instant. A bare clock earlier than now means tomorrow. A day with no clock means 09:00. `every` with no clock means 09:00.
- A one-shot item is at most 30 days ahead. Else: "Pick a time within 30 days."
- A number after a day or `tomorrow` that is no valid `HH:MM`: "“25:00” is not a time. Use 14:00, mon, mon 09:00, tomorrow or +2h." `+0m` gets the same answer.
- `status`, `pause` and `resume` are keywords. The target resolves by Spec S12. Two matches post a choice card.
- A keyword with no matching target: "“status call with Hoa” names no project, feature or node. For a reminder, put the text in quotes."
- Text over 500 characters: "A reminder holds at most 500 characters."
- A refused act target: "Crash list screen is Executing. Resume needs Paused."
- In a feature chat, `status` with no target means the feature of the chat. An act needs a target. Each post goes to Daily with a link back.
- Completion rows: after `resume`, only paused projects and `Paused` nodes. After `pause`, only active projects and nodes in an eligible state. After `/schedule mon`: "mon 09:00 → Mon 7 Dec 09:00", "mon 14:00 → Mon 7 Dec 14:00".

### C.5 Surfaces

- Slash command: a pi extension command (Spec B5, B6). A Reminder or a Status item exists at once. An act posts a confirm card, and the item exists after [Schedule].
- Agent tool (L3): `workbench--schedule_item--create`, generated from `workbench.schedule_item.create`. Input: `when` (`{ at }` or `{ every, clock }`), `kind`, `text`, `target`, `act`, `reason`. No `zone`. The Workbench approval holds the call, and Daily shows the approval card. Only `create` is a model tool.
- MCP (L5): `schedule_propose` and `schedule_get` on the shared MCP server module, token kind `schedule_client`. A proposal creates a `proposed` item that fires nothing. At most 20 `proposed` items per client: `workbench.schedule_item.proposals_full`. `text` and the note: at most 500 characters, format characters removed, shown in quotes, kept in `details`. A proposal with no decision at its due time ends as `expired`.

### C.6 Cards and exact texts

Each KanthorD card: sender "KanthorD · <time> · schedule", the planned badge, footer "No model turn".

- Reminder set: "Reminder · Mon 7 Dec 09:00", "“Review the LA7 exit gate result before the Monday sync”", meta "Set Sat 5 Dec 16:10 in Daily". [Edit] [Cancel].
- Status set (L2): "Status · Acme Mobile · every weekday 08:30", "Next: Mon 7 Dec 08:30". [Edit] [Turn off] [Cancel].
- Act confirm (L4), node: "Schedule this act?", "Resume Crash list screen · Acme Mobile › Crash triage · Paused, attempt 1 · Mon 7 Dec 09:00", "At that time the node goes to Available if it is still Paused at attempt 1. Else KanthorD runs nothing.", "Reason: “Scheduled on Sat 5 Dec 16:10 in Daily” [edit]". [Schedule] [Cancel].
- Act confirm (L4), project: "Schedule this act?", "Pause Acme Mobile · every weekday 19:00 · next Mon 7 Dec 19:00", "Acme Mobile starts no new claim. Running nodes keep running.", "Runs until your token expires on Tue 2 Nov 2027." [Schedule] [Cancel].
- Act item: "Resume Crash list screen · Acme Mobile › Crash triage · Mon 7 Dec 09:00", meta "Scheduled Sat 5 Dec 16:11 in Daily". [Cancel]. A repeating act adds [Turn off].
- Fired Reminder: "Reminder · due 09:00", the text in quotes, meta "Set Sat 5 Dec 16:10 in Daily". A source chat other than Daily adds "Open the chat". [Done] [Snooze to 14:00]. After 14:00 the button reads "Snooze to tomorrow 09:00".
- Fired Reminder of a repeat: [Done] only.
- Fired Status after the first open (L2): "Status · Acme Mobile · due 08:30". [Show status] sends `/status Acme Mobile`.
- Act ran (L4): "Resume Crash list screen · Acme Mobile › Crash triage", "Resumed · 09:00".
- Act not run (L4): "Resume Crash list screen · Acme Mobile › Crash triage", "Not run · 09:00", "Crash list screen is Executing, not Paused." [Open in Crash triage] [Done].
- Act missed (L4): "Not run · 09:00", "KanthorD was stopped at 09:00. It started at 09:40." [Run now] [Cancel].
- Approval invalid (L4): "Not run · 19:00", "The approval is no longer valid. Schedule it again." [Done].
- Late post: badge "late · due 09:00". One banner per start: "KanthorD started at 09:40. Items that were due while it was stopped post now."
- Repeat missed: badge "late · missed 3 times · last due Mon 7 Dec 08:30".
- List: "Schedule · <n>". Sections "Upcoming" and "Open". Row: "<day> <time> · <kind or act> · <target or text> · <source chat>". Reminder and Status rows: [Edit] [Cancel]; a repeat adds [Turn off]. Act rows: [Cancel]. Open rows: [Done]. With requests: "1 schedule request waits in Needs you." With none: "Nothing is scheduled. Add one: /schedule <when> <what>."
- Agent approval (L3): "Approve this schedule?", "Reminder · Mon 7 Dec 09:00 · “Check the empty-list fix of Issue 117”". [Approve] [Reject].
- Schedule request (L5), in Daily and in Needs you "Holds nothing": "Schedule request · release-bot · outside client", "Pause Acme Mobile · Sat 5 Dec 20:00", "Acme Mobile starts no new claim. Running nodes keep running.", "Note: “Freeze before 2.4.1”", "KanthorD runs nothing until you approve." [Approve] [Reject].
- Choice card: "“Crash” matches 2 nodes. Pick one." One row per node with its feature and state.

### C.7 Follow-ups

- Edit (Reminder, Status): the composer gets `/schedule <resolved when> <what>` and the chip "Editing the reminder for Mon 7 Dec 09:00". Resolved forms: `18:11`, `tomorrow 18:11`, `mon 09:00`, `14 dec 09:00`, `every weekday 08:30`. Send calls `update`. The card shows the new values and "Changed · <time>". Esc removes the chip and the draft.
- Cancel: no confirm. "Canceled · <time>". It applies to `scheduled` and `off` items.
- Turn off: "Turned off · <time>". [Turn on] replaces it. Turn on: "Turned on · <time>" and "Next: <day> <time>". A repeating act asks the confirm again.
- Done: "Done · <time>". The item leaves "Open".
- Snooze: before 14:00 to 14:00 that day, else to 09:00 the next day. "Snoozed to Mon 7 Dec 14:00 · <time>". The item posts again at that time.
- Show status: sends `/status <target>`. Daily posts the status card.
- Run now: a live confirm with the state of now: "Resume Crash list screen now? It is Paused at attempt 1. It goes to Available." [Resume] [Cancel]. Resume: "Resumed · <time>". A state that changed: "Crash list screen is Executing. Resume needs Paused." [Done].
- Agent Approve: "Scheduled · <time>" and the item card. Reject: "Rejected · <time>". The agent gets a blocked call.
- Request Approve: "Scheduled · <time>". The other place reads "Scheduled · <time> · in Daily" or "· in Needs you". Reject: "Rejected · <time>". No decision: "Expired · 20:00" and "Not approved before Sat 5 Dec 20:00."

### C.8 Today card

- The dashboard calls `workbench.daily.open` with `{ zone }` when the Daily chat becomes visible on a new local date. The call posts the Today card once per local date, then answers.
- Order in the chat: the Today card, then the summary card "<time> · summary since your last message · <day> <time>", then the chat.
- Sections, in this order: "Fired before you opened Daily", "Later today", "Still open from earlier days". Then "<n> schedule requests wait in Needs you." with [Open Needs you]. At most 5 rows per section, then "and <n> more · /schedule".
- A held Status row reads its target inside the call: "08:30 · Status · Acme Mobile · read 10:12 · <counts>" with [Show status].
- Quiet day: "Nothing is scheduled today. Next: Mon 7 Dec 08:30 · Status · Acme Mobile." With no item: "Nothing is scheduled. Add one: /schedule <when> <what>." The card posts every day.

```
KanthorD · 10:12 · today · Mon 7 Dec   planned
Today's schedule
Fired before you opened Daily
  08:30 · Status · Acme Mobile · read 10:12 · 7 of 13 completed · 1 run · 1 paused · 1 blocked   [Show status]
  09:00 · Reminder · “Review the LA7 exit gate result before the Monday sync”   [Done] [Snooze to 14:00]
  09:00 · Resume Crash list screen · Acme Mobile › Crash triage · Resumed · 09:00
Later today
  19:00 · Pause Acme Mobile · every weekday   [Turn off] [Cancel]
No model turn
```

### C.9 Scenarios

World clock Sat 5 Dec 16:10. Header tag "/schedule · planned". Daily pill "Needs you · 13". Feature chat pill "Needs you · 7 in Passkey sign-in". "Run in": Daily, or Acme Platform › Plan · Passkey sign-in. A Jump control moves the board clock. The pill derives from fixed values: 13, minus 1 when Crash list screen is no longer Paused, plus 1 while the scenario 10 request is open.

1. Set a reminder (L1).
   Input: `/schedule mon 09:00 Review the LA7 exit gate result before the Monday sync`.
   Result: the Reminder set card for Mon 7 Dec 09:00.
   [Edit]: the composer holds `/schedule mon 09:00 Review the LA7 exit gate result before the Monday sync` with the chip. Change `09:00` to `10:00` and Send: the card shows Mon 7 Dec 10:00 and "Changed · 16:11".
   [Cancel]: "Canceled · 16:11".
   Second input: `/schedule 18:00 status call with Hoa`. Result: "“status call with Hoa” names no project, feature or node. For a reminder, put the text in quotes."
2. Repeat a status (L2).
   Input: `/schedule every weekday 08:30 status Acme Mobile`.
   Result: "Status · Acme Mobile · every weekday 08:30", "Next: Mon 7 Dec 08:30".
   [Turn off]: "Turned off · 16:11". [Turn on]: "Turned on · 16:12", "Next: Mon 7 Dec 08:30". [Cancel]: "Canceled · 16:12". [Edit]: the composer holds `/schedule every weekday 08:30 status Acme Mobile`.
3. Schedule a node act (L4).
   Input: `/schedule mon 09:00 resume Crash list screen`.
   Result: the node act confirm card of C.6.
   [Schedule]: "Scheduled · 16:11" and the act item card with [Cancel]. [Cancel] on the confirm: "Not scheduled · 16:11". [Cancel] on the item: "Canceled · 16:12".
4. First message of the day (L1, L2, L4).
   Setup: scenarios 1 to 3 hold, plus `every weekday 19:00 pause Acme Mobile` set at 16:12. Jump to Mon 7 Dec 10:12; Daily opens.
   Result: the Today card of C.8, then "KanthorD · 10:12 · summary since your last message · Sat 5 Dec 16:12". Pill "Needs you · 12".
   [Done]: "Done · 10:13". [Snooze to 14:00]: "Snoozed to Mon 7 Dec 14:00 · 10:13". [Show status]: posts the Acme Mobile status card. [Turn off]: "Turned off · 10:13".
5. Quiet day (L2).
   Setup: scenario 2 only. Jump to Sun 6 Dec 11:05; Daily opens.
   Result: "Nothing is scheduled today. Next: Mon 7 Dec 08:30 · Status · Acme Mobile." Then the summary card. No buttons on the Today card.
6. List the schedule (L1, L2, L4).
   Setup: scenarios 1 to 3, plus `/schedule tomorrow 10:00 Check the passkey copy with Hoa` sent at 16:15 in Plan · Passkey sign-in. Input at 16:20: `/schedule`.
   Result: "Schedule · 4", section "Upcoming":
   "Sun 6 Dec 10:00 · Reminder · “Check the passkey copy with Hoa” · Plan · Passkey sign-in" [Edit] [Cancel];
   "Mon 7 Dec 08:30 · Status · Acme Mobile · every weekday · Daily" [Edit] [Turn off] [Cancel];
   "Mon 7 Dec 09:00 · Reminder · “Review the LA7 exit gate result before the Monday sync” · Daily" [Edit] [Cancel];
   "Mon 7 Dec 09:00 · Resume Crash list screen · Acme Mobile › Crash triage · Daily" [Cancel].
   Each button gives the result of scenarios 1 to 3.
7. A fired act fails (L4).
   Setup: scenario 3. Minh resumes the node on Sun 6 Dec 14:20, and it runs. Daily opened Mon at 08:05. Jump to Mon 7 Dec 09:00.
   Result: the "Act not run" card of C.6. Pill "Needs you · 12".
   [Open in Crash triage]: opens the feature chat. [Done]: "Done · 09:01".
8. Late after a server stop (L1, L4).
   Setup: scenarios 1 and 3. Daily opened Mon at 08:05. KanthorD stops at 08:50 and starts at 09:40.
   Result: the banner "KanthorD started at 09:40. Items that were due while it was stopped post now." The Reminder with "late · due 09:00". The "Act missed" card.
   [Run now]: "Resume Crash list screen now? It is Paused at attempt 1. It goes to Available." [Resume]: "Resumed · 09:41", pill 12. [Cancel]: "Canceled · 09:41".
9. The Daily agent proposes (L3).
   Input: "Remind me Monday morning to check the empty-list fix of Issue 117."
   Result: the agent approval card for Mon 7 Dec 09:00.
   [Approve]: "Scheduled · 16:12" and the Reminder set card. [Reject]: "Rejected · 16:12", and the agent gets a blocked call.
10. An outside client proposes (L5).
    Input: at 16:15, release-bot calls `schedule_propose` for Pause Acme Mobile on Sat 5 Dec 20:00 with the note “Freeze before 2.4.1”.
    Result: the schedule request card in Daily and in the Needs you panel. Pill "Needs you · 14".
    [Approve]: "Scheduled · 16:16"; the other place reads "Scheduled · 16:16 · in Daily"; pill 13. [Reject]: "Rejected · 16:16"; pill 13. Jump to 20:00 with no decision: "Expired · 20:00" and "Not approved before Sat 5 Dec 20:00."; pill 13.

### C.10 Board rules

- Carry `/remind` review B1, B2, S4, S5, S6, S7, S8 and S10. During time travel a set card shows "Posted · <day> <time>" and hides Edit and Cancel.
- Menu rows: "/status  [target] [from=<when>]  State now, or what changed since a time" and "/schedule  [<when> <what>]  Schedule a reminder, a status or an act · planned". In a feature chat, hide `/plan`.
- `aria-label` on repeated buttons, for example "Cancel the reminder for Mon 7 Dec 09:00".
- `canvas.json`: replace the SlashRemind entry with "SlashSchedule.dc.html", title "Daily · /schedule (planned)".

### C.11 Acceptance checks of L1

Run `kanthord serve server` with a real file system and an LLM stub on loopback. Fixture: a Daily session with one human message.
1. Send `workbench.session.message` with `/schedule +1m Call Hoa` and zone `Asia/Ho_Chi_Minh`. Pass: `workbench.schedule_item.list` answers one `scheduled` item; one entry `kanthord.schedule`; the stub gets 0 requests.
2. Wait 70 s. Pass: the item is `open`; a second entry has `details.state` `open`; its `content` holds no "Call Hoa"; the stub gets 0 requests.
3. Create an item due in 1 min. Stop the server, wait 70 s, start it. Pass: the post holds `details.late: true` and `details.due_at`.
4. With an item that fired before any open today, call `workbench.daily.open`. Pass: the first new entry is the Today card, and it lists the item. A second call posts nothing. The stub gets 0 requests.
5. Call cancel on one item. Pass: `/schedule` omits it, and the timer posts nothing at its time.

Unit tests (owner: the Workbench schedule module): next future instant, `25:00` and `+0m` refusals, the date form, `every`, the 30-day refusal, the snooze rule, the DST rules, the 500-character limit, the keyword refusal.

## Section D: HANDOFF items

Workbench Service:
- [ ] Change `wb.md:15` and `:29`: an action comes from a human, at the request or at a time that the human approved (B11).
- [ ] Schedule item store `workbench_schedule_item`, fields per layer of Section C.3 (L1 first).
- [ ] Schedule timer: one wait for the earliest item, at most 24 h, late fire at start, hold until the first open.
- [ ] Operations: L1 `list`, `create`, `update`, `cancel`, `done`, `snooze`; L2 `turn_off`, `turn_on`; L5 `approve`, `reject`.
- [ ] One grammar parser in the schedule module serves the command handler and `update`.
- [ ] The dashboard sends the IANA zone with `workbench.daily.open` and each message; the Workbench keeps the latest zone per human.
- [ ] `workbench.daily.open { zone }`: posts the Today card once per local date and reads held Status targets under the caller.
- [ ] Post with no open agent through `SessionManager.appendCustomMessageEntry`; the store stays the truth (B5).
- [ ] A Daily session records its human; join with the Daily chat item S23 of `review/daily-context-review.md`.
- [ ] `workbench.session.approve` passes the caller identity to the decided call (B3).
- [ ] The tool filter makes `workbench.schedule_item.create` the only schedule model tool (L3).
- [ ] Schedule MCP tools `schedule_propose` and `schedule_get` on the shared MCP server module, after the Worker MCP server (L5, Decision 4).

Gateway Service:
- [ ] The forwarded human identity carries `exp` (B2).
- [ ] `key_id`: a non-secret digest of the current signing key; a check of `key_id` and `exp` for a timed act (L4, Decision 2).
- [ ] JWT kind `schedule_client` (`sub: schedule_client_<ulid>`, `human`, `name`), issued by a local command, refused on every route except the schedule MCP tools (L5, Decision 1).

Worker Service:
- [ ] Change `worker-service.impl.md:2393` to one MCP server module with one path per surface, after Decision 4.

Mission Service:
- [ ] A change notice for a consumer other than the Scheduler, for the event item "when <node> completes" (Later).

Dashboard (apps):
- [ ] Needs you row "Schedule request" in "Holds nothing"; the pill counts it (L5, B9).
- [ ] The `/status` card of a project lists its scheduled acts with the human name (L4, S6).
- [ ] The summary card posts after the Today card, window `from=last` (B10).
- [ ] Composer edit mode: Edit fills `/schedule …` with a chip; Send calls `workbench.schedule_item.update` (B12).

Preview boards and spec:
- [ ] `review/slash-review.md`: proposal B1, B2, S2, S3, S5; the `/schedule` row; `/remind` rows removed.
- [ ] `Main.dc.html`: Today card at 08:05 before the summary; remove the `/remind` chip (B19, B17).
- [ ] `DailyDay.dc.html:43`, `DailyContext.dc.html:46`, `:171`; `SlashPlan.dc.html:245`; `canvas.json:166-170`, `:261`.
