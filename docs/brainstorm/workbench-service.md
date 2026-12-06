---
title: Workbench Service
---

# Workbench Service

## Scope

This document describes the Workbench Service.
It describes the workbench session, the agent session that a human drives.
It describes no mechanism of another service.

## Boundary

- Every action of the Workbench Service comes from a human. It comes at the request of that human, or at a time that the human approved. It also comes through an agent call that the human approved, or through the schedule tool that the human granted. Changed 2026-12-05 for the [schedule](#schedule) and the [agent calls](#agent-calls).
- The Workbench Service is a consumer of the [Agent component](agent.md).
- The Workbench Service owns no worker, no registration and no claim.

## Workbench session

- The chat of the dashboard is the interface of a workbench session. It is no separate entity.
- The Workbench Service owns the [workbench session](workbench-service.vocabulary.md#workbench-session).
- A human drives a workbench session through the chat of the dashboard or through the API.
- The chat renders the text of an assistant message as Markdown. An image in that text shows as its alt text, and the dashboard loads no image. Reason: injected text can put data into an image URL ([Untrusted text](architecture.md#untrusted-text)). The trace pages render model text by the same rule. This is audit item B7. The rule covers images only: a link keeps its target, so one click can still send data.
- The chat shows the input of a tool call and a tool result that is a JSON object or array as indented, colored JSON. Other text stays as it is.
- The chat shows the resource names of a `gateway--healthcheck` result with each segment decoded. Two names that decode to one label stay encoded.
- The chat header copies the pi command that continues the session outside kanthord. That pi uses its own login, its own prompt and its own tools, and a write from both sides forks the session.
- While a run is active and no text streams, the chat shows that the agent works, with the seconds since the run started. The draft stays editable, and Stop takes the place of Send until the run ends.
- Every action of a workbench session comes from a human under the rule of the [boundary](#boundary). A called session acts for the human who sent its `@` call or approved its agent call.
- A human picks one agent of the catalog and starts a workbench session with that agent.
- A workbench session belongs to one agent and to no project.
- One workbench session can act on several projects.
- A workbench session holds its own configuration: `agent_provider`, `model_identifier` and `reasoning_effort`.
- At the start of a workbench session, the dashboard shows the default configuration of the agent. The human confirms it or changes it.
- The human changes the configuration of a workbench session at any time.
- The Agent component validates every configuration of a workbench session as a complete [entry](worker-service.vocabulary.md#entry).
- The working directory of a workbench session is the workbench directory of its agent.
- The session list of an agent lists the sessions that the runtime stores for that workbench directory.
- The session list of the Workbench lists the sessions of every agent.
- The dashboard lists the workbench sessions under Workforce › Workbench, with a filter by agent.
- New Session opens a dialog with a blank Agent field that offers the enabled agents. The quick action of the agent list opens it with its agent.
- The dialog names the agent providers of the enablement and links to the agent page, where a human adds one.
- A [workbench session implementation](workbench-service.impl.md#workbench-session) declares the workbench directory and the list.

## Prompt

- The system prompt of a workbench session composes the [KanthorD prompt](agent.md#prompt-composer) of its agent: `base.md`, the Role of the agent and `workbench.md`. The framing of the Workbench closes it.
- A workbench session reads no Repository prompt, no Binding prompt, no instruction file of the workbench directory and no file of a home directory.
- A workbench session takes no work prompt. Each human message is a message of the session.
- The first message of a session that an agent called is the request of that agent. One KanthorD line before it names the caller and the approval time. That request is external text ([Untrusted text](architecture.md#untrusted-text)).
- The Workbench Service owns `workbench.md`. It states that a human reads every reply.
- `workbench.md` adds the conduct for a human interlocutor, and it revokes no obligation of `base.md` or of the Role.
- The precedence from the highest is the framing, `workbench.md`, the Role and the Standard. A later message governs an earlier one.
- An invalid file of the agent directory refuses the session open with 409 `agent.prompt.template_invalid`. The open uses no shipped text in its place.

## Tools

- A workbench session holds the built-in tools that the declaration of its agent enables.
- It also holds one tool for each `human` operation of the server. The tool invokes the operation under the human identity of the run.
- The owning service authorizes each call.
- A workbench session holds no tool of an operation that carries secret material.
- No workbench session holds the tool of `workbench.session.approve`. Decided 2026-12-05 by Aelita: an agent never decides the approval of another call.
- In a [chat](#chats), the kind of the session limits its tools further ([Agent calls](#agent-calls)).
- No workbench session holds a tool of a `workbench.chat.*`, `workbench.daily.*` or `workbench.schedule_item.*` operation. The Workbench builds the two chat tools for chat sessions only, and `workbench--status--get` for chat agent sessions only. It builds `workbench--schedule_item--create` only for a session of an agent that holds the [schedule grant](workbench-service.vocabulary.md#schedule-grant).
- A tool of a mutation operation runs only after the human approves that call. The tool `workbench--schedule_item--create` runs with no approval under the schedule grant.
- A tool of a read operation and a built-in tool run without an approval.
- A rejected call reaches the agent as a blocked call.

## Operations

- A human sends each message through its own request. The Workbench sends the first message of an agent call.
- A [run](workbench-service.vocabulary.md#run) is the work of the agent on one message.
- A client reads the entries and the state of the active run of a session through a long poll. A workbench session uses no `stream` operation.
- A session holds one run at a time.
- The end of a long poll stops no run.
- A client that misses events reads the completed runs of the session.

## Chats

Ruled 2026-12-05 by Ulrich: Daily, a project chat and a feature chat each hold several agents. Aelita decided the other rules of this section on the same day.

- A [chat](workbench-service.vocabulary.md#chat) is the view of a set of workbench sessions under one chat record. The kinds are Daily, a project chat and a feature chat.
- Each human holds one Daily chat. A project chat belongs to one project. Each project holds one project chat. A feature chat belongs to one [feature](#feature-chats) of one project.
- The chat record holds the project of a project chat and of a feature chat. A workbench session still belongs to no project.
- A chat holds one chat agent session at a time and the sessions of its [calls](#agent-calls).
- The chat agent of Daily is Yumi, `ops@1`. The chat agent of a project chat and of a feature chat is Jeremy, `plan@1` ([Chat agents](agent.md#chat-agents)).
- A fresh context applies to Daily only. It starts a new chat agent session that links the old session as its pi parent session, so the chat keeps each message.
- pi compacts the context of each session by itself. KanthorD sets no compaction value and starts no compaction on a timer.
- Ruled 2026-12-06 by Ulrich: every message comes from an agent. Model output carries the display name of its agent. A card that KanthorD builds from state carries the chat agent as its sender: Yumi in Daily, Jeremy in a project chat and a feature chat. It ends with the footer "From KanthorD state at `<time>`". A status group carries no footer: its sender line holds the time.
- On an agent session page, the called agent is the sender. A result card in Daily reads "Yumi · `<time>` · result from `<agent>`".
- Ruled 2026-12-06 by Ulrich: the UI shows no muted text and no secondary text until Ulrich asks for it. The primary text states each fact alone. A meta line, a hint, a caption or a grey sub-line either merges into the primary text or goes.
- The `content` of a card that enters a session holds only KanthorD text, identities, states, counts and times. Names, quotes and model text go into `details`, which the model never reads.
- Card and receipt text never shows the word "mission", the word "claim" or an operation name. A receipt reads `<Result> · <time>`.
- An approval card shows the act in words, and it renders live from the chat state. A decided card keeps its receipt at its place in the chat.
- Each approval of a chat session is an item of Needs you. A decision in one place closes the item in each place. The other place names where the human decided.
- The header strip shows the chat agent and each called session that works, waits for the human or compacts. Each item opens a popover with the model, the effort, the state and the context size of that session. The popover of a called session links its agent session page.
- The agent session page shows every message and tool step of one called session, each tool step in words. A reply on that page is a message of that session, and its composer takes no command.
- Each page shows one chat or one agent session, and one composer.
- In Daily, `@` also hands a request off to a project chat or a feature chat. Daily keeps a summary of that chat from its state, never its text.
- Decided 2026-12-06 by Aelita: a chat page shows the breadcrumb `<block> › <chat>`. An agent session page shows its [call chain](workbench-service.vocabulary.md#call-chain) as its breadcrumb, and a chat agent is no crumb. One back link returns to the message that opened the page. The anchor is the session file entry id of that message. A message of a closed day returns to the page of that day.
- Decided 2026-12-06 by Aelita, from the timestamp rule of Ulrich: each time has one type, and the type fixes its place. The post time follows the sender name. The state time is in the state footer. The act time ends the receipt. The object time follows its event. A planned time leads its schedule row. A run duration follows its state icon. A since time ends its line. A day shows in a day divider or a page header.
- A title row holds no post, state, act, run or object time. Exceptions: the start of a count window, a date that names the object, and the time of an approval act.
- Each time renders as `<time datetime>` in the local zone of the browser, 24-hour, with no zone text. The format depends on the anchor day, which is the nearest day divider above, else the clock day. The same day shows `HH:MM`, 1 to 6 days before shows `Ddd HH:MM`, and other days show `Ddd D Mon HH:MM`. A year shows only for another year. An `aria-label` uses the full form.
- The UI shows no `Today`, `yesterday` or relative age before a clock. A duration reads `1m 40s`, never `M:SS`.
- Decided 2026-12-06 by Aelita, from the new block request of Ulrich: a Rail block is one project. "New block" opens the setup on the page of the new project chat. Jeremy sends each setup card with no model turn. The human answers each step in its card, and the composer stays off until Create.
- The setup asks for the project name, the repository bindings and the worker bindings. Both binding steps can be skipped. The steps before Create only read.
- Create runs `project.create`, then `project.bindingSet.write`, then `workbench.chat.open`. A failed write keeps the project. A retry skips `project.create` and writes at the version that it read last.
- A project with no project chat shows the Rail row "Finish setup", which opens the setup again. The setup cards live only on the page; no store holds them.
- A feature chat starts only with `/plan` in Daily. The first setup card links to it.
- Decided 2026-12-06 by Aelita, from the K1 to K4 passes of the preview: an act that removes its button moves the focus to its receipt. A closed form returns the focus to its Edit button, unless the focus is already elsewhere. The Edit button hides while its form is open. A schedule card says "Cancel the reminder", and its receipt reads "Canceled · `<time>`".

## Agent calls

Ruled 2026-12-05 by Ulrich: in each chat, the human or an agent calls another agent. Aelita decided the other rules of this section on the same day.

- A [call](workbench-service.vocabulary.md#call) starts one new workbench session of the target agent with one request.
- The human calls with `@`. An agent calls through the chat tool `workbench--chat--handoff`.
- The call of an agent waits for a human approval. The approval card shows the target, the request in quotes and each attachment.
- A called session runs under the human identity of the human who approved the call. A `@` call runs under the human who sent it.
- An attachment names a KanthorD record: a node, its criterion, a feature or an inbox item. It never names a transcript or a session.
- A called agent reads each attachment with its own read tools. It never reads the transcript of its caller or of the chat.
- A session cannot call an agent that has a session in its [call chain](workbench-service.vocabulary.md#call-chain). A refused call shows no approval card, and the caller reads the refusal as its tool result.
- The call targets are the enabled agents that a workbench session opens, less the chat agents. `swe@1` is no call target until audit item B1 and [L3-D38](agent-worker-v3/L3-agent.md#decisions) land.
- The result of a call posts to the caller and to the chat. Its `content` holds the agent, the session identity, the end state and the time. Its `details` holds the result text.
- A caller reads the result text only through the chat tool `workbench--chat--result`, and only for a session that it called. The chat agent also reads the result of a `@` call of its chat.
- A result starts no run. The human continues the caller from the composer, or a called session from its agent session page.
- A stop of one session stops no other session. A called session keeps its run when its caller stops.
- A chat agent session holds `workbench.session.list`, the two chat tools, `workbench--status--get` and, with the schedule grant, `workbench--schedule_item--create`. It holds no other `workbench.*` tool. A called session holds no `workbench.*` tool except the two chat tools and, with the schedule grant, `workbench--schedule_item--create`.
- No chat session holds a tool of `workbench.session.create`, `workbench.session.message`, `workbench.session.abort` or `workbench.session.configure`.
- A chat tool takes the chat and the caller from its session, never from the model input.

## Feature chats

Ruled 2026-12-05 by Ulrich, items B1 and B2 of the review of the slash commands. Aelita decided the `/plan` rules on the same day.

- The UI names the engine project and its one mission "project". A feature is one feature chat and its node set in the mission of one project.
- The feature key is the plan file name prefix `<feature-slug>--`. A node belongs to the feature of its prefix, and a node with no known prefix shows in "Other nodes" of its project.
- The chat record of a feature chat holds the project, the slug and the display name.
- Apply builds the import from the `mission.export` of the project. It replaces the entries with the prefix of the feature by the draft and keeps each other entry.
- Apply previews that import at the `mission_version` of the export. The card names each create, update and retirement.
- Apply is off when a change names a node outside the prefix of the feature.
- A version conflict or a retirement mismatch reads the export again and previews again.
- A follow-up node keeps the prefix of its terminal node ([The follow-up proposal](mission-service.impl.md#the-follow-up-proposal)).
- `/plan <project> <request>` works in Daily only. It creates the chat record and a session of Jeremy, and it sends the request as the first message.
- The project of `/plan` is the longest display name or slug that starts the arguments at a word boundary, with case ignored.
- The name drops "a", "an" and "the". It ends before the first "from", "for", "to", "on", "in", "with", "as", "by" or "and" after its first word. It keeps at most 3 words.
- The slug is the name in lower case, with each run of other characters as one hyphen.
- `/plan` refuses a slug that a feature chat of the project holds, or that the prefix of a node that is not retired holds.
- `/plan` attaches nothing. Jeremy asks for each resource that the request names.

## Commands

Ruled 2026-12-05 by Ulrich: `/since` merges into `/status`, and `/remind` becomes `/schedule`. Aelita decided the other rules of this section on the same day.

- A command runs with no model turn. It gives an exact answer from engine reads, or it does one exact chat act.
- A question that needs judgment stays plain text. An engine act stays a button or an approved tool call.
- Each command is a pi extension command. An unknown command gets a notice and never reaches the model.
- The handler calls human read operations under the identity of the human. Its card enters the session with no model turn.
- The menu lists only the commands that work. The dashboard sends no command while a run of its session is active.
- The commands are `/status [target] [from=<when>]`, `/plan <project> <request>` and `/schedule [<when> <what>]`.
- `/status` works in each chat, and only its scope differs. In Daily, the scope is every project.
- In a project chat, the default target of `/status` is the project of the chat. In a feature chat, it is the feature of the chat.
- A target outside the scope of the chat answers that it is outside, and it names Daily.
- `/status` resolves its target in this order: project display name or slug, feature name, plan file name, node name, node identity.
- The first level with a match wins. Two matches inside that level post the choice card. A plan file name or a node identity reaches a node whose name equals a project or feature name.
- A feature identity `<project slug>/<feature slug>` resolves as a feature name.
- `/status` answers with the [status components](#status) of its scope. `from=` sets the window of the title counts.
- `from=` goes last. The client resolves `<when>` in the local zone of the browser to the most recent past instant. It sends `from=<UTC instant>` in the command text. `from=last` names the last message that the human typed in the chat.
- A change count counts distinct nodes. A node end is a move to `Completed`, `Discarded`, `Blocked`, `Paused`, `External.Requested` or `External.Failed` inside the window.
- A decision shows its act, its node and its reason. The card shows at most 10 decisions and points to the diary for earlier days.
- A cooldown line shows only when every chain entry of an agent that a worker binding of the project names cools.
- KanthorD offers no `/needs`, `/report`, `/compact`, `/clear` or `/new`, and no command that acts on a node.

## Status

Ruled 2026-12-05 by Ulrich: the daily status is the components of `/status`, and KanthorD runs `/status` at the start of each day. A target limits the answer to the components of its scope. Ulrich also ruled the same day: an agent can answer with status components, and an open schedule item counts in Needs you. Aelita decided the other rules of this section.

- A [status component](workbench-service.vocabulary.md#status-component) answers one question about one scope from engine reads.
- One `/status` answer is one KanthorD card, the status group. It holds one title and the components of its scope.
- The scopes are all projects of the human, one project, one feature and one node.
- The components are Today's schedule, Needs you, Node states and Node, in this order.
- Ruled 2026-12-06 by Ulrich: the components Why work waits, Changes since, Running now and Projects are removed. Ulrich designs them again later.

| Component | All projects | Project | Feature | Node |
| --- | --- | --- | --- | --- |
| Today's schedule | yes | no | no | no |
| Needs you | yes | yes | yes | in Node |
| Node states | no | yes | yes | no |
| Node | no | no | no | yes |

Today's schedule shows from L1 of the schedule.

- Ruled 2026-12-06 by Ulrich, from a teammate design: the title is the first line of the group, and it holds counts only. With `from=`, it reads "`<n>` need you (`<k>` new) · `<m>` run now · `<c>` completed since `<time>`". With no `from=`, it ends with "`<c>` of `<t>` completed". A node scope title names the node and its state. A group whose scope is not the default scope of the chat starts its title with the scope. The title holds the counts of the card time. The components of an agent answer get no title.
- An item is new when its own time is at or after `from`. An item with no time source counts as not new.
- Needs you of a project holds the approvals of the project chat and of each feature chat of the project.
- One fact shows in one component. A node in Needs you shows only in Needs you, or in Node for a node scope.
- An open schedule item shows as a Needs you row with its acts. Today's schedule lists it as one line with "in Needs you" and no act.
- Needs you shows at most 10 rows. Today's schedule shows at most 5 rows per section.
- Node states shows each node.
- Decided 2026-12-06 by Aelita: each cell of Node states is a button, and the grid is one tab stop. A mouse hover of 500 ms opens the node peek, and it closes 200 ms after the pointer leaves. A click, Enter or Space opens the peek and pins it. A second click closes it. Arrow keys, Home and End move the focus between cells. Escape closes the peek and returns the focus to its cell.
- The peek shows the state icon, the intent, the feature, the attempt, the direct dependencies and the repositories of one node, at the card time. One link reads "Open in `<feature>`" and opens the feature chat. In the feature chat of the node, the peek shows no link.
- Ruled 2026-12-06 by Ulrich: each component of a status group shows as its own block, and each component expands and collapses. The human sees that some components are absent because of the scope.
- A status group shows no scope line. A component that the scope leaves out does not show.
- Each component heading holds a button that expands or collapses the component. The heading and its count stay visible. Ruled 2026-12-06 by Ulrich: all components start collapsed, and each title is short: "Schedule · `<n>`", "Needs you · `<n>`", "Nodes · `<total>`" and "Node · `<name>`". A scope link or the Needs you pill expands a collapsed component.
- An empty component shows one line under its heading. A component that fails to load shows "KanthorD could not read `<component>`: `<code>`." The other components still show.
- A status card is a snapshot with its time. A newer `/status` does not change an older card.
- Decided 2026-12-06 by Aelita: the live Needs you list is the Needs you component of the latest status group of the default scope. The default scope of a chat is all projects in Daily, the project in a project chat and the feature in a feature chat. The list reads the live store. When the live count differs from the title count, the heading reads "Needs you · `<n>` now".
- Each other Needs you component renders its card-time rows from `details`, with the live state and the receipt of each row. A row acts while its item is open.
- A status group holds no footer and no Status now. For a newer status, the human types `/status`.
- A fired Status schedule item posts the status group of its target at once. Its sender line reads "`<chat agent>` · `<time>`".
- A chat agent can answer with status components through `workbench--status--get`. The components show under the agent name, with the footer "From KanthorD state at `<time>`".
- The default scope of `workbench--status--get` is the scope of the chat, and a target outside it gets the outside answer. It is a read, so it runs with no approval.
- The model writes no number into a component. The tool result `content` follows the card rule of [Chats](#chats).

### Daily status

- At the first open of Daily on each local day, KanthorD posts the [daily status](workbench-service.vocabulary.md#daily-status) before each other card. It is the status group of all projects.
- Its `from=` is the last message that the human typed in Daily. When that message is older than the previous `day_start`, `from=` is the previous `day_start`.
- With no previous `day_start`, the daily status has no `from=`.
- The daily status shows no command bubble. Its sender line reads "Yumi · `<time>`".
- The daily status reads under the identity of the human who opens Daily.
- Decided 2026-12-06 by Aelita: Today's schedule, the [Today card](#today-card), is the first component, under the title. The title sums up the components below it.
- A typed `/status` in Daily has the same order.
- A Status item that fired before the open posts its status group after the daily status. Its Today's schedule row reads "posted below".
- A past day shows each status group with its title and its components, each collapsed.

## Schedule

Ruled 2026-12-05 by Ulrich: one schedule capability with three surfaces, the slash command, the agent tool and the MCP tool. Ulrich also ruled the Schedule page, the chat scope, the cron repeat and the separate Ongoing and Completed lists. Aelita decided the other rules of this section on the same day.

- The Workbench Service owns the [schedule item](workbench-service.vocabulary.md#schedule-item). Each item belongs to one human.
- The three surfaces are the command `/schedule`, the agent tool `workbench--schedule_item--create` and an MCP tool.
- A human creates an item in a chat with `/schedule`. An agent creates an item with the agent tool, only when it holds the schedule grant. At L5, a human approval of a proposal in Daily also creates an item. The Schedule page creates no item.
- Ruled 2026-12-05 by Ulrich: a human grants the agent tool to an agent once, as a standing permission grant ([schedule grant](workbench-service.vocabulary.md#schedule-grant)).
- Decided 2026-12-05 by Aelita: the grant is the field `schedule_grant` on the enablement of the agent. An enablement is global to the server, so the grant applies to the runs of each human. Each authenticated human holds the same authority today, so no per-human grant exists.
- Each call of an agent that holds the grant creates the item at once, with no approval for each call. The item belongs to the human of the run.
- A Daily card shows each item that an agent creates, with the agent name, the item and the chat. An agent with no grant holds no schedule tool.
- The grant covers the agent tool only. It covers no L4 timed act and no L5 proposal.
- An item that a project chat or a feature chat creates carries that chat. That chat lists only its own items, and each card of the item links to it.
- Daily lists every item of the human. Each post of an item goes to the newest Daily session of that human.
- The store is the truth. A session entry is a display copy, and the lists, the Today card and the Schedule page read the store.
- The layers are L1 Reminder and the Today card, L2 Status and repeat, L3 the agent tool, L4 timed acts, L5 the MCP tool. The build order is L1, L2, L3.
- L4 holds the pause and the resume of a project and of a node. L4 starts after Ulrich rules the identity that runs a timed act.
- L5 waits for an MCP server of KanthorD ([The MCP surface](#the-mcp-surface)).
- Ruled 2026-12-05 by Ulrich: each client sends instants in UTC, and the server computes only in UTC. The client converts each local input before it sends the command.
- The client resolves a one-shot `<when>` in the local zone of the browser to the next future instant. A bare clock earlier than now means tomorrow, and a day with no clock means 09:00.
- A one-shot item is at most 30 days ahead.
- A repeat item holds a cron pattern of 5 standard fields in UTC. The human types `/schedule cron "<m> <h> <dom> <mon> <dow>" <what>` in local time, and the client converts the pattern to UTC.
- Decided 2026-12-05 by Aelita: one item holds one UTC cron pattern. When no single UTC pattern expresses the local pattern, the client refuses it with "This pattern has no single UTC pattern. Split it into two items, or pick another hour." Two cases need it. A day of month that the offset moves across a month end, or a restricted month that the offset moves across midnight, is the first. An hour list or weekday set that needs two patterns is the second.
- The forms `every day`, `every weekday` and `every <day>`, each with an optional clock, compile to the same cron pattern.
- The minute field takes one number, so an item runs at most once an hour. A node act never repeats.
- A card of a repeat item shows the pattern and its reading. Its confirm card shows the next 3 runs.
- A repeat item keeps its UTC pattern, so at a daylight saving change it moves one hour in local time. A one-shot item is one UTC instant.
- Before the first open of Daily on a day, a fired Status does not post. It waits for the daily status.
- A held Status reads its target at that open, under the identity of the human who opens Daily. A Status stores no identity.
- An item that falls due while KanthorD is stopped posts at the next start with a late mark. A late act does not run.
- A node act needs a nonblank reason. KanthorD never retries an act.
- In a project chat, `status` with no target means the project of the chat. In a feature chat, it means the feature of the chat. An act names its target.
- Decided 2026-12-05 by Aelita, from the requests of Ulrich of the same day: a human edits an item in one form.

### Today card

- The Today card is the component Today's schedule of the [daily status](#daily-status). It shows in each status group of all projects.
- Decided 2026-12-06 by Ulrich: the card has two sections, "Passed" and "Next", in this order. No other separator.
- "Passed" lists each item that fired and was held since the last Daily open, also from earlier days that the human did not open, and each open item of an earlier day. Oldest first. Each row ends with its status.
- "Next" lists each scheduled item that is still to come: the rest of today, then later days. Oldest first. A row of today shows the clock only. A row of a later day shows the day and the clock.
- Each section shows at most 5 rows, then "and N more · /schedule". The title count is the sum of all items of both sections. A section with no row is omitted.
- Decided 2026-12-05 by Aelita: the Workbench keeps the latest `day_start` of the human in the Daily chat record. The local day ends at that `day_start` plus 24 hours. Today ends there, and KanthorD writes the diary summary of the day there.
- On a day that a daylight saving change makes 23 or 25 hours long, the day end moves by one hour.
- Decided 2026-12-06 by Aelita: `day_start` decides the sections of the card. Local midnight decides the format of a row: a Next row after midnight and before the day end shows its day and clock.
- A held item of an earlier day shows in "Passed" with its day.
- The component shows every day. With no item in either section, it tells how to add one.

### Edit

- Edit opens one form in place of the card or the row. Each surface of an item uses the same form. The surfaces are the Schedule page row, the set card, the agent card, the row of the `/schedule` list and the Needs you row of a due item.
- The form takes no command and sends no message to an agent.
- A Reminder edits its text and its time. A Status edits its target and its time. The kind and the chat never change. An act has no Edit.
- The time field takes the local forms of `/schedule`. The client converts the time to UTC, as for `/schedule`. The client sends the time only when the human changed it.
- The form shows the next run. For a repeat item, it shows the next 3 runs and the UTC pattern.
- The form refuses with the texts of `/schedule`. It sends nothing until each field is valid.
- Save writes the item once and shows "Changed · <time>". Each other place of the item names the place of the edit.
- A one-off item that is open and gets a new time closes its open run as "Changed to <day> <time>". The open run of a repeat item stays open.
- The human who owns the item edits it. No agent edits an item, also with the schedule grant.
- KanthorD refuses an edit when another write changed the item after the form opened. The human checks the values and saves again.

### Due item

- Ruled 2026-12-06 by Ulrich: a Reminder posts no card. At its due time, it becomes a live Needs you row and waits for the human. Its line in Today's schedule reads "`<time>` · Reminder · `<text>` · due · in Needs you".
- At its due time, a Status posts the status group of its scope and waits for no human. An act runs with no approval at that time, because the human confirmed it at create.
- An act that did not run, or that a stop of KanthorD made late, waits for the human.
- Ruled 2026-12-05 by Ulrich: each item that waits for the human is an item of Needs you. It also shows in "Open" of the Schedule page and of the list of its chat.
- The Needs you row of a due Reminder, a one-off or a repeat run, offers Done, Snooze and Edit. Snooze picks 14:00 of that day before 14:00, else 09:00 of the next day.
- An item that waits stays open until the human decides. It carries to the next day with its source day.
- Decided 2026-12-06 by Aelita: an item holds at most one open run. A new run of a repeat item replaces the open run, and the old row shows "Next run posted · <day> <time>".
- Decided 2026-12-06 by Aelita: a Daily Reminder has no project, so it shows under the project filter All only. An act shows under the project of its target.
- A decision in one place closes the item in each place. The other places name where the human decided.
- Done ends the item with the result Done. The Completed list keeps the cause of the fire.
- KanthorD sends no browser notification.

### Schedule page

- A pre-built page manages every schedule item of the human.
- Two tabs hold two separate lists: "Ongoing · <n>" and "Completed · <n>". "Ongoing" is the default tab.
- "Ongoing" groups its items as "Open", "Today", "Next 7 days" and "Later".
- A repeat item with an open run shows in "Open". A turned-off item shows in "Later".
- A row of an open item offers the acts of its Needs you row. Edit opens the form in the row.
- "Completed" lists each item that ended in the last 7 days, with its result. An older item leaves the page.
- A chat filter above the tabs applies to both lists. Each tab count follows the filter.
- Each Daily card of an item links to the page. Each item of a project chat or a feature chat links to its chat.

### The MCP surface

Ruled 2026-12-05 by Ulrich: L5 follows the KanthorD MCP design, and it waits until KanthorD has an MCP server. It accepts no credential, because KanthorD runs only on a private network and a VPN.

- The surface follows the [MCP server](worker-service.impl.md#mcp-server) rules for the transport. The session rule waits for L5, because it binds a session to a client identity.
- It holds one tool, `schedule_propose`. It holds no read of the schedule.
- A proposal fires nothing and runs nothing. It waits in Needs you of each human. A human approval in Daily creates the item.
- The human who approves becomes the owner and the actor of the item.
- A proposal with no decision before its due time ends.
- The request text, the note and the client name are external text. Each one holds at most 500 characters, loses each format character and shows in quotes.
- At most 20 proposals wait at one time, for all callers together.
- Before L5 starts, Ulrich confirms the [Gateway exception](gateway-service.md#the-schedule-mcp-exception) again. The path beside `/api/worker/mcp` and the rule "the one MCP server of the server" stay open until then.
