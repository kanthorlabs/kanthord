---
title: Workbench Service Implementation
---

# Workbench Service Implementation

This file holds the mechanisms that realize [workbench-service.md](workbench-service.md).
This file is not a design document, and `workbench-service.md` stays the single source of truth.
A mechanism here never overrides a rule there.

## Workbench session

- The identity of a workbench session is `workbench_session_<ulid>`. The service passes it to pi as the session `id`.
- The workbench directory of an agent is `workbench/<agent name>/` of the state directory.
- The list calls `SessionManager.list` of pi with that directory.
- Each item of the list answers `id`, `name`, `created`, `modified`, `message_count` and `first_message`.
- Each item of the list also answers `run_active` and `pending_approval` from the in-memory run, the source of the snapshot. `pending_approval` holds `tool_call_id` and `operation_id`, or `null`, and never `input`.
- A resume opens the session whose `id` the human picks.
- The `model_change` and `thinking_level_change` entries of pi carry `modelId` and `thinkingLevel`. pi writes them at each change of the model or of the thinking level.
- A `custom` entry of pi with `customType` `kanthord.workbench.configuration` carries `{ agent_provider }`. The service appends it at the session create and at each change of `agent_provider`.
- A resume takes the last entry of each kind, and the Agent component validates the three values as a complete entry.
- The credential view of a workbench session exposes only the credential of the agent provider that the configuration of the session names.

## Prompt

- The workbench prompt is [assets/prompt/workbench.md](assets/prompt/workbench.md).
- pi receives `base.md`, the Role of the agent, `workbench.md` and the Workbench framing as its system prompt, as plain text with no tag. The session pins no message.
- `workbench.md` is part of the system prompt, not a pinned message.
- The adapter keeps the system prompt pin across the compaction of pi.
- The workbench directory of the agent is the working directory only. The session reads no file of it for the prompt.
- The source of `workbench.md` is the "Work with Ulrich" rules of `AGENTS.md`, adapted to any human.

## Tools

- The tool name is the operation ID with each `.` replaced by `--`, for example `mission--node--list`. The tool maps the name back to its operation ID.
- Every tool name matches `^[a-zA-Z0-9_-]{1,64}$`, the form that the model providers accept.
- The tool parameters are the input schema of the operation.
- `pending_approval` names the operation ID.
- The tool calls the direct adapter of the operation registry.
- A mutation takes a new idempotency key for each tool call.
- A refusal reaches the agent as a tool error that holds the code of the owning service.
- The `beforeToolCall` hook of pi waits for the approval of a mutation tool.
- The snapshot of a long poll adds `pending_approval`: `{ tool_call_id, operation_id, input }`.
- A rejected call returns `{ block: true, reason: "The human rejected the call." }` to pi.
- An abort of the run rejects every pending approval.

## Operations

Every operation has `human` access.

| Operation ID                  | Route                                                                                                   | Lifetime | Answer                                                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------- |
| `workbench.session.list`      | `GET /api/workbench/session` with an optional `agent_name`                                              | `unary`  | The session list of every agent, or of one agent. Each item carries `agent_name`.                        |
| `workbench.session.create`    | `POST /api/workbench/session` with `{ agent_name, agent_provider, model_identifier, reasoning_effort }` | `unary`  | The new session.                                                                                         |
| `workbench.session.get`       | `GET /api/workbench/session/:session_id`                                                                | `unary`  | The configuration, the entries of the completed runs, `run_active` and `resume_command`.                 |
| `workbench.session.configure` | `PUT /api/workbench/session/:session_id/configuration`                                                  | `unary`  | The new configuration. 409 `workbench.session.run_active` while a run is active.                         |
| `workbench.session.message`   | `POST /api/workbench/session/:session_id/message` with `{ text }`                                       | `unary`  | 202 with `{ session_id, run_active: true }`. 409 `workbench.session.run_active` while a run is active.   |
| `workbench.session.approve`   | `POST /api/workbench/session/:session_id/approve` with `{ tool_call_id, approved }`                     | `unary`  | `{ session_id, tool_call_id, approved }`. The pending call runs or returns blocked.                      |
| `workbench.session.abort`     | `POST /api/workbench/session/:session_id/abort`                                                         | `unary`  | `{ session_id, run_active: false }`. The active run stops. The answer is the same when no run is active. |
| `workbench.session.events`    | `GET /api/workbench/session/:session_id/events` with `after` and `version`                              | `wait`   | The entries after `after` and the snapshot of the active run.                                            |

- `resume_command` is `pi --session <session file>`, with the home directory written as `~`. pi opens the file from any directory and takes the working directory from the session header.
- `after` names the id of the last session entry that the client holds.
- A poll answers the session entries after `after`, and a snapshot of the active run: `streaming_message`, `pending_tool_calls`, `pending_approval`, `run_active` and `error_message`.
- Each answer carries `version`, a number that the service raises at each change of the snapshot or of the entries.
- A poll names `version`, the version of the last answer that the client holds. A poll answers at once when entries follow `after` or when its `version` differs from the current version. A poll with no `version` answers at once.
- Otherwise a poll answers at the next change, or when its wait window ends.
- The route timeout of `workbench.session.events` is 30 s, and its wait window is 25 s.
- The Workbench Service holds no event of a run.
- A run starts at the `agent_start` event of pi and ends at its `agent_end` event. One run holds one or more turns of pi.
- `get` during a run answers the entries before the run started.

## Session files

- pi stores the session files of an agent under `pi/sessions/workbench/<agent name>/` of the state directory.
- pi writes a session file at the first user or assistant message. The list omits a session until then.
- A resumed session answers its stored configuration through `get` without validation, so the human sees and repairs a configuration that became invalid. A message and a configure validate it.

## Error codes

| HTTP  | Code                                      | Condition                                                              |
| ----- | ----------------------------------------- | ---------------------------------------------------------------------- |
| 404   | `workbench.session.not_found`             | The session identity names no session.                                 |
| 404   | `workbench.session.approval_not_found`    | The tool call of an approval waits for no approval.                    |
| 409   | `workbench.session.run_active`            | A message or a configure arrives while a run is active.                |
| 409   | `workbench.session.configuration_invalid` | The stored entries of the session hold no readable configuration.      |
| 409   | `workbench.session.setup_refused`         | The runtime refuses the setup of the session.                          |
| 403   | `workbench.authorization.refused`         | The Workbench Service refuses the credential release of the session.   |
| local | `workbench.lifecycle.stopped`             | A stopped service starts again.                                        |
| 404   | `agent.catalog.not_found`                 | The agent name of a create or a list is absent from the agent catalog. |

## Chats

Added 2026-12-05 for [Chats](workbench-service.md#chats) and [Agent calls](workbench-service.md#agent-calls). No part of this section is built.

- The chat record `workbench_chat` holds `chat_id` (`chat_<ulid>`) and `kind` (`daily`, `project` or `feature`). It adds `human` and `day_start` (UTC ms) for a Daily chat. It adds `daily_from` (UTC ms or null) for a Daily chat. Reader: the re-post of the daily status. It adds `project_id` for a project chat and a feature chat, and `slug` and `display_name` for a feature chat. Readers: the post target of the schedule, and the day end of the daily status and of the diary. Also: the `/status` scope, the feature node set, the chat header and the outside check.
- The record `workbench_chat_session` holds `session_id`, `chat_id`, `kind` (`chat_agent` or `called`), `caller_session_id` and `created_at`. `caller_session_id` is null for a chat agent session and for a `@` call. Readers: the tool set by kind, the strip, the result post, the call chain hook and the diary.
- `workbench.daily.open` creates the Daily chat record and its first Yumi session with the `default_configuration` of the enablement of the agent, when the human holds none. It answers the `chat_id`.
- `workbench.chat.open { project_id }` creates the project chat record and its first Jeremy session with the `default_configuration` of the enablement of the agent, when the project holds none. It answers the `chat_id`. An unknown `project_id` answers 404 `project.project.not_found`. Ruled 2026-12-05 by Ulrich: the operation stays for now, and a later review and refactor changes it.
- A fresh context creates a session of Yumi with the `default_configuration` of the enablement of the agent. Its pi `parentSession` is the session file of the previous chat agent session.
- pi writes no file for a session with no user or assistant message. A result posts into the previous chat agent session until the new one holds a user message. A post into a first chat agent session stays in memory until its first user message. After a restart, `workbench.daily.open` posts the daily status again, with `daily_from`.
- `workbench.chat.handoff { chat_id, agent_name, request, attachments }` creates a session with the `default_configuration` of the enablement of the agent. It writes the record, posts `kanthord.chat.handoff` into the newest chat agent session and sends the request.
- The settle step of a called run posts `kanthord.chat.result` with the end state `completed`, `stopped` or `failed`. The entry goes into the caller session, and into the newest chat agent session when the caller is a called session.
- `workbench.chat.events { chat_id, version? }` is a `wait` operation. For each session of the chat, it answers `agent_name`, `kind`, `run_active`, `run_started_at` and `pending_approval` with `input`.
- At L2, the answer adds `context_usage`, `compacting`, `compaction_error`, `compaction_count` and `last_compaction_at`.
- `context_usage` comes from `getContextUsage()`. It is null while no agent is open and while pi answers `tokens: null` after a compaction. Before the first assistant usage, it holds the pi estimate.
- `compacting` comes from `isCompacting`. `compaction_error` keeps the last `compaction_end.errorMessage` until the next compaction succeeds.
- The agent popover shows the compaction point as "compacts at <n>%" in its Context row. The point comes from the compaction setting of pi (the tokens that pi keeps in reserve) and the context window of the model. KanthorD sets no compaction value. The popover also shows `compaction_count` and `last_compaction_at` as "Compacted <n> times · last at <HH:MM>".
- A card post calls `AgentSession.sendCustomMessage(card, { triggerTurn: false })` with no `deliverAs` while the agent is open. Else it calls `SessionManager.appendCustomMessageEntry` on the manager of that session.
- No post uses `deliverAs: "nextTurn"`, because pi then holds the message in memory until the next prompt.
- Approval cards never enter a session file. A past day renders the receipt from the tool call and the tool result entries of the session that asked.
- At L3, the Workbench builds two chat tools for each chat session: `workbench--chat--handoff { agent_name, request, attachments }`, a mutation, and `workbench--chat--result { session_id }`, a read.
- A `tool_call` hook before `toolApproval` checks the call chain and the call target. pi stops at the first block, so a refused call shows no approval card and no Needs you row.
- The chain refusal reads "KanthorD refused the call: <agent> is already in this call chain. An agent cannot call an agent of its own call chain."
- The target refusal reads "KanthorD refused the call: <agent> is not a call target in this chat."
- The read refusal reads "KanthorD refused the read: this session did not call <session_id>."
- `workbench.session.approve` passes to the decided call the identity of the human who approves. The first run of a called session runs under that identity. A schedule item stores it as `human`.
- The first message of a session that an agent called starts with the line "Request from <caller agent name>. A human approved it at <time>."

### Acceptance checks of the calls

Run `kanthord serve server` with a real file system, real git and an LLM stub on loopback. Fixture: call `workbench.daily.open`. Send one human message with `workbench.session.message` to the Yumi session that `workbench.chat.events` lists.

1. L1: call `workbench.chat.handoff` with `agent_name: "re@1"`. Pass: one `re@1` session exists. The Daily file holds one `kanthord.chat.handoff` entry and, after the run, one `kanthord.chat.result` entry.
2. L1: the stub records the next Yumi request after a result. Pass: its messages hold the result `content` and never the result text.
3. L1: the stub makes `re@1` call a mutation tool. Pass: `workbench.chat.events` answers one `pending_approval` with `input`, and an approval runs the operation once.
4. L1: abort the `re@1` session. Pass: the Yumi run stays active.
5. L1: the stub asks for the tool list of each session. Pass: the `re@1` list holds no `workbench--*` tool, and the Yumi list holds no `workbench.*` mutation tool.
6. L3: the stub makes the Yumi session call `workbench--chat--handoff` for `re@1`. Pass: one `pending_approval` holds the request, and no `re@1` session exists. After the approval, one `re@1` session exists with `caller_session_id` set to the Yumi session.
7. L3: the stub makes the called `re@1` session call `workbench--chat--handoff` for `re@1`. Pass: no `pending_approval`, the tool result equals the chain refusal, and the session count stays the same.
8. L3: the stub makes a called session call `workbench--chat--result` with a session that it did not call. Pass: the tool result equals the read refusal. With its own callee, the tool result holds the result text.

Unit tests: the chain rule, its refusal texts and the `project.project.not_found` refusal of `workbench.chat.open` (Workbench chat module); the tool set by session kind (`src/workbench/tools.test.ts`).

## Commands

Added 2026-12-05 for [Commands](workbench-service.md#commands). No part of this section is built.

- A chat session calls `prompt` with `expandPromptTemplates: true`. The resource loader keeps `noPromptTemplates` and `noSkills`, so only extension commands dispatch.
- A KanthorD extension factory registers each command with `pi.registerCommand`, beside the guards. A feature chat registers no `/plan`.
- A `pi.on("input")` handler answers `handled` for a text that matches `^/[a-z][a-z0-9-]*(\s|$)` with no registered command, and it posts the notice. In a feature chat, it answers `/plan` with "/plan works in Daily only."
- The handler posts its card with `pi.sendMessage` and `triggerTurn: false`.
- `workbench.session.command.list` answers the command table of the KanthorD extension factory for the kind of the chat. `workbench.session.command.complete` calls `getArgumentCompletions(prefix)` and answers at most 8 rows of `{ value, label, description }`.
- One status module of the Workbench computes each status component. The `/status` handler, `workbench.daily.open`, the Status schedule item and `workbench--status--get` call it.
- The module reads the components in parallel. A failed read fails only its component, with the error code of the read.
- Node states reads `project.list`, `project.get`, `mission.get`, `mission.node.list` and `mission.edge.list`. A node belongs to the feature of its plan file name prefix.
- Decided 2026-12-06 by Aelita, from the node peek: each node of Node states carries in `details` its name, state, intent (`implement` or `examine`), attempt, feature, repositories and dependencies, at the card time. Name, state, intent and attempt come from `mission.node.list`. The repositories are the `content.bindings` of the node, resolved to binding names by `project.get`. The dependencies come from `mission.edge.list`, with the state of each from the same `mission.node.list`.
- Needs you reads `mission.node.list` for `Blocked`, `Paused` and `External.Requested`, and `mission.externalAction.list`. It also reads `mission.proposal.list`, `mission.followup.list`, `mission.finding.undecided.list` and `mission.inbox_item.list`.
- Needs you also reads the `pending_approval` of `workbench.chat.events` and the `open` items of `workbench.schedule_item.list` in the scope.
- The time of a new item comes from one source for each kind. The sources are `Outcome.created_at`, the request `Evidence.created_at` and the `ended_at` of the last stop execution. Also: the pause act trace, `Proposal.created_at`, the assessment `created_at`, `occurred_at` and `due_at`.
- Node reads `mission.node.get`, `mission.edge.list` with `--node`, `scheduler.queue.list` and `scheduler.execution.list` with `--node` and `--attempt`.
- Today's schedule reads `workbench.schedule_item.list`.
- The handler posts the status group as one entry with `customType` `kanthord.status`. `content` holds the scope kind, the time, `from` and the counts of each component. For the daily status, it also holds the `day_start` of the human.
- `details` holds the identities, the names, the rows, the reasons and each failure code.
- The dashboard renders a status card from `details`. It renders each text of `details` as plain text, with no markdown and no link. The live Needs you list reads `workbench.needs.list` for the default scope of the chat. Each other Needs you component reads the row state of its card-time rows from the same read.
- The live list carries the ids `needs-<id>`. Each other Needs you component carries the ids `s<seq>-<id>`, with the entry sequence.
- `workbench--status--get { target?, from?, components? }` answers an `AgentToolResult`. `content` holds identities, states, counts and times, and no name, title, URL, actor, reason or quote. `details` holds the component data that the dashboard renders under the agent name. The dashboard renders each text of `details` as plain text, with no markdown and no link.
- `workbench.daily.open` posts the daily status in the place of the Today card. It reads the user messages of the chat agent sessions of the Daily chat, newest session first, for `from=`.
- It reads the old `day_start` before it writes the new one, and it writes `daily_from`.
- The dashboard calls `workbench.daily.open` again when the Daily view becomes visible after the local day changes.
- The window of `from=` reads `tracking.timeline.list` with `--project`, `--from` and `--depth 2` for the node ends. It filters each span by its own time.
- The handler reads the user messages through `ctx.sessionManager`. A command writes no user message, so `from=last` starts at the last typed message. With no typed message in the session, it starts at the session start.

### Acceptance checks of the status

Run `kanthord serve server` with a real file system, real git and an LLM stub on loopback. Fixture: `kanthord project create --name a` and `kanthord project create --name b`. `kanthord mission get <project a>` gives the mission. `kanthord mission import apply <mission> --file <import> <3 plan files>`. `kanthord mission node override <node 1> --result success --file <reason>`, `kanthord mission node pause <node 2> --file <reason>` and `kanthord mission node block <node 2> --file <reason>`. Call `workbench.daily.open` with `day_start` set to the UTC start of the current day, and send one human message to the Yumi session.

1. Send `/status` to the Yumi session. Pass: the session file holds one new `kanthord.status` entry, and the stub gets 0 requests. `details` lists Today's schedule and Needs you, in this order.
2. In the entry of check 1: Pass: only Needs you names node 2.
3. Send `/status a from=<UTC instant after the pause and before the block>`. Pass: `content` counts 1 node end. `content` holds no node name.
4. Call `workbench.daily.open` with the next `day_start`. Pass: the first new entry is `kanthord.status`. Its `from` equals the time of the last typed message, and its `content` holds `day_start`. A second call with the same `day_start` posts nothing.
5. Call `workbench.daily.open` with the next `day_start` again, with no typed message since check 4. Pass: `from` equals the `day_start` of check 4.
6. Generate a token with `kanthord auth jwt generate second`, and call `workbench.daily.open` with it. Pass: the entry of that human holds no `from`.
7. Restart the server before any user message of a new day, then call `workbench.daily.open` with the same `day_start`. Pass: the new `kanthord.status` entry holds the `from` of the post before the restart.
8. The stub makes the Yumi session call `workbench--status--get` with target `a`. Pass: no `pending_approval`. The tool result `content` holds no node name, and its `details` lists the components of project a. The next stub request holds the tool `content`, and no node name and no inbox text.

Unit tests of the Workbench status module: the component order of each scope, the one-fact rule and the row caps. Also: the failure line and the title grammar with its singular forms. Also: the time source of "new" and the `from=` rule.

## Schedule

Added 2026-12-05 for [Schedule](workbench-service.md#schedule). No part of this section is built.

- The record `workbench_schedule_item` grows per layer:
  - L1: `id` (`schedule_item_<ulid>`), `human`, `kind`, `text` (1 to 500 characters), `due_at` (UTC ms), `source_chat` (a chat identity), `created_at`, `state`, `result: { code, at, place }` and `revision`.
  - L2: `target` (`{ project_id }`, `{ project_id, feature }` or `{ node_id }`), `repeat` (null or a cron pattern in UTC) and `last: { due_at, code, open, at, place }`.
  - L4: `act`, `act_input: { expected_state, expected_attempt, target, reason }`, the identity that L4 rules, and `state` and `attempt` in `result` from the details of `mission.node.state_conflict`.
- Readers: `created_at` serves the card meta line. `result.at` serves the receipts. `result.place` and `last.place` serve the place in the receipts of the other places: a chat identity, `schedule_page` or `needs_you`. `last.open` serves the late badge, Needs you and the open run of a repeat item. `revision` serves the check of `.update`.
- The states are `scheduled`, `open` and `ended` (L1), and `off` (L2). `open` means that the item fired and waits for the human.
- The result codes are `done`, `canceled`, `changed` and `snoozed` (L1), `posted` (L2), and `ran`, `not_run.<engine code>` and `missed` (L4).
- The operations are `workbench.schedule_item.list` with an optional chat filter, `.create`, `.update`, `.cancel`, `.done` and `.snooze` (L1); `.turn_off` and `.turn_on` (L2); `.run_now` (L4).
- `workbench.daily.open { day_start }` posts the daily status once for each `day_start`, then answers. `day_start` is the UTC instant of the start of the local day. The operation stores it in `day_start` of the Daily chat record. The day end is that `day_start` plus 24 h. It reads each held Status target under the identity of the caller.
- One parser of the schedule module serves the command handler and `update`. It reads only the UTC forms `at=<UTC instant>` and `cron "<pattern>"`. A hardened cron library parses each cron pattern and computes each next run. The module holds no cron parser of its own.
- The client converts the local forms of `/schedule` and the `from=<when>` of `/status` before it sends the message. A clock, a date, `+<n>m` and `every ...` become `at=<UTC instant>` or `cron "<UTC pattern>"`. `from=<when>` becomes `from=<UTC instant>`.
- The timer holds one wait for the earliest `due_at` of a `scheduled` item. Each wait lasts at most 24 h, and each write arms the wait again.
- At start, each `scheduled` item with a past `due_at` fires late. A late act moves to `open` with `missed`. A repeat item that missed more than one run posts once, then computes its next run from now.
- A post uses the card post of [Chats](#chats) with `customType` `kanthord.schedule`. `content` holds the kind, the time, the state and the counts. `details` holds the text, the names and the identities.
- `.snooze { id, due_at, place }` takes `due_at` from the client in UTC. The client picks 14:00 of that day when the local time is before 14:00. Else it picks 09:00 of the next day. Both use the local zone of the browser.
- Each write adds 1 to `revision`: create, update, fire, done, snooze, cancel, turn off and turn on.
- `.update { id, expected: { revision }, text?, target?, at? | cron? }` takes the time in the UTC forms of the parser. The client sends `at` or `cron` only when the time changed. The operation writes the item once, sets `result` to `changed` with the place, and posts no entry. An `open` one-off item with a new time moves to `scheduled`.
- `target` is the text of the field. The server resolves it with the `/status` resolver in the scope of `source_chat`.
- The parser refuses an `at=` instant that is not in the future.
- `.update` refuses a `revision` that differs from `expected.revision` with 409 `workbench.schedule_item.changed`.
- `.update` refuses an item in state `ended` and an item of kind act with 409 `workbench.schedule_item.not_editable`. A refusal of the parser or of the resolver answers 400 `workbench.schedule_item.invalid` with the refusal text.

| HTTP  | Code                                      | Condition |
| ----- | ----------------------------------------- | --------- |
| 409   | `workbench.schedule_item.changed`         | The revision of an update differs from the stored revision.            |
| 409   | `workbench.schedule_item.not_editable`    | An update names an ended item or an act.                               |
| 400   | `workbench.schedule_item.invalid`         | The parser or the resolver refuses the text, the target or the time.   |

- `.done`, `.snooze`, `.cancel` and `.update` take `place` from the client.
- `.done` on a repeat run writes `last.code`, `last.at` and `last.place`, and it clears `last.open`. The item stays `scheduled`.
- A fire of a repeat item with `last.open` replaces that run: `last` takes the new run. The old card reads the store and shows "Next run posted".
- Needs you reads each item of `workbench.schedule_item.list` with state `open` or with `last.open`.
- The L3 agent tool `workbench--schedule_item--create` comes from `workbench.schedule_item.create`. It is the only schedule tool of a model. The enablement of the agent holds `schedule_grant` (`true` or `false`, default `false`), and the Workbench builds the tool only when it is `true`. A call runs with no approval. It creates the item for the human of the run and posts a Daily card with `agent_name`, the item and the chat. Each call reads `schedule_grant` again. With `false`, the call creates nothing. The agent reads the refusal "KanthorD refused the call: the schedule grant of <agent> is off." as its tool result. The tool takes `due_at` in UTC. The `content` of each daily status holds the `day_start` of the human, so the model computes the local offset. The Daily card shows the time in the local zone of the browser, so the human can check it.

### Acceptance checks of L1

Run `kanthord serve server` with a real file system and an LLM stub on loopback. Fixture: call `workbench.daily.open` with `day_start` set to the UTC start of the current day. Send one human message with `workbench.session.message` to the Yumi session that `workbench.chat.events` lists.

1. Send `workbench.session.message` with `/schedule at=<UTC instant of now plus 60 s> Call Hoa`. Pass: `workbench.schedule_item.list` answers one `scheduled` item, one `kanthord.schedule` entry exists, and the stub gets 0 requests.
2. Wait 70 s. Pass: the item is `open`, a second entry has `details.state` `open`, its `content` holds no "Call Hoa", and the stub gets 0 requests.
3. Create an item due in 1 min. Stop the server, wait 70 s and start it. Pass: the post holds `details.late: true` and `details.due_at`.
4. With an item that fired before the first open of the day, call `workbench.daily.open`. Pass: the first new entry is the daily status, and its component Today's schedule lists the item. A second call with the same `day_start` posts nothing, and the stub gets 0 requests.
5. Cancel one item. Pass: `/schedule` omits it, and the timer posts nothing at its time.
6. With one item due before the day end and one due after it, call `workbench.daily.open`. Pass: "Next" lists both items, the first with the clock only and the second with its day and clock.
7. Send `/schedule at=<UTC instant of now plus 10 min> Call Hoa`. Call `workbench.schedule_item.update` with `expected.revision` of the list answer, the text "Call Hoa at 10" and `at=<UTC instant of now plus 20 min>`. Pass: the list answers the new text, the new `due_at` and a `revision` 1 higher. `result.code` is `changed`, the Daily file holds no new entry, and the stub gets 0 requests.
8. Call update with the old `expected.revision` and only a new text. Pass: 409 `workbench.schedule_item.changed`, and the item stays the same.
9. Send `/schedule at=<UTC instant of now plus 60 s> Call Hoa`, read its `revision` and wait 70 s. Call update with that `revision`. Pass: 409 `workbench.schedule_item.changed`. Call it with the `revision` of a new list answer and `at=<UTC instant of now plus 10 min>`. Pass: the item is `scheduled` at the new time.
10. Call `.done` with `place: "needs_you"` on the open item of check 2. Pass: the item is `ended`, and `result` holds `done`, the time and `needs_you`.

### Acceptance checks of L3

Run `kanthord serve server` with a real file system and an LLM stub on loopback. Fixture: the Daily session of the checks of L1, and the enablement of `ops@1` with `schedule_grant: true`.

1. The stub makes the Yumi session call `workbench--schedule_item--create`. Pass: no `pending_approval` exists, `workbench.schedule_item.list` answers one item of the human, and one Daily card names `ops@1`.
2. Set `schedule_grant: false` with `agent.enablement.put`. The stub makes the same Yumi session call the tool. Pass: the tool result equals the grant refusal, and the item count stays the same. A new Yumi session holds no `workbench--schedule_item--create`.
3. With the grant, the stub makes the session call `workbench--chat--handoff`. Pass: one `pending_approval` exists, as in check 6 of the calls.

Unit tests of the Workbench schedule module: the `at=` form, the `cron` form in UTC and the one-number minute field. Also: the 30-day refusal, a past `at=`, the 500-character limit and the keyword refusal.

Unit tests of the local grammar of `apps`: the next future instant, the refusals of `25:00` and `+0m`, the date form and the cron shortcuts. Also: the snooze instant and the conversion of a clock and a cron pattern to UTC. Also: the refusal "This pattern has no single UTC pattern. Split it into two items, or pick another hour." for `0 6 1 * *` at UTC+7 and for `0 1,23 * * 1` at UTC+2. Also: the form preview, "Runs <day> <time>." for a one-off and the next 3 runs with the UTC pattern for a repeat, and the refusal "Write the text of the reminder."
