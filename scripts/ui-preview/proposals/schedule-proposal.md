# Proposal: `/schedule` in Daily (replaces `/remind`)

Paths are relative to the repository root unless they name a screen or a review.
Short names: `mission.md` = `engine/docs/cli/mission.md`. `project.md` = `engine/docs/cli/project.md`. `wb.md` = `docs/brainstorm/workbench-service.md`. `wb.impl.md` = `docs/brainstorm/workbench-service.impl.md`. `ms.md` = `docs/brainstorm/mission-service.md`. `pi/` = `engine/node_modules/@earendil-works/pi-coding-agent/` (1.1.0). Screens are under `scratchpad/kd-ui/project/`. Reviews are under `scratchpad/review/`. "Spec" is the Final spec of `review/slash-review.md`.

Owner request (2026-12-05): one schedule capability with three surfaces, for "everything" in KanthorD. Daily shows the schedule of the day first.

## 0. Engine facts that shape the design

- The engine holds no human timer and no schedule store. The Workbench store holds no table (`engine/src/workbench/migrations.ts:3`).
- The engine loops are internal: the footprint measure every 15 min (`engine/src/footprint/service.ts:1469`, `engine/docs/cli/footprint.md:15`), the intake poll (`engine/src/intake/poll.ts:686`), the merge rounds every 60 s (`mission.md:905-906`, `engine/src/mission/deferred-rounds.ts:46`) and the Scheduler wakeup (`engine/src/scheduler/wakeup.ts:49`). None serves a human.
- The inbox snooze needs no timer. A thread with `snoozed_until` in the future reads `snoozed`, and it reads `open` after that time (`mission.md:681-683`, `engine/src/mission/inbox-item.ts:89`).
- The Scheduler Service owns the work queue, the work pull, the execution record and its deadline (`docs/brainstorm/scheduler-service.md:9-11`). Its vocabulary holds job, claim, queue place and deadline (`docs/brainstorm/scheduler-service.vocabulary.md:85-136`).
- A Workbench session holds one tool for each `human` operation. A mutation tool runs only after the human approves that call (`wb.md:58-63`). The tool name is the operation ID with `--` (`wb.impl.md:35`). The approval snapshot holds `operation_id` and `input` (`wb.impl.md:43`).
- A Workbench run acts under the identity of the human who sent the message (`engine/src/workbench/service.ts:670`). No request carries a human identity when a timer fires.
- The Gateway holds two JWT kinds: `human` with `sub` and `name` (`engine/docs/cli/other.md:1040-1042`), and `client` bound to a project and a binding (`engine/docs/cli/other.md:1061-1063`). A human token carries the full authority of a human (`docs/brainstorm/gateway-service.md:80-82`).
- A token lives one year by default (`docs/brainstorm/gateway-service.impl.md:40`). A change of the server configuration revokes every token at once (`docs/brainstorm/gateway-service.md:47`).
- The only MCP contract is the Worker MCP server at `/api/worker/mcp`. It requires a live worker registration and an execution proof (`engine/docs/cli/worker.md:1028-1030`, `:1048-1055`). No engine source implements it (`grep -rn "worker.mcp" engine/src` finds nothing). The Gateway carries a stream route in a test only (`engine/src/gateway/service.test.ts:509`).
- pi is an MCP client: `pi.registerMcpServer` connects a session to a server (`pi/docs/extensions.md:192-204`). pi gives no MCP server, so KanthorD builds no second pi mechanism here.
- pi sends `content` of a custom message to the model as user text and never sends `details` (`pi/docs/message-types.md:235`). `sendMessage` with `triggerTurn: false` during a run waits for the end of the turn (`pi/dist/core/agent-session.js:1810-1816`).
- Data outside one session belongs in external storage (`pi/docs/extensions.md:229-231`). `SessionManager.appendMessage` writes a custom message with no agent run (`pi/dist/core/session-manager.d.ts:263`).
- KanthorD deletes no user data automatically. No start, no timer and no later run deletes data (`docs/brainstorm/footprint-service.md:14-19`, `docs/brainstorm/HANDOFF.md:294`).
- External text is data. Model output is external text for each later step. A prompt rule alone is no defense (`docs/brainstorm/architecture.md:202-208`).
- Node 24 has no `Temporal` (`engine/package.json:7`; `typeof Temporal` is `undefined`). `setTimeout` holds at most 2^31−1 ms, about 24.8 days, which is less than the 30-day limit.

## 1. Name and noun

- Command: `/schedule` (owner choice).
- One record: **schedule item**. Vocabulary line: "A schedule item is one timed item of the schedule of one human in Daily. It is no job, no claim, no deadline and no work of the Scheduler Service."
- The list of the items of one human: **the schedule**. Visible title of the day card: "Today's schedule".
- The background loop: **the schedule timer** of the Workbench Service.
- Owner: the Workbench Service, as the `/remind` S9 ruling states (`review/slash-review.md:138`).
- Operation IDs: `workbench.schedule_item.<verb>`. No ID starts with `scheduler.`. No visible text says "Scheduler", "job" or "claim".
- Visible kind labels: "Reminder", "Status", and the act in words ("Pause Acme Mobile", "Resume Crash list screen").
- The word "Pause" names an engine act only. A repeating item uses **Turn off** and **Turn on**.

## 2. Kinds of schedule items

A kind names what happens at the due time. Repeat is an attribute of a kind, not a kind.

| Kind | At the due time | Engine operation or read | Mutates engine state | Approval | Layer |
|---|---|---|---|---|---|
| Reminder | Posts the text in Daily with Done and Snooze | None. Workbench store only | No | Slash: none, the human typed it. Agent and outside client: approval of the exact item | L1 |
| Status | Posts the `/status` card of a project, a feature or a node, read at the due time | `project.list` and `project.get` (`project.md:155-156`), `mission.get` (`mission.md:219`), `mission.node.list` (`mission.md:221`), `scheduler.queue.list` (`engine/docs/cli/scheduler.md:183`), `scheduler.execution.list` (`engine/docs/cli/scheduler.md:188`), `agent.get` `cooling` (`engine/docs/cli/agent.md:101`) | No | Same as Reminder | L2 |
| Repeat (attribute) | Computes the next occurrence: `every day`, `every weekday`, `every mon` | None | No | Same as its kind | L2 for Reminder and Status, L4 for project acts |
| Pause project | Pauses the project | `project.pause` (`project.md:167`, `:206-209`). No body, no expected version, idempotent | Yes | Slash: confirm card. Agent and outside client: approval. Each shows the exact act and the consequence line | L4 |
| Resume project | Resumes the project | `project.resume` (`project.md:168`, `:207`) | Yes | Same as Pause project | L4 |
| Resume node | Resumes a node that is `Paused` at the approved attempt | `mission.node.resume` (`mission.md:403`, `:435-441`), body `Resume` (`mission.md:1155`). `expected_state` `Paused` and `expected_attempt` come from the approval. `expected_mission_version` comes from `mission.get` at the due time | Yes | Same as Pause project | L4 |
| Pause node | Pauses a node that is not terminal | `mission.node.pause` (`mission.md:402`, `:423-434`), body `HumanAct` (`mission.md:1154`). The expected values come from `mission.node.get` at the due time, as a button reads them | Yes | Same as Pause project | L4 |
| Check node | Checks the open requests and the links of a node | `mission.node.check` (`mission.md:879`, `:885-904`). It stores link updates and starts the merge rounds again (`mission.md:915`) | Yes | Same as Pause project | L4 |
| Event item ("when <node> completes") | Posts when a node reaches a state | `mission.node.get` gives the state (`mission.md:222`). No read pushes a change to the Workbench. Only the Scheduler gets a change notice (`docs/brainstorm/architecture.md:220`) | No | Same as Reminder | Later, after the Mission gap of section 7 |

Rules for every act kind:
- A HumanAct needs a `reason` (`mission.md:1154`). The confirm card holds the default "Scheduled on <day> <time> in Daily", and the human can edit it. `project.pause` takes no body, so it carries no reason (`project.md:195`).
- The act runs under the deferred identity of the approver (section 7, Gateway). It runs only while the approving token still verifies: the same `auth_version` and a time before `exp`.
- A node act is one-shot. Repeat applies to project acts only, because a node state changes between occurrences.
- KanthorD refuses more than the engine at create time: Resume node requires `Paused` now. Pause node requires an eligible state now (`mission.md:432-434`). Check node requires an unresolved request or an external link now (`mission.md:903-904`).

Rejected kinds:
- Delete at a time (footprint cleanup, evidence delete, trace delete): no timer deletes data (`docs/brainstorm/footprint-service.md:14-19`).
- Retire at a time: a retirement needs the `preview_digest` of the state at preview, which the due time makes stale (`mission.md:1096`).
- Discard or override at a time: the act is final, and its consequence line depends on the state at the due time (`mission.md:513-517`).
- Unblock at a time: the expected revision is the revision when the human submits, and each direction enters it (`ms.md:952-961`).
- A model turn at a time ("ask Daily at 18:00"): it breaks the command rule and runs model tools with no human present (`review/slash-review.md:156`).
- Reply in a thread at a time: no reply operation exists (`docs/brainstorm/mission-service.impl.md:534`), and the text is external output.
- Merge a pull request at a time: no human merge operation exists. KanthorD merges only a `kanthord` landing pull request in its own rounds (`mission.md:908-909`).
- Come back to an inbox thread: Snooze on its row does it (`mission.md:697-701`). The `/remind` S1 ruling keeps one way.

## 3. The three surfaces

One store and one timer serve the three surfaces. Each surface creates a schedule item through one Workbench operation.

### Store and timer

- Record `workbench_schedule_item`. Each field has a reader:
  - `id` `schedule_item_<ulid>`; `human` (`sub`); `zone` (IANA, S3 of the `/remind` review).
  - `kind`; `text` (Reminder, 1 to 500 characters); `target` (`project_id`, a feature key, or `node_id`); `act`; `expected_attempt` (Resume node); `reason`.
  - `due_at` (UTC ms); `repeat` (`null` or `{ every, clock }`).
  - `source` (`command`, `agent` or `outside_client`); `source_chat` (session ID, for "Open the chat"); `client_name` (outside client).
  - `state`: `proposed`, `scheduled`, `fired`, `done`, `canceled`, `off`, `expired`, `failed`.
  - `identity`: `sub`, `auth_version`, `exp` of the token that created or approved the item. No token is stored.
  - `result`: the outcome code and the time, for the receipt.
- The timer arms one wait for the earliest `due_at` of a `scheduled` item. It caps each wait at 24 h and arms again. It arms again after each write.
- At server start, each `scheduled` item with a past `due_at` fires as late. A late Reminder or Status posts with "late · due <time>". A late act does not run (section 5).
- A repeating item that missed more than one occurrence posts once: "late · missed 3 times, last due Mon 7 Dec 08:30".
- A repeat computes the wall clock in `zone`. A clock that does not exist on a DST day moves to the first instant after it. A clock that occurs twice takes the first instant.
- A post into a Daily session uses `pi.sendMessage` with `triggerTurn: false` when the agent is open. Else it uses `SessionManager.appendMessage`. `content` holds KanthorD text only: kind, time, state and counts. `text`, names and quotes go in `details` (Spec S10, `review/slash-review.md:139`).

### Slash command

```
/schedule                       list the schedule
/schedule <when> <what>

<when>  := <once> | every <rule> [HH:MM]
<once>  := HH:MM | <day> [HH:MM] | tomorrow [HH:MM] | <d> <mon> [HH:MM] | +<n>h | +<n>m
<day>   := mon | tue | wed | thu | fri | sat | sun
<rule>  := day | weekday | <day>
<what>  := status [<target>] | pause <project | node> | resume <project | node> | check <node>
         | "<text>" | <text>
```

- `<when>` keeps the `/remind` rulings: the next future instant, a bare clock earlier than now means tomorrow, a day with no clock means 09:00.
- The date form `14 dec 09:00` covers 8 to 30 days ahead, so Edit can write every instant back (`review/cross-screen-todo.md`, last `/remind` item).
- A one-shot item is at most 30 days ahead: "Pick a time within 30 days." A repeat has no end. Its clock defaults to 09:00.
- `status`, `pause`, `resume` and `check` are keywords. The target resolves by Spec S12 (`review/slash-review.md:141`). Two matches post a choice card.
- A text that starts with a keyword and names no target answers: "“status call with Hoa” names no project, feature or node. For a reminder, put the text in quotes." Quotes make the text a Reminder.
- In a feature chat, `status` with no target means the feature of the chat. An act needs a target. Each post goes to Daily with a link back.
- A Reminder or a Status item exists at once: the one exact Daily act of the command.
- An act posts a confirm card. The item exists only after the human presses Schedule.
- Completion rows: after `resume`, only `Paused` nodes and paused projects. After `pause`, only active projects and nodes in an eligible state. After `check`, only nodes with an open request or a link.

### Agent tool

- Tool `workbench--schedule_item--create`, generated from the operation `workbench.schedule_item.create` (`wb.impl.md:35-37`).
- Parameters (the operation input):
  - `when`: `{ at: Timestamp }` or `{ every: "day" | "weekday" | "mon".."sun", clock: "HH:MM" }`.
  - `zone`: IANA name. The Workbench fills it from the message of the human, not from the model.
  - `kind`: `"reminder" | "status" | "act"`; `text` for a Reminder; `target` as `{ project_id }`, `{ project_id, feature }` or `{ node_id }`.
  - `act`: `"pause_project" | "resume_project" | "pause_node" | "resume_node" | "check_node"`; `reason` for a node act.
- The `beforeToolCall` approval of the Workbench holds the call (`wb.impl.md:42-44`). Daily renders `input` in words: the kind, the target with its state, the instant in the zone of the human, the repeat, the consequence line of an act and the reason.
- Approve creates the item with `source: agent`. Reject reaches the agent as a blocked call (`wb.md:63`).
- The Daily agent and the Advisor (both planned) use the same tool. `source_chat` names their chat.
- Only `create` is a model tool. List, update, cancel, done, snooze, approve and reject stay human buttons. Reason: a read tool runs with no approval (`wb.md:62`), and the item text can hold outside text (HANDOFF B1, `docs/brainstorm/HANDOFF.md:159`).

### MCP tool

- Caller: an outside MCP client that a human sets up, for example a desktop agent or a release bot. Its text is external text (`docs/brainstorm/architecture.md:202-205`).
- Endpoint: `/api/workbench/mcp`, MCP Streamable HTTP on the Gateway listener, as `engine/docs/cli/worker.md:1069-1074` defines it for the Worker. The Workbench owns the MCP session, and the Gateway owns the connection.
- Authentication: a new JWT kind `schedule_client` with `sub` (the human) and `name` (the client). A local command issues it, as the other kinds. It reaches this endpoint only. Every other route refuses it. The global `auth_version` revokes it.
- Tools:
  - `schedule_propose`: the input of `workbench.schedule_item.create`, with `target` by ID only and no `zone` default. It answers `{ schedule_item_id, state: "proposed" }`. Annotations: `readOnlyHint: false`, `destructiveHint: false`.
  - `schedule_get`: `{ schedule_item_id }`. It answers `{ state }` for an item that this client proposed, else 404. Annotation: `readOnlyHint: true`.
- A proposal creates an item in `proposed`. A proposed item fires nothing.
- Daily posts the card "Schedule request from <client name> · outside client" with the exact item and [Approve] [Reject]. The Today card lists it under "Waiting for your approval".
- Approve sets `scheduled` and stores the identity of the approving human. Reject sets `canceled` with the receipt "Rejected · <time>".
- A proposal that reaches its first due time with no approval becomes `expired`: "Expired · not approved before <day> <time>".
- `text` and `reason` from the client: at most 500 characters, Unicode format characters removed, shown in quotes, kept in `details`.
- At most 20 `proposed` items for one client. The 21st answers `workbench.schedule_item.proposals_full`.

## 4. Daily first message of the day

- The first open of Daily on a local day posts the Today card first. The day uses the zone that the dashboard sends.
- Mechanism: the dashboard calls `workbench.daily.open` when it shows the Daily chat. The call posts the Today card once for each local date, then answers.
- Before the first open of a day, the timer holds the post of a fired Reminder or Status item. The item joins the Today card. A fired act runs at its time, and its receipt joins the Today card.
- After the first open, each fired item posts as its own card at its time. At local midnight, the hold starts again.

Today card, in this order:
1. "Fired before you opened Daily": each held item with its time, its late badge and its buttons.
2. "Still open from earlier days": each posted Reminder with no Done, each failed act and each late act with no decision.
3. "Waiting for your approval": each `proposed` item.
4. "Later today": each item due before local midnight, with Edit, Cancel, and Turn off for a repeat.

```
KanthorD · 10:12 · today · Mon 7 Dec
Today's schedule
Fired before you opened Daily
  08:30 · Status · Acme Mobile · 6 of 11 completed · 1 runs · 2 paused   [Open]
  09:00 · Reminder · “Review the LA7 exit gate result before the Monday sync”   [Done] [Snooze to 14:00]
  09:00 · Resume Crash list screen · Acme Mobile · Resumed · Available · 09:00
Later today
  19:00 · Pause Acme Mobile · every weekday   [Edit] [Turn off] [Cancel]
No model turn
```

- Order against the other content: the Today card, then the summary card with Needs you (`Main.dc.html:34-97`), then the chat.
- The summary card covers the time since the previous day open: "<time> · summary since <day> <time>". It no longer runs at a fixed 07:00.
- Quiet day: "Nothing is scheduled today. Next: Mon 7 Dec 08:30 · Status · Acme Mobile." With no item at all: "Nothing is scheduled. Add one: /schedule <when> <what>."
- The card always posts, also on a quiet day, so the day starts the same way.

## 5. Follow-ups

- **List.** `/schedule` with no argument posts "Schedule · <n>": sections "Waiting for your approval", "Upcoming" and "Posted, not done". Each row: "<day> <time> · <kind> · <target or text> · <source chat>". With none: "Nothing is scheduled. Add one: /schedule <when> <what>."
- **Edit.** Fills the composer with the resolved instant in the grammar: `18:11`, `tomorrow 18:11`, `mon 09:00`, `14 dec 09:00` or `every weekday 08:30`. Send creates the new item: "Schedule changed · <time>". The old card reads "Replaced · <time>". An act passes the confirm card again.
- **Cancel.** No confirm, because nothing runs. Receipt "Canceled · <time>". It applies to `scheduled`, `off` and `proposed` items.
- **Turn off / Turn on** (repeat only). Turn off: "Turned off · <time>", and no occurrence fires. Turn on: "Turned on · next Mon 7 Dec 08:30 · <time>".
- **Done** (posted Reminder, failed act). Receipt "Done · <time>". The item leaves "Still open".
- **Snooze** (posted Reminder). Before 14:00 it snoozes to 14:00 that day. Else it snoozes to 09:00 the next day. Receipt "Snoozed to Mon 7 Dec 14:00 · <time>". The item posts again at that time.
- **Status now** (posted Status). Posts a fresh `/status` card of the same target.
- **A fired act that fails.** The card reads "Not run · Crash list screen is Executing, not Paused · 09:00", with [Open in Acme Mobile] [Done]. KanthorD does not retry. The engine refusal code maps to words, for example `mission.node.state_conflict` (`mission.md:413-415`).
- **A late act.** It does not run: "Not run at 09:00 · KanthorD was stopped. It started at 09:40." [Run now] [Cancel]. Run now shows the confirm card with the state of now.
- **An invalid approval.** A changed `auth_version` or a passed `exp` stops the act: "Not run · the approval is no longer valid. Schedule it again." [Done].

## 6. Scenarios for the preview board

World clock Sat 5 Dec 16:10. Header pill "Needs you · 13" (`review/slash-remind-review.md` B1). A "Jump to" control moves the board clock, as SlashRemind does.

1. **Set a reminder.**
   Input: `/schedule mon 09:00 Review the LA7 exit gate result before the Monday sync`.
   Daily: "KanthorD · 16:10 · schedule" "Reminder · Mon 7 Dec 09:00" and the text in quotes.
   Buttons: [Edit] fills `/schedule mon 09:00 Review the LA7 …`. [Cancel] gives "Canceled · 16:11".

2. **Repeat a status report.**
   Input: `/schedule every weekday 08:30 status Acme Mobile`.
   Daily: "Status · Acme Mobile · every weekday 08:30 · next Mon 7 Dec 08:30".
   Buttons: [Edit] fills `/schedule every weekday 08:30 status Acme Mobile`. [Turn off] gives "Turned off · 16:11". [Turn on] gives "Turned on · next Mon 7 Dec 08:30 · 16:12". [Cancel] gives "Canceled · 16:12".

3. **Schedule a node act.**
   Input: `/schedule mon 09:00 resume Crash list screen`.
   Daily: confirm card "Schedule this act? Resume Crash list screen · Acme Mobile · Paused, attempt 1 · Mon 7 Dec 09:00. At that time the node goes to Available if it is still Paused at attempt 1. Reason: “Scheduled on Sat 5 Dec 16:10 in Daily” [edit]".
   Buttons: [Schedule] gives "Scheduled · 16:11" and the item card with [Edit] [Cancel]. [Cancel] gives "Not scheduled · 16:11".

4. **First message of the day.**
   Setup: scenarios 1 to 3 hold, plus "every weekday 19:00 pause Acme Mobile". Jump to Mon 7 Dec 10:12.
   Daily: the Today card of section 4, then the summary card "10:12 · summary since Sat 5 Dec 16:12".
   Buttons: [Done] gives "Done · 10:13". [Snooze to 14:00] gives "Snoozed to Mon 7 Dec 14:00 · 10:13". [Open] expands the 08:30 status. [Turn off] gives "Turned off · 10:13".

5. **Quiet day.**
   Setup: scenario 2 only. Jump to Sun 6 Dec 11:05.
   Daily: "Nothing is scheduled today. Next: Mon 7 Dec 08:30 · Status · Acme Mobile." Then the summary card.
   Buttons: none on the Today card.

6. **List the schedule.**
   Input: `/schedule`, with scenarios 1 to 3 and one item from Plan · Passkey sign-in.
   Daily: "Schedule · 4", section "Upcoming": four rows, each with its source chat.
   Buttons: each row has [Edit] [Cancel]. The repeat row adds [Turn off]. Results as in scenarios 1 and 2.

7. **A fired act fails.**
   Setup: scenario 3. Minh resumes the node on Sun 6 Dec at 14:20. Jump to Mon 7 Dec 09:00, Daily open.
   Daily: "KanthorD · 09:00 · act" "Not run · Crash list screen is Executing, not Paused · 09:00".
   Buttons: [Open in Acme Mobile] opens the feature chat. [Done] gives "Done · 09:01".

8. **Late after a server stop.**
   Setup: scenarios 1 and 3. KanthorD starts Mon 7 Dec at 09:40, Daily open.
   Daily: the Reminder with "late · due 09:00" and "KanthorD started at 09:40. Items that were due while it was stopped post now." The act: "Not run at 09:00 · KanthorD was stopped. It started at 09:40."
   Buttons: [Run now] shows "Resume Crash list screen now? It is Paused at attempt 1." [Resume] gives "Resumed · Available · 09:41". [Cancel] gives "Canceled · 09:41".

9. **The Daily agent proposes (planned).**
   Input: plain text "Remind me Monday morning to check the empty-list fix of Issue 117."
   Daily: approval card "Approve this schedule? Reminder · Mon 7 Dec 09:00 · “Check the empty-list fix of Issue 117”".
   Buttons: [Approve] gives "Scheduled · 16:12" and the item card. [Reject] gives "Rejected · 16:12", and the agent gets a blocked call.

10. **An outside client proposes.**
    Input: release-bot calls `schedule_propose` for Pause Acme Mobile on Sat 5 Dec 20:00, with the note “Freeze before 2.4.1”.
    Daily: "Schedule request from release-bot · outside client" "Pause Acme Mobile · Sat 5 Dec 20:00 · Acme Mobile starts no new claim. Running nodes keep running." The note shows in quotes. "KanthorD runs nothing until you approve."
    Buttons: [Approve] gives "Scheduled · 16:15". [Reject] gives "Rejected · 16:15". With no decision by 20:00: "Expired · not approved before Sat 5 Dec 20:00".

## 7. Engine gaps (HANDOFF items)

Workbench Service:
- [ ] Schedule item store `workbench_schedule_item` with the fields of section 3. Reason: the Workbench store holds no table (`engine/src/workbench/migrations.ts:3`).
- [ ] Schedule timer: one wait for the earliest item, capped at 24 h, late fire at start. Reason: no engine loop serves a human (section 0), and `setTimeout` holds less than 30 days.
- [ ] Operations `workbench.schedule_item.list`, `create`, `update`, `cancel`, `done`, `snooze`, `turn_off`, `turn_on`, `approve`, `reject`. Reason: each button and the agent tool need one operation.
- [ ] The tool filter makes only `workbench.schedule_item.create` a model tool. Reason: `toolOperations` makes every human operation a tool (`engine/src/workbench/tools.ts:53-61`).
- [ ] Post a custom message into a Daily session with no open agent. Reason: the agent opens only on a message (`engine/src/workbench/service.ts:674-675`).
- [ ] `workbench.daily.open` posts the Today card once for each local date, and the timer holds posts until then. Reason: no operation knows the first open of a day.
- [ ] A Daily session records its human. Reason: the requester exists only during a message (`engine/src/workbench/service.ts:670`). It joins the Daily chat item S23 of `review/cross-screen-todo.md`.
- [ ] MCP endpoint `/api/workbench/mcp` with `schedule_propose` and `schedule_get`. Reason: the only MCP contract needs a worker registration (`engine/docs/cli/worker.md:1028-1030`), and no source implements an MCP server.

Gateway Service:
- [ ] Deferred human identity for a timed read or act: `sub`, `auth_version` and `exp` of the approving token, checked again at the due time. Reason: the forwarding contract needs a live request (`docs/brainstorm/gateway-service.md:53-58`).
- [ ] JWT kind `schedule_client` that reaches only `/api/workbench/mcp`, issued by a local command. Reason: a human token carries full authority (`docs/brainstorm/gateway-service.md:80-82`), and a prompt rule is no defense (`docs/brainstorm/architecture.md:208`).

Mission Service:
- [ ] A change notice for a consumer other than the Scheduler, for the event item "when <node> completes". Reason: only the Scheduler gets a change notice (`docs/brainstorm/architecture.md:220`).

## 8. Engine functions left out

- `footprint.measure.run`: the server measures every 15 min by itself (`engine/docs/cli/footprint.md:15-16`).
- `footprint.alert.acknowledge`: an alert waits for a human, and a time adds nothing (`engine/docs/cli/footprint.md:51`).
- `agent.cooldown.clear`: a cooldown ends at its own `available_at` (`engine/docs/cli/agent.md:100-101`).
- `project.binding.environment.rebuild` at night: rare, and it refuses during a run with `project.environment.run_active` (`project.md:1099`).
- `mission.node.priority.set`: it needs no live claim at commit, so the result at the due time is not exact (`mission.md:1156`).
- `mission.node.ready`: it needs `Available` and readiness at commit (`mission.md:483-489`), and it is rare.
- `mission.followup.decide`, `mission.finding.decide`, `mission.proposal.decide`: each is a judgment on content, and Needs you holds it (`mission.md:565`, `:606`, `:713`).
- `intake.inbound.event.retry`: a repair act with no time value (`engine/docs/cli/intake.md:57`).
- `llm.credential.verify`: a health check. A nightly check can come later as a Status target (`engine/docs/cli/llm.md:80`).
- `tracking.analytics.cost`: a cost report at a time needs a Daily card spec first (`engine/docs/cli/tracking.md:56`).
- `mission.import.apply`: it needs a `preview_digest` and a `mission_version` of the preview (`mission.md:1137`, `:1096`).

## 9. Findings on the current boards and the spec

- B1 - status:OPEN - action:YES - Command rule forbids the item write - Spec Runtime says a command handler never calls a mutation. A `/schedule` Reminder writes a Workbench record. - fix:Change the line to "It never calls a mutation of another service. A `/schedule` Reminder or Status item is the one Daily act of a command. An act item needs the confirm card." - why:`review/slash-review.md:162` against the S9 ruling `review/slash-review.md:138`.
- B2 - status:OPEN - action:YES - Item text in card content - The spec cards put the reminder text in the card. With agent and outside sources, that text reaches the model as user text. - fix:Card `content` holds kind, time, state and counts. `text`, names and quotes go in `details`. - why:`review/slash-review.md:257-258`, `pi/docs/message-types.md:235`, `docs/brainstorm/architecture.md:205`.
- B3 - status:OPEN - action:YES - Agent promises a reminder with no tool - The agent answers "I will remind you tomorrow morning." No tool backs the promise. - fix:The agent calls `workbench--schedule_item--create` and the board shows the approval card. Until the Daily agent exists, the reply reads "Use /schedule tomorrow <text>." - why:`DailyContext.dc.html:171`; `wb.md:58-63`.
- B4 - status:OPEN - action:YES - Fixed 07:00 summary - Main and DailyDay post the summary at 07:00 since 22:00. Work starts at any time, and the Today card comes first. - fix:Put the Today card first. Change the sender line to "<open time> · summary since <day> <time>" and post it at the first open. - why:`Main.dc.html:35`, `DailyDay.dc.html:43`; owner request 2026-12-05.
- B5 - status:OPEN - action:YES - `/remind` in menus and chips - Main, SlashPlan and the spec menu still offer `/remind`. - fix:Menu row "/schedule [<when> <what>] Schedule a reminder, a status or an act · planned". Delete the Main chip row, as Spec S2 states. - why:`Main.dc.html:163`, `SlashPlan.dc.html:245`, `review/slash-review.md:191`, `:174`.
- B6 - status:OPEN - action:YES - Canvas registers the old board - The canvas lists "Daily · /remind (planned)". - fix:Replace the entry with SlashSchedule, titled "Daily · /schedule (planned)". - why:`canvas.json:166-170`, `:261`.
- B7 - status:OPEN - action:YES - The 09:00 reminder card on Main - Main posts a 09:00 reminder card in the chat. With the hold rule, an item that fires before the first open joins the Today card. - fix:Move the reminder into a Today card at the top of the day. Keep the cross-screen fixes of the `/remind` review: other text, "Snooze to 14:00", "Set Fri 4 Dec 17:30 in Daily". - why:`Main.dc.html:101-105`; `review/cross-screen-todo.md` (`/remind` items).
- S1 - status:OPEN - action:YES - Fresh context text - The confirm says "Reminders and Needs you stay." - fix:"Your schedule and Needs you stay." - why:`DailyContext.dc.html:46`; one noun for one meaning.
- S2 - status:OPEN - action:YES - Spec time grammar - The grammar has no date form and no repeat. - fix:Add `<d> <mon> [HH:MM]` and `every day | weekday | <day> [HH:MM]` to the spec time grammar. - why:`review/slash-review.md:176-178`; `review/cross-screen-todo.md`, last `/remind` item.
- S3 - status:OPEN - action:YES - Spec "Leave out" holds event reminders - Event items become a later layer with a named gap. - fix:Replace the line with "Event items wait for the Mission change notice (HANDOFF › Mission Service)." - why:`review/slash-review.md:369`; `docs/brainstorm/architecture.md:220`.
- S4 - status:OPEN - action:YES - Carry the `/remind` board fixes - SlashSchedule replaces SlashRemind. The pill counts, the planned badge, the footer, the names and the labels still apply. - fix:Carry B1, B2, S4, S5, S6, S7, S8 and S10 of the `/remind` review into the SlashSchedule build. - why:`review/slash-remind-review.md` aligned list.
- S5 - status:OPEN - action:YES - Spec pages-to-update names the reminder store - The item names "the reminder store (S9)". - fix:Name it "the schedule item store, the schedule timer and `workbench.daily.open`", with the section 7 items. - why:`review/slash-review.md:374`.
- S6 - status:OPEN - action:NO - Keep `/remind` as an alias - A second command name for the Reminder kind. - fix:None. - why:One word per meaning. `/remind` never shipped (`review/slash-review.md:144`).

## 10. Layers

Each layer works end to end before the next starts.

- **L1 · Reminder.** Store, timer, `/schedule` with the Reminder kind, list, Edit, Cancel, Done, Snooze, late post, 30-day limit, zone, `workbench.daily.open` and the Today card. Needs Spec B5 and B6 (dispatch and command routes).
- **L2 · Status and repeat.** The Status kind, `every`, Turn off and Turn on. Needs the deferred identity of the Gateway for reads at the due time.
- **L3 · Agent tool.** `workbench--schedule_item--create` with the approval card, for the L1 and L2 kinds. Needs the Daily agent.
- **L4 · Acts.** Pause and resume project, pause and resume node, check node. Confirm card, late act, invalid approval.
- **L5 · MCP.** `/api/workbench/mcp`, the `schedule_client` token, proposals and expiry.
- **Later · Event items.** After the Mission change notice.

Acceptance checks of L1 (end to end: `kanthord serve server`, real file system, LLM stub on loopback):
1. Fixture: a Daily session. Call `workbench.session.message` with `/schedule +1m Call Hoa` and zone `Asia/Ho_Chi_Minh`. Pass: one custom entry `kanthord.schedule` with `details.state` `scheduled`, and the stub receives 0 requests.
2. Same fixture. Wait 70 s. Pass: a second custom entry with `details.state` `fired`, `content` holds no "Call Hoa", and the stub receives 0 requests.
3. Fixture: an item due in 1 min. Stop the server, wait 70 s, start it. Pass: the post holds `details.late: true` and `details.due_at`.
4. Fixture: an item that fired before any open today. Call `workbench.daily.open`. Pass: the first new entry is the Today card, and it lists the item. A second call posts nothing.
5. Call `/schedule`. Pass: one list entry with each `scheduled` item. Call cancel on one. Pass: the list omits it and the timer posts nothing at its time.

Unit tests (owner module: the Workbench schedule module): the grammar (next future instant, 25:00 refusal, date form, `every`), the 30-day refusal, the snooze rule, the DST rules, the 500-character limit, the keyword refusal with the quote hint.

## 11. Decisions for Ulrich

These change more than one component (Workbench, Gateway, Mission), so they need Ulrich.

1. I want to add the JWT kind `schedule_client` that reaches only `/api/workbench/mcp`. Reason: the outside client then cannot call any REST route, and the defense holds when the client follows injected text. Alternatives:
   - The outside client uses a human token and the MCP tool only proposes. Trade-off: no new kind, but the token can call every human route directly.
   - No MCP surface until a scoped credential exists. Trade-off: no outside client, and the owner request is incomplete.
2. I want a deferred human identity (`sub`, `auth_version`, `exp`) for a timed read or act. Reason: an act runs only while the approving token still verifies, so the credential rule keeps its strength. Alternatives:
   - A service identity runs the timed act. Trade-off: the act loses its human attribution, and the unblock and audit rules lose their actor.
   - Reminders only, with no timed read or act. Trade-off: no Status and no act kinds, so "everything" shrinks to text.
3. I want the layer order L1 to L5 of section 10. Reason: L1 ships the Today card and the Reminder with no Gateway change. Alternative: L4 acts before L3 agent tool. Trade-off: acts arrive earlier, but the agent tool waits for the Daily agent either way.

## 12. Pages to update after the ruling

- `docs/brainstorm/workbench-service.md`: the schedule item, the schedule timer, the day open, the three surfaces.
- `docs/brainstorm/workbench-service.vocabulary.md`: "schedule item", "the schedule", "schedule timer".
- `docs/brainstorm/HANDOFF.md` › Workbench Service, Gateway Service, Mission Service: the items of section 7.
- `review/slash-review.md`: B1, B2, S2, S3, S5 of section 9, and the Commands row `/schedule`.
- `canvas.json`: B6.
