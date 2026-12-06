# Proposal: status components, the scope of `/status` and the daily status

## Changes 2026-12-06

Ulrich rulings, applied to the boards. This note overrides each earlier section of this file where they differ.

- Every component starts collapsed, in each status group and each agent answer, on each board. The heading button expands it.
- Titles are short and hold the count: Schedule · n, Needs you · n, Nodes · t, Node · name. The live Needs you title has no "now" suffix. The headline keeps the card-time count.
- The scope line and the "Not in this scope" line use the short names with no count.
- A page load with the hash `#needs-<id>` or `#needs-you` expands Needs you. `#needs-<id>` also opens the row. The Needs you pill and each scope link expand their target.
- A collapsed Needs you keeps one empty anchor for each row. The ids `needs-you`, `needs-<id>` and `s<seq>-<id>` stay reachable.
- The components Why work waits, Changes since, Running now and Projects are removed from each status group, agent answer, board and the Components catalog. The remaining components are Schedule, Needs you, Nodes and Node.
- `from=` adds the sentence "Since <time>: …" to the headline and adds no component. The headline keeps its run count.
- A failed Nodes read shows the title "Nodes · not read". The partial scenario fails Nodes, because Running now no longer exists.
- Node keeps its own lines: badge, repository, attempt, "Waits on it" and "Waits because". Node has no closable second panel, because Changes was its only entry.
- The Schedule line of a due Reminder reads "<time> · Reminder · <text> · due · in Needs you".
- Sender rule (Ulrich, 2026-12-06): every message comes from an agent. Yumi sends in Daily, Jeremy in a project or feature chat, and the called agent on its session page. No sender reads KanthorD. A card built from KanthorD state carries the footer "From KanthorD state at <time>". The "No model turn" line is removed.

Revision 2, 2026-12-06. It applies the Opus review `review/status-components-review.md` (B1-B6 and each action:YES suggestion) and the Ulrich rulings of 2026-12-05/06 listed below.

Owner request (Ulrich, 2026-12-05): the daily routine status is the components of `/status`. KanthorD runs `/status` at the start of each day. A target gives a scope, and the answer holds only the components of that scope.

Owner rulings for this revision:
- R1: Rule 2 stays. An agent can also answer with status components under its own name.
- R2: The engine and `apps` build go into HANDOFF on PR #492 (G.4).
- R3: An open schedule item counts in Needs you.

Sources: boards in `scripts/ui-preview/kd-ui/project/` (read 2026-12-06). Brainstorm: `the repository root .dev/handoff-ui-preview-2/docs/brainstorm/` (PR #492, `b1f2c803`). CLI pages: `the repository root engine/docs/cli/`. pi: `@earendil-works/pi-agent-core` 1.1.0, `dist/types.d.ts:370-374`.

Not in this proposal: chat navigation (lens designer), the schedule form and the due call to action (schedule designer), the daily report (removed by Ulrich), the canvas layout (live layout stays).

## Decision summary

- One `/status` answer is one KanthorD card, the **status group**: one headline line and the **status components** of its scope, in one fixed order.
- The scopes are all projects, one project, one feature and one node. The chat gives the default scope. A target narrows it.
- `from=<when>` adds the component Changes since `<time>` to the full group. This reverses the Aelita rule "With `from=`, it shows what changed since that time" (`workbench-service.md:151`).
- At the first open of Daily on each local day, KanthorD posts the **daily status**: the status group of all projects with `from=` set. It replaces the 07:00 summary, the stat tiles and the separate Today card post. Decided 2026-12-06 by Aelita: in the daily status, Today's schedule comes first, above the headline. The headline sums up the components below it.
- A fired Status schedule item posts the status group of its target at once. There is no [Show status] step.
- An open schedule item is a Needs you row with its acts. Today's schedule lists it as one line "in Needs you".
- An agent can answer with status components under its own name. The numbers come from the same status module through the chat tool `workbench--status--get`. The model writes no number into a component.
- One fact shows in one component. A status card is a snapshot with its time, except its Needs you component (decided 2026-12-06 by Aelita, schedule review B12). Status now posts a new group.

## A. Component catalog

The order of this table is the order in a group. L1 = first build of the status. "Schedule L1" = ships with L1 of the schedule. L2 = after L1 of the status passes its checks.

| # | Component (visible heading) | Purpose | Engine reads (CLI page) | Fields | Empty state | Size rule | Layer |
|---|---|---|---|---|---|---|---|
| 1 | Today's schedule | The schedule items of today. It is the Today card. | `workbench.schedule_item.list` (`workbench-service.impl.md` Schedule; planned, no CLI page). | Rows follow the schedule design (D2). An open item is one line "<time> · <kind> · <subject> · in Needs you" with no act. A held or fired Status item is one line "<time> · Status · <target> · posted below" with no counts. | Existing rule: "A day with no item names the next item, or how to add one." | At most 5 rows per section, then a link to the Schedule page. | Schedule L1 |
| 2 | Needs you · `<N>` | Each item that waits for the human, in the scope. | `mission.node.list` with `--state Blocked`, `Paused`, `External.Requested` (`mission.md` row 3); `mission.externalAction.list` (row 42); `mission.proposal.list` (row 56); `mission.followup.list` (row 66); `mission.finding.undecided.list` (row 60); `mission.inbox_item.list` (row 68); `pending_approval` of `workbench.chat.events`; the `open` items of `workbench.schedule_item.list`. Gaps in HANDOFF: gate-file landing and KanthorD merge stopped, mention flag (Mission Service, `HANDOFF.md:84`, `:85`); PR-not-merged reason (Intake Service, `:111`); alert episodes (Footprint, `:356`, waits for a ruling). | Row: badge (state and cause), title, project (and feature), "Holds <name> +n", "since <day>" when older than today. A row expands to its facts and acts (rule 14). The project filter (all projects only) shows a count in each option: "Acme Platform · 9". | "Nothing needs you." | Rule 14 order. At most 10 rows (rows, not items), then "and `<n>` more" with Show all, which expands in place. | L1 |
| 3 | Why work waits | Causes that stop work with no human item. | `paused_at` of `project.get` (`project.md` row 3); `scheduler.queue.list` (`scheduler.md`); `agent.cooldown.list` and `agent.get` (`agent.md`); `project binding list` and `project agent list` (`project.md` rows 5, 10); `worker.instance.list` (`connection`, `worker.md`). Gap in HANDOFF (Scheduler and delivery, `HANDOFF.md:97`): no read joins queued work to a live instance. | One line per cause: "<Project> paused since <time>. No new work starts." · "<Project> · every model of `swe@1` is on cooldown. The first returns at <time>." · "No worker instance is connected. No node starts." (only with 0 connected) · "<Project or Feature> · <n> nodes wait in the queue." (a feature scope names the feature) · one gap line "KanthorD cannot tell yet which instance can run a queued node." Acts: Pause or Resume <project>, Clear cooldown (existing rulings). | "Nothing holds work." | Cause order: paused, cooling, no instance, queue. At most 10 lines, then "and `<n>` more projects wait". It names no blocked or paused node. | L1 |
| 4 | Changes since `<time>` | What ended and what the humans decided in the window. Only with `from=`. | `tracking.timeline.list --project --from --depth 2`; `tracking.trace.list`; `tracking.text.get <root_span_id>:reason` (`tracking.md`). Gaps in HANDOFF: decision labels (Mission Service, `:87`); diary store (Workbench, `:196`). | "By project" lines when more than 1 project: "<Project> · <n> nodes ended · <m> completed". Decisions: time, node, act, reason. Ended rows ("Fri 16:40 · Blocked") only for a node scope. | "Nothing ended and no decision since `<time>`." | A change count counts distinct nodes. At most 10 project lines, then "and `<n>` more projects". At most 10 decisions, newest kept, then "and `<n>` earlier decisions in the diary". | L1 |
| 5 | Running now · `<n>` | Each node that an execution runs now. | `scheduler.execution.list` (`scheduler.md`): pages until `created_at` is older than the longest claim deadline, and keeps `claim_state` `running`. The instance name comes from the claimant record. | "<Node> · <instance>", grouped by project for all projects. No phase and no bar. | "No execution runs now." | At most 10 rows, then "and `<n>` more". Order: project in Rail order, then oldest start first. | L1 |
| 6 | Projects · `<n>` | One line per project. All projects only. | `project.list`, `project.get`, `mission.get`, `mission.node.list`. | "<Project> · <c> of <t> completed". No run count (Running now owns it) and no need count (Needs you owns it). | "No project yet." | One row per project with open work, in Rail order. The rest join one line: "No open work: <at most 5 names> +n". | L1 |
| 7 | Node states · `<t>` nodes | The node set of a project or a feature (rule 14). | `mission.node.list`; the feature is the plan file name prefix `<feature-slug>--`. | State bar, legend with counts, one cell per node in plan order, By state and By repository views. No inner running list. | "<Scope> · no nodes yet." A draft feature: "<Feature> · no nodes yet. The draft is in Plan · <Feature>." with the link. | One cell per node for any size. The cell grid is one image with one label. | L1 |
| 8 | Node · `<name>` | One node. Node scope only. | `mission.node.get`, `mission.edge.list --node` (`mission.md` rows 4, 9), `scheduler.queue.list`, `scheduler.execution.list --node --attempt`. | Badge, repository, attempt, queue place, "The node runs on <instance>.", "Waits on it: …", "Waits because: <the line of Why work waits that applies to this node>". When the node is in Needs you, its Needs you row with facts and acts shows here. | Not empty: a node target always resolves. | One node. | L1 |
| 9 | Cost since `<time>` | Model cost of the window. Only with `from=`. | `tracking.analytics.cost --group-by project_id --bucket none --from --to` (`tracking.md`). No budget record exists. | "$<cost> · <turns> turns", per project for all projects. | "No model turn since `<time>`." | A window over 31 days shows "Cost covers at most 31 days. Use a later from=." | L2 |

Not a component:
- Agent sessions: the header strip shows each session that works, waits or compacts. Each agent approval is a Needs you row.
- Server health (footprint alerts): it waits for the SG-Q14 ruling (`HANDOFF.md:356`). If Ulrich puts it into Needs you, it is a Needs you row.
- A worker or agent scope: capacity is a line of Why work waits. The Team chat owns the instance detail.

## B. Scope model

Levels: all projects of the human, one project, one feature, one node.

Grammar:
- `/status` gives the default scope of the chat.
- `/status <project>` takes a display name or a slug.
- `/status <feature>` takes a feature name, or the feature identity `<project slug>/<feature slug>`.
- `/status <node>` takes a node name, a plan file name or a node identity.
- `from=<when>` goes last on each form.
- The first level with a match wins, in the order of `workbench-service.md:150`. Two matches inside that level post the choice card. A plan file name or a node identity reaches a node whose name equals a project or feature name.
- No keyword such as `node`, because a keyword can collide with a name. No `<project> › <name>` qualifier in L1.

Default scope by chat: Daily = all projects. A project chat = its project. A feature chat = its feature. A target outside the chat scope gets the existing outside answer.

Matrix:

| Component | All projects (Daily) | Project | Feature | Node |
|---|---|---|---|---|
| Today's schedule | yes (Schedule L1) | no | no | no |
| Needs you | yes | yes, with the approvals of the project chat and of each feature chat of the project | yes: nodes of the prefix, approvals of the feature chat, inbox items whose `linked_node_ids` hold a feature node, open schedule items of the feature chat | no: the row shows in Node |
| Why work waits | yes, per project | yes | yes (feature queue; the project pause applies) | no: "Waits because" shows in Node |
| Changes since | with `from=` | with `from=` | with `from=` | with `from=`, ends listed |
| Running now | yes, by project | yes | yes | no: shows in Node |
| Projects | yes | no | no | no |
| Node states | no | yes | yes | no |
| Node | no | no | no | yes |
| Cost since (L2) | with `from=` | with `from=` | with `from=` | with `from=` |

Scope line: each status group names its scope and its components. The line "Not in this scope" lists the matrix components that the scope leaves out. A node scope lists only Today's schedule, Projects and Node states, because Node shows Needs you, Why work waits and Running now.

Headline grammar (one `p`, counts only):
- With `from=`, first: "Since `<time>`: `<n>` nodes ended and `<m>` completed." ("1 node ended and 0 completed.")
- Then the Needs you count: "Nothing needs you." · "1 item needs you." · "1 item needs you, and it is new." · "`<N>` items need you." · "`<N>` items need you, 1 of them new." · "`<N>` items need you, `<k>` of them new." · "`<N>` items need you, all new."
- Then "`<r>` run now." ("1 runs now.").
- With no `from=`, for a project, a feature or all projects, last: "`<c>` of `<t>` nodes are completed."
- Node scope: "`<Node>` is `<State>`." plus " It needs you." when it is in Needs you.

New item: its own time is at or after `from`. Time source per kind: a block, `Outcome.created_at` of `blocked_context.outcome`; `External.Requested`, `Evidence.created_at` of the request; a pause by a limit, `ended_at` of the execution of `paused_context.last_stop`; a pause by a human, the act trace of `tracking.trace.list`; a proposal and a follow-up, `Proposal.created_at`; a finding, `created_at` of its assessment; an inbox item, `occurred_at`; an open schedule item, its `due_at`. An item with no time source counts as not new.

## C. The daily status

- When: the first `workbench.daily.open` with a new `day_start`. The post comes before each other card.
- Scope: all projects.
- `from=`: the last message that the human typed in Daily. The handler reads the user messages of the chat agent sessions of the Daily chat (`workbench_chat_session`), newest session first. When that message is older than the previous `day_start`, or no typed message exists, `from=` is the previous `day_start`. With no previous `day_start`, the group has no `from=` and no Changes.
- The Daily chat record keeps `daily_from`: the `from` of the daily status of the current `day_start`. A re-post after a restart reads `daily_from`, not the new `day_start`.
- Thread: one KanthorD card group, no command bubble. Sender line "KanthorD · 08:05 · daily status". Footer "No model turn · read from KanthorD". The start time shows in the headline and in the heading of Changes only.
- `content` of the daily status also holds the `day_start` of the human, so the model computes the local offset for `workbench--schedule_item--create`.
- Identity: the reads run under the human who opens Daily.
- Order, decided 2026-12-06 by Aelita (follows the ruling "Daily's first message of each day shows today's schedule first" literally): Today's schedule, then the headline, then the other components. The headline sums up the components below it. A typed `/status` in Daily keeps the headline first, then Today's schedule as its first component (review S1).
- A Status item that fired before the open posts its own status group after the daily status. A Status item that fires later posts its group at once. Sender "KanthorD · <time> · scheduled status · <target>". Its Today's schedule row reads "posted below".
- Snapshot, decided 2026-12-06 by Aelita (schedule review B12): the card stores its data, and a newer `/status` never rewrites it. The headline keeps the counts of the card time (16 at 08:05 on Main).
- Live Needs you, decided 2026-12-06 by Aelita (review B9): The live Needs you list is the Needs you component of the latest status group whose scope is the default scope of the chat: all projects in Daily, the project in a project chat, the feature in a feature chat. Its rows and its count follow the store (17 at 09:12 on Main, with the `sr1` row). A group of another scope, a node group and an agent answer do not change which list is live.
- When the live count differs from the headline count, the heading reads "Needs you · 17 now".
- Each other Needs you component renders its card-time rows from `details`, with the live state and receipt of each row. Its heading keeps the card-time count.
- A decided row stays in place with its receipt "<Result> · <time>" and where it was decided (rule 15). In the live list, the count drops at once. A row acts while its item is open.
- Ids, decided 2026-12-06 by Aelita (reviews B7, B9, S33): the rows of the live list carry the ids `needs-<id>`, and its `h3` carries `needs-you`. Each other Needs you component uses the ids `s<seq>-<id>`, with `<seq>` the sequence of its entry in the thread. All share the done state by item id.
- The header pill shows the live count. On Main, the pill moves focus to the live component (`href="#needs-you"`, the id of its `h3`). Main has no separate panel and no second list. SlashStatus, SlashPlan, SlashSchedule and the feature chat keep their pills as they are.
- Fresh status: type `/status`, or press Status now on a status card. Status now sends `/status <identity>` (project slug, feature identity or node identity) with no `from=`. The bubble shows the label. Status now is off while a run of the session is active. A past day shows no Status now.
- Restart: pi keeps a first post in memory until the first user message. After a restart, `workbench.daily.open` posts the daily status again, with `daily_from`.
- Open tab at midnight: the dashboard calls `workbench.daily.open` again when the Daily view becomes visible after the local day changes.
- Past day: each status group shows its headline only, with Show components.

### C.1 Status components in an agent answer (ruling R1)

- A chat agent (Yumi, Jeremy) can answer with status components under its own name.
- The chat tool `workbench--status--get { target?, from?, components? }` calls the status module under the human identity of the run. It is a read, so it runs with no approval. Its default scope is the scope of the chat. A target outside the chat scope gets the outside refusal.
- `components` names a subset. The card shows the chosen components in the fixed order.
- The tool result follows the card rule of `workbench-service.md:90`. pi gives a tool result a `content` for the model and a `details` for the UI (`dist/types.d.ts:370-374`). `content` holds identities, states, counts and times. `content` holds no name, title, URL, actor, reason or quote. `details` holds the names, the rows, the reasons and the quotes. The dashboard renders each text of `details` as plain text, with no markdown and no link.
- The dashboard renders `details` as the components below the agent text of that turn. The sender stays the agent name. The footer reads "Components read from KanthorD at `<time>`".
- The model writes no number into a component. Model text that restates a number stays model text.
- Gap: the chat agent tool set holds no such tool (`workbench-service.md:64`, `:114`). G.1 changes both rules, and G.4 adds the build item.

## D. Gold-standard rules

- Urgency order: the fixed order of section A. Today's schedule comes first by the owner ruling, and in the daily status it sits above the headline (decided 2026-12-06 by Aelita). Needs you comes next because it waits for the human.
- Stable order: each component of the matrix shows in its place. An empty component shows its one-line empty state. Only Changes (no `from=`), Today's schedule (before Schedule L1) and Cost (before L2) are absent. An agent answer shows only the components that it names.
- Progressive disclosure: headline counts, then headings with counts, then capped rows, then Show all or a link. A past day starts collapsed.
- Row caps: Needs you, Why work waits, Running now and Changes show at most 10 rows. Today's schedule shows at most 5 rows per section. Projects and Node states show each project and each node.
- One fact, one component: a chat holds one live Needs you list, the component of the latest status group of the default scope, and no second list. A node in Needs you shows only in Needs you, or in Node for a node scope. Why work waits names no blocked or paused node. Changes counts ends and lists decisions, and lists ends only for a node. Projects shows no run count and no need count. An open schedule item acts only as its Needs you row; Today's schedule lists it as "in Needs you". A fired Status shows its counts only in its own group.
- Partial result: the module reads the components in parallel. A failed read fails its component only: "KanthorD could not read Running now: gateway.invocation.timeout." The headline omits the counts of a failed component. A failed scope resolution keeps the existing Read failed card with Try again.
- Time labels: today "16:10"; the last 6 days "Fri 16:52"; older "Mon 30 Nov 16:52". The card stores UTC instants. The dashboard shows the browser zone.
- Accessibility: the group is the one named `section`, with `aria-label` "Daily status · all projects · 08:05" or "Status · <scope> · <time>". An agent answer group reads "Components of Yumi’s answer · <scope> · <time>". Each component is a `section` with no `aria-label`, under an `h3` with its count. Rows are `ul` and `li`. Show all, Show components and Status now carry distinct names: `aria-label="Show all 16 items of Needs you"`, `aria-label="Show components of the daily status of Fri 4 Dec"`, `aria-label="Status now · Acme Mobile"`. Disclosure buttons carry `aria-expanded` and `aria-controls`. The cell grid is one `role="img"` with the label "28 nodes in plan order: 11 Completed, 4 External.Requested, …", and each cell is `aria-hidden="true"` with a `title`. A receipt uses `role="status"`. A card has no `aria-live`. The daily status takes no focus. The legend names each count, so no state shows by color only.
- Untrusted text: card `content` and tool `content` hold only identities, states, counts and times (`workbench-service.md:90`). No chat text crosses chats.
- Words: Project, Feature, Feature chat, Node. Never "mission", "claim" or an operation name.

## E. Board-by-board change list

Paths are under `scripts/ui-preview/kd-ui/project/`. Line numbers are from 2026-12-06.

### E.1 Main.dc.html

Remove:
- The 07:00 block (lines 65-72): sender "KanthorD · 07:00 · summary since 22:00 (planned)", the sentence "KanthorD worked for 9 hours with no human. …" and the 3 stat tiles.
- The separate 08:05 block (lines 133-146), "KanthorD · 08:05 · schedule (planned)" with `section aria-label="Today’s schedule"`. Its rows move into the group.
- The `aria-label="Needs you"` of the section at line 74. The group gets the one label.
- The inner "Running now" list of the Feature status at 09:14 (lines 174-179). Running now becomes its own component.

Add the daily status group at the place of the 07:00 block:
- `section aria-label="Daily status · all projects · 08:05"`. Sender "KanthorD · 08:05 · daily status (planned)".
- Today's schedule: "Fired before you opened Daily" with "07:30 · Resume Crash detail screen · Not run · in Needs you". "Later today" with "09:00 · Reminder · “Reply to the Bakery client about the footer copy”" and "18:00 · Reminder · “Send the capacity numbers to Minh”". "Still open from earlier days" with "Fri 4 Dec 08:45 · Reminder · “Check the LA7 run in Worker V3 build” · in Needs you". "Open the Schedule page". No buttons in this component.
- Headline, below Today's schedule (decided 2026-12-06 by Aelita): "Since Fri 16:52: 20 nodes ended and 11 completed. 16 items need you, 13 of them new. 3 run now."
- Needs you (16 at 08:05, live after that): the existing rows plus the schedule rows `sr6` and `sm1` of the schedule proposal C.4 (16 items, 13 rows). `sr1` fires at 09:00, so it is not in this 08:05 card. Filter options "All · 16", "Acme Platform · 9", "Acme Mobile · 5", "KanthorD · 2", "Bakery client · 0". Show 10 rows, then "and 3 more" with Show all (`aria-label="Show all <N> items of Needs you"`). The hidden rows at 08:05 are Release notes 2.4.1 · #89, Resume Crash detail screen, Symbolicate crash reports. The component is the live list (C): at 09:12 the board shows "Needs you · 17 now" with the `sr1` row ("since 09:00", Holds nothing), filter "All · 17" and "Bakery client · 1", and "and 4 more" (`sr1` joins the hidden rows). The headline keeps 16. A decided row shows its receipt, and the count drops by 1.
- Why work waits: "Acme Platform · 2 nodes wait in the queue." "Acme Mobile · 2 nodes wait in the queue." "KanthorD · 3 nodes wait in the queue." "KanthorD cannot tell yet which instance can run a queued node."
- Changes since Fri 16:52: "Acme Platform · 6 nodes ended · 2 completed", "Acme Mobile · 10 nodes ended · 6 completed", "KanthorD · 4 nodes ended · 3 completed", "No decision since Fri 16:52."
- Running now · 3, under "Acme Platform": Passkey sign-in API · coder-1, Passkey screen on web · coder-2, Passkey screen on iOS · box-mac.
- Projects · 4: "Acme Platform · 11 of 28 completed", "Acme Mobile · 6 of 13 completed", "KanthorD · 14 of 22 completed", "No open work: Bakery client".
- Footer "No model turn · read from KanthorD" and Status now (`aria-label="Status now · all projects"`).

Change at 09:14 (ruling R1 keeps the Yumi answer):
- Keep the bubble "Where is Passkey sign-in now?", the sender "Yumi · 09:14 · feature status · Acme Platform › Passkey sign-in" and the Yumi text.
- The section becomes `section aria-label="Components of Yumi’s answer · Passkey sign-in · 09:14"` with two components: Running now · 3 (the 3 rows above) and Node states · 28 nodes (existing bar, legend, views and cells; one image label on the grid).
- Footer: "Components read from KanthorD at 09:14" and "Open the feature page". No Status now.

Add the pill "Needs you · <live count>" to the header (17 at 09:12). It is a link to `#needs-you`, the `h3` id of the live Needs you component of the 08:05 group, and moves focus there. No panel and no second list. The rows of that component carry the ids `needs-<id>` (for example `needs-sr1`, `needs-sr6`, `needs-sm1`), so the lens deep links `from=Main.dc.html%23needs-<id>` reach them. Keep `openCount` as that live count (the schedule checks M1 and M2 read this component). The headline keeps its snapshot count 16.

State at 08:05 (builder input): the SlashStatus states with each end and decision after 08:05 reverted. Session revoke on passkey removal Blocked, Symbolicate crash reports Paused, Crash grouping Available, Passkey sign-in API Executing on coder-1.

### E.2 SlashStatus.dc.html

- Replace the per-turn cards `isAll` (line 101), `isStatus` (line 121) and `isWindow` (line 199) of a status request with one group: headline, then the matrix components of the scope. `from=` adds Changes and keeps the other components.
- The headline grammar of section B replaces `statusInfo` intro (line 721), the `allItem` intro (line 1014) and the window intro (line 1099).
- Delete the last line of `whyLines` (line 736, "<k> nodes are blocked …, in Needs you"). Merge the queue gap sentence into one line per group.
- `all` scope: Today's schedule (planned) is the first component. At 16:10 it holds "Later today · 18:00 · Reminder · “Send the capacity numbers to Minh”" and the Schedule page link (D2 owns the rows).
- Add Needs you to each group of a project, a feature and all projects, with rows and acts. Rows at 16:10: the Main rows less Session revoke on passkey removal (unblocked 14:20), Symbolicate crash reports (resumed 15:05), `sr6` and `sm1` (no open schedule item at 16:10, schedule proposal B.7). Merge becomes Merge × 3 with "#51 Passkey sign-in API · api-repo" (the 15:10 item). Counts: 13 = Acme Platform 9, Acme Mobile 3, KanthorD 1, Bakery client 0; Passkey sign-in 7.
- Projects: the row text of line 1022 becomes "<Project> · <c> of <t> completed". Add "No open work: Bakery client".
- Changes: drop the new-item count from `projectLines` (line 1151).
- Why work waits at 16:10 for all projects: "KanthorD · every model of swe@1 is on cooldown. The first returns at 16:20." "Acme Platform · 3 nodes wait in the queue." "Acme Mobile · 2 nodes wait in the queue." "KanthorD · 3 nodes wait in the queue." and the gap line.
- Node scope: the Node component (heading "Node · <name>") holds the Needs you row and its acts, and "Waits because: …" when a cause applies. Example: `/status Instance busy ratio read` shows "Waits because: every model of swe@1 is on cooldown. The first returns at 16:20."
- Add the scenario `partial`, name "One component fails": `/status Acme Mobile` with Running now failed: "KanthorD could not read Running now: gateway.invocation.timeout." Needs you · 3 still shows.
- Add Status now to each group footer, `aria-label="Status now · <scope label>"`. It appends a turn with the bubble `/status <scope label>`, the same scope and no `from=`. Earlier turns stay.
- Accessibility of section D: the group `section` holds the one label; components have none; `h3` headings.
- Keep: the choice card, the outside answer, the time grammar, the Read failed card (line 312), Pause and Resume, Clear cooldown, the pill (line 59).

### E.3 DailyDay.dc.html

- Replace the 07:00 block (lines 42-51, "KanthorD · 07:00 · summary since 22:00 (planned)" and `section aria-label="Needs you on Fri 4 Dec"`) with the daily status of Fri. Sender "KanthorD · 07:05 · daily status (planned)". Headline "Since Thu 17:45: 18 nodes ended and 12 completed. 9 items need you, all new. 2 run now."
- The group starts collapsed with Show components (`aria-label="Show components of the daily status of Fri 4 Dec"`, `aria-expanded`, `aria-controls`). Expanded: Needs you · 9 (the existing queue rows with receipts); Why work waits "Nothing holds work."; Changes since Thu 17:45 ("Acme Platform · 6 nodes ended · 1 completed", "Acme Mobile · 1 node ended · 0 completed", "KanthorD · 11 nodes ended · 11 completed", "No decision since Thu 17:45."); Running now · 2 (Add recovery codes · coder-1, Passkey screen on iOS · box-mac); Projects · 4 ("Acme Platform · 5 of 28 completed", "Acme Mobile · 0 of 13 completed", "KanthorD · 11 of 22 completed", "No open work: Bakery client"). No Status now.
- The 08:30 block (lines 53-56) becomes the fired Status group, collapsed. Sender "KanthorD · 08:30 · scheduled status · KanthorD › Worker V3 build (planned)". Headline "Nothing needs you. 1 runs now. 11 of 22 nodes are completed."
- Keep the Yumi answer at 14:05 (line 98), ruling R1.
- Board-local values (no world data): the 9 items, the run counts at Fri 07:05 and "1 runs now" at Fri 08:30.

### E.4 MissionChat.dc.html

- No change for the status. The feature `/status` previews on SlashStatus with Run in "Passkey sign-in chat".
- Notes for the navigation designer (D1): the phase step "Executing · 11 of 28 completed · Needs you · <n> in Passkey sign-in" repeats the header pill. The block "KanthorD · 16:04 · answer" answers a plain question with sender KanthorD, against the sender rule.

### E.5 Components.dc.html (DailyComponents.dc.html follows through `scope="daily"`)

- Delete the item `'Feature status'` (line 93) and its `home` key.
- Add these items, status `planned`, home `'daily'`, used `'Daily, Daily day, Slash status, Feature chat'`, posted by `'KanthorD, or an agent through workbench--status--get'`:
  - `'Status group'`: "The answer of /status, of the daily status and of a fired Status item: one KanthorD card with a headline and the status components of its scope, in a fixed order. It is a snapshot with its time." Sample "KanthorD · 08:05 · daily status\nSince Fri 16:52: 20 nodes ended and 11 completed. 16 items need you, 13 of them new. 3 run now.\n[Status now]". Reads "the reads of its components". Acts "post a new group with Status now".
  - `'Today’s schedule'`: "The first component of the daily status. It is the Today card. An open item shows as one line “in Needs you”, and a fired Status as “posted below”." Reads `workbench.schedule_item.list`.
  - `'Why work waits'`: "Causes that stop work with no human item: a paused project, cooling models, no connected instance, a queue." Acts "pause or resume a project, clear a cooldown".
  - `'Changes since'`: "Node ends and decisions since a time. Only with from=. Ends show as rows for one node only."
  - `'Running now'`: "Each node that an execution runs now, with its instance."
  - `'Projects'`: "One line per project with open work, with its completed count. Projects with no open work join one line."
  - `'Node states'`: the purpose and sample of the deleted `'Feature status'`, less the running nodes, plus "The cell grid is one image with one label."
  - `'Node'`: "One node: state, attempt, queue place, instance, what waits on it, why it waits, and its Needs you row."
- `'Needs you'` (line 92): append "In the latest status group of the default scope of the chat, Needs you is the live list: rows and count follow the store. Each other Needs you component shows its card-time rows with the live state of each row. Each row acts while its item is open. At most 10 rows, then Show all."
- `'Page link'` (line 71): the board already shows the Schedule sample. No change.
- `home` (lines 102-103): `'Progress'` becomes `['shared', 'Worker']`. `'Stat'` becomes `['team', 'Team']`.

### E.6 canvas.json

- Layout: no change. The live Daily row stays (Main 0, DailyDay 1520, SlashStatus 3040, DailyHandoff 4560, then the others). `order` and `t1` stay.
- Sub-title note for Main, DailyDay and SlashStatus: no. The canvas holds only the note kind `title1`, and the three boards already sit side by side under t1.
- Rule 2: no change (ruling R1).
- Rule 9: replace "The schedule and the run summary live in Daily." with "The schedule and the daily status live in Daily."
- Rule 14: no change. Its last sentence keeps the size rule of Node states.
- Add rule 17 after rule 16:

> 17. Status: /status answers with the status components of its scope. The scope is all projects in Daily, the project or feature of the chat, or one node. The order is fixed: Today's schedule, Needs you, Why work waits, Changes since <time>, Running now, then Projects or Node states. A node shows Node, then Changes since <time>. from=<when> adds Changes since <time>. At the first open of each local day, KanthorD posts the daily status for all projects. It starts at your last Daily message, and no earlier than the start of your last Daily day. In the daily status, Today's schedule comes before the headline. A fired Status item posts its status group at once. An agent can answer with status components; their numbers come from the same reads. A status card is a snapshot with its time; Status now posts a new one. The Needs you of the latest group of the chat default scope is the live list. One fact shows in one component only.

### E.7 Builder decisions (2026-12-06)

- Hidden Needs you rows: a row beyond the 10-row cap renders an empty zero-height anchor with its `needs-<id>` id. A page load with `#needs-<id>` lifts the cap and opens the row. Recorded on this page, E.1. The brainstorm needs no change.
- The 09:00 reminder card of Main and the row `sr1` share one decision. The place of the decision shows "<Result> · <time>". The other place adds " · in Daily" or " · in Needs you" (schedule rule 15). A decided open item in Today's schedule ends "· <Result> · <time> · in Needs you". The schedule proposal records the rule.
- Status now on Main shows the preview note "Preview: Status now posts a new status group at the end of the chat. The /status board shows one." SlashStatus previews the new group. Recorded on this page, E.1.
- Today's schedule carries a "planned" badge on SlashStatus. On Main the sender line carries "(planned)".
- Each typed `/status` group uses the sender "· status · <scope>". The scope text names the level.

## F. Acceptance checks (board harness)

Script: `scripts/ui-preview/h_status.js`. It loads each board with the `DCLogic` stub of `h_core.js`. It renders the template to visible text, buttons, sections, headings and image labels, and asserts. A component is the `section` whose first text is its `h3`. Command: `node scripts/ui-preview/h_status.js`. Pass: exit code 0 and "fails 0". Run on 2026-12-06: 36 checks, 0 pass, exit code 1. Each fail names the missing behavior.

| Check | Board and input | Pass condition |
|---|---|---|
| M1a-f | Main, initial render | No "summary since 22:00" and no "Node ends since 22:00". Sender "· 08:05 · daily status" with no "since" in it. Headline of E.1. After that sender: Today’s schedule, then the headline (16 items), then the live "Needs you · 17 now", Why work waits, Changes since Fri 16:52, Running now · 3, Projects · 4, in this order. No "08:05 · schedule". Today’s schedule holds 2 lines with "in Needs you" and no button. |
| M2a-b | Main | "09:14 · feature status" stays. After it: Running now · 3, Node states · 28 nodes and "Components read from KanthorD at 09:14". "Running now" shows once after that sender. |
| M3a-b | Main, live Needs you · 17 component at 09:12 | It holds "and 4 more", a Show all button, and no "Symbolicate crash reports". A click on Show all shows it. |
| M4 | Main, live Needs you component | Open the Issue 117 row and press Done. Pass: the row shows "Done ·", and the heading drops from "Needs you · 17 now" to "Needs you · 16", with no "now" because the count equals the headline. The headline keeps 16. |
| S1a-c | SlashStatus, scenario `all` | Headline "13 items need you. 2 run now. 32 of 63 nodes are completed." After the bubble: the headline, then Today’s schedule, Needs you · 13, Why work waits, Running now · 2, Projects · 4, and no Changes. "No open work: Bakery client". |
| S2 | SlashStatus, typed `/status from=15:00` | The new turn holds "Since 15:00: 1 node ended and 0 completed. 13 items need you, 1 of them new. 2 run now." then Today’s schedule, Needs you · 13, Why work waits, Changes since 15:00, Running now · 2, Projects · 4. |
| S3a-b | SlashStatus, scenario `project` | Why work waits holds no "in Needs you" and no "worker instances are connected". "Release notes 2.4.1" shows once. |
| S4 | SlashStatus, scenario `partial` | "KanthorD could not read Running now: gateway.invocation.timeout.", "Needs you · 3" and Status now. |
| S5 | SlashStatus, scenario `project`, click Status now | One new turn with `cmd` `/status Acme Mobile`. Turn 1 is unchanged. |
| S6 | SlashStatus, typed `/status Add recovery codes` | The component "Node · Add recovery codes" holds "Unblock with this change". The turn shows no "Needs you ·" heading. |
| S7 | SlashStatus, Run in feature chat | "7 items need you. 2 run now. 11 of 28 nodes are completed." and "Node states · 28 nodes". |
| S8 | SlashStatus, Run in project chat | "Needs you · 9" and "Node states · 28 nodes". |
| S9 | SlashStatus, scenario `feature` | `h3` headings Needs you, Why work waits, Running now and Node states. No `section` carries one of these names as `aria-label`. One `role="img"` label starts "28 nodes in plan order:". |
| S10 | SlashStatus, typed `/status Instance busy ratio read` | "Waits because: every model of swe@1 is on cooldown. The first returns at 16:20." |
| S11 | SlashStatus, scenario `project` | The Status now button has `aria-label` "Status now · Acme Mobile". |
| D1a-c, D1e | DailyDay | No "summary since 22:00". Sender "· 07:05 · daily status" with no "since". Headline of E.3. Show components exists and "Needs you · 9" is hidden. A click shows "Needs you · 9". |
| D2 | DailyDay | "08:30 · scheduled status · KanthorD › Worker V3 build", and no Status now button. |
| C1 | Components, `scope="daily"` | `h2` names Status group, Today’s schedule, Needs you, Why work waits, Changes since, Running now, Projects, Node states, Node. No Feature status. |
| C2 | Components | `'Progress'` is no longer in the daily scope, and `'Stat'` is no longer in the shared scope (E.5 `home`). |
| M5a-c | Main, SlashStatus | Main: a link "Needs you · 17" points to `#needs-you`; the ids `needs-you`, `needs-sr1`, `needs-sr6` and `needs-sm1` exist, and no `needs-` id shows twice. SlashStatus scenario `today` plus a third `/status` in the same minute: three groups, each id once, the two older groups use `s<seq>-` ids with two distinct `<seq>`. Scenario `week` (all projects, then Acme Mobile): `needs-you` stays in the all-projects group, and the Acme Mobile group holds only `s<seq>-` ids. |
| K1 | canvas.json | Note `s1` holds "17. Status:" and "The schedule and the daily status live in Daily." |

The board preview shows no run state, so it does not preview "Status now is off while a run of the session is active". The rule stays in `workbench-service.md` (G.1, Status) and in the `apps` item of G.4 (HANDOFF, Workbench Service). Engine checks are in G.2. Unit-only rules (headline grammar and singular forms, order, caps, failure text, the `from=` rule, the time source of "new") go to the Workbench status module unit tests.

## G. Brainstorm page changes (apply on PR #492)

### G.1 `workbench-service.md`

Line 64 (Tools): replace "The Workbench builds the two chat tools for chat sessions only." with "The Workbench builds the two chat tools for chat sessions only, and `workbench--status--get` for chat agent sessions only."

Line 114 (Agent calls): replace "A chat agent session holds `workbench.session.list`, the two chat tools and, with the schedule grant, `workbench--schedule_item--create`, and no other `workbench.*` tool." with "A chat agent session holds `workbench.session.list`, the two chat tools, `workbench--status--get` and, with the schedule grant, `workbench--schedule_item--create`. It holds no other `workbench.*` tool."

After line 150, add:

> - The first level with a match wins. Two matches inside that level post the choice card. A plan file name or a node identity reaches a node whose name equals a project or feature name.
> - A feature identity `<project slug>/<feature slug>` resolves as a feature name.

Line 151: replace "With no `from=`, `/status` shows the state now and why work waits. With `from=`, it shows what changed since that time." with:

> - `/status` answers with the [status components](#status) of its scope. `from=` adds the component Changes since that time.

After "Commands", add:

> ## Status
>
> Ruled 2026-12-05 by Ulrich: the daily status is the components of `/status`, and KanthorD runs `/status` at the start of each day. A target limits the answer to the components of its scope. Ruled 2026-12-06 by Ulrich: an agent can also answer with status components, and an open schedule item counts in Needs you. Aelita decided the other rules of this section.
>
> - A [status component](workbench-service.vocabulary.md#status-component) answers one question about one scope from engine reads.
> - One `/status` answer is one KanthorD card, the status group. It holds one headline and the components of its scope.
> - The scopes are all projects of the human, one project, one feature and one node.
> - The components are Today's schedule, Needs you, Why work waits, Changes since `<time>`, Running now, Projects, Node states and Node, in this order.
>
> | Component | All projects | Project | Feature | Node |
> | --- | --- | --- | --- | --- |
> | Today's schedule | yes | no | no | no |
> | Needs you | yes | yes | yes | in Node |
> | Why work waits | yes | yes | yes | in Node |
> | Changes since | with `from=` | with `from=` | with `from=` | with `from=` |
> | Running now | yes | yes | yes | in Node |
> | Projects | yes | no | no | no |
> | Node states | no | yes | yes | no |
> | Node | no | no | no | yes |
>
> - The headline holds counts only. With `from=`, it starts with "Since `<time>`: `<n>` nodes ended and `<m>` completed."
> - It then holds the Needs you count with the new items, and the count of running nodes. With no `from=`, it ends with the completed count.
> - An item is new when its own time is at or after `from`. An item with no time source counts as not new.
> - Needs you of a project holds the approvals of the project chat and of each feature chat of the project.
> - One fact shows in one component. A node in Needs you shows only in Needs you, or in Node for a node scope.
> - Why work waits names no blocked or paused node. Projects shows no run count and no Needs you count.
> - An open schedule item shows as a Needs you row with its acts. Today's schedule lists it as one line with "in Needs you" and no act.
> - Changes counts node ends and lists decisions. It lists the ends of a node only for a node scope.
> - Needs you, Why work waits, Running now and Changes show at most 10 rows. Today's schedule shows at most 5 rows per section.
> - Projects and Node states show each project and each node.
> - An empty component shows one line under its heading. A component that fails to load shows "KanthorD could not read `<component>`: `<code>`." The other components still show.
> - A status card is a snapshot with its time. A newer `/status` does not change an older card.
> - Decided 2026-12-06 by Aelita: The live Needs you list is the Needs you component of the latest status group whose scope is the default scope of the chat: all projects in Daily, the project in a project chat, the feature in a feature chat. It reads the live store. The headline keeps the counts of the card time. When the live count differs from it, the heading reads "Needs you · `<n>` now".
> - Each other Needs you component renders its card-time rows from `details`, with the live state and the receipt of each row. A row acts while its item is open.
> - Each status card holds Status now. It sends `/status <identity>` for the same scope with no `from=`. It is off while a run of the session is active.
> - A fired Status schedule item posts the status group of its target at once. Its sender line reads "KanthorD · `<time>` · scheduled status · `<target>`".
> - A chat agent can answer with status components through `workbench--status--get`. The components show under the agent name, with the footer "Components read from KanthorD at `<time>`".
> - The model writes no number into a component. The tool result `content` follows the card rule of [Chats](#chats).
>
> ### Daily status
>
> - At the first open of Daily on each local day, KanthorD posts the [daily status](workbench-service.vocabulary.md#daily-status) before each other card. It is the status group of all projects.
> - Its `from=` is the last message that the human typed in Daily. When that message is older than the previous `day_start`, `from=` is the previous `day_start`.
> - With no previous `day_start`, the daily status has no `from=` and no Changes.
> - The daily status shows no command bubble. Its sender line reads "KanthorD · `<time>` · daily status".
> - The daily status reads under the identity of the human who opens Daily.
> - Decided 2026-12-06 by Aelita: Today's schedule, the [Today card](#today-card), comes first, above the headline. The headline sums up the components below it.
> - A typed `/status` in Daily keeps the headline first, then Today's schedule as its first component.
> - A Status item that fired before the open posts its status group after the daily status. Its Today's schedule row reads "posted below".
> - A past day shows each status group with its headline only. Show components opens the group. A past day shows no Status now.

In "Today card" (lines 193-199):
- Line 193: replace "At the first open of Daily on each day, KanthorD posts the Today card before each other card." with "The Today card is the component Today's schedule of the [daily status](#daily-status). It shows in each status group of all projects."
- Line 198: replace "The card posts every day. A day with no item names the next item, or how to add one." with "The component shows every day. A day with no item names the next item, or how to add one."
- Line 199: delete "A summary card follows the Today card. It is the window card of `/status from=last`."

### G.2 `workbench-service.impl.md`

Line 96 (Chats record): replace "Readers: the post target of the schedule, and the day end of the Today card and of the diary." with "Readers: the post target of the schedule, and the day end of the daily status and of the diary." After the record sentence of a Daily chat, add: "It adds `daily_from` (UTC ms or null) for a Daily chat. Reader: the re-post of the daily status."

Line 101: replace "After a restart, `workbench.daily.open` posts the Today card again." with "After a restart, `workbench.daily.open` posts the daily status again, with `daily_from`."

Line 143: replace "`/status` reads `project.list`, … `worker.instance.get`." with:

> - One status module of the Workbench computes each status component. The `/status` handler, `workbench.daily.open`, the Status schedule item and `workbench--status--get` call it.
> - The module reads the components in parallel. A failed read fails only its component, with the error code of the read.
> - Projects and Node states read `project.list`, `project.get`, `mission.get` and `mission.node.list`. A node belongs to the feature of its plan file name prefix.
> - Running now pages `scheduler.execution.list` until `created_at` is older than the longest claim deadline. It keeps `claim_state` `running`, and the instance name comes from the claimant.
> - Why work waits reads `paused_at` of `project.get`, `scheduler.queue.list`, `agent.cooldown.list`, `agent.get`, `project binding list`, `project agent list` and `worker.instance.list`.
> - Needs you reads `mission.node.list` for `Blocked`, `Paused` and `External.Requested`, and `mission.externalAction.list`. It also reads `mission.proposal.list`, `mission.followup.list`, `mission.finding.undecided.list` and `mission.inbox_item.list`.
> - Needs you also reads the `pending_approval` of `workbench.chat.events` and the `open` items of `workbench.schedule_item.list` in the scope.
> - The time of a new item comes from `Outcome.created_at`, the request `Evidence.created_at`, the `ended_at` of the last stop execution, the pause act trace, `Proposal.created_at`, the assessment `created_at`, `occurred_at` or `due_at`.
> - Node reads `mission.node.get`, `mission.edge.list` with `--node`, `scheduler.queue.list` and `scheduler.execution.list` with `--node` and `--attempt`.
> - Today's schedule reads `workbench.schedule_item.list`.
> - The handler posts the status group as one entry with `customType` `kanthord.status`. `content` holds the scope kind, the time, `from` and the counts of each component. For the daily status, it also holds the `day_start` of the human.
> - `details` holds the identities, the names, the rows, the reasons and each failure code.
> - The dashboard renders a status card from `details`. The live Needs you list reads `workbench.needs.list` for the default scope of the chat. Each other Needs you component reads the row state of its card-time rows from the same read.
> - The live list carries the ids `needs-<id>`. Each other Needs you component carries the ids `s<seq>-<id>`, with the entry sequence.
> - Status now sends `/status <identity>`: the project slug, the feature identity `<project slug>/<feature slug>` or the node identity. The bubble shows the label.
> - `workbench--status--get { target?, from?, components? }` answers an `AgentToolResult`. `content` holds identities, states, counts and times, and no name, title, URL, actor, reason or quote. `details` holds the component data that the dashboard renders under the agent name. The dashboard renders each text of `details` as plain text, with no markdown and no link.
> - `workbench.daily.open` posts the daily status in the place of the Today card. It reads the user messages of the chat agent sessions of the Daily chat, newest session first, for `from=`.
> - It reads the old `day_start` before it writes the new one, and it writes `daily_from`.
> - The dashboard calls `workbench.daily.open` again when the Daily view becomes visible after the local day changes.

Line 160: replace "`workbench.daily.open { day_start }` posts the Today card once for each `day_start`, then answers." with "`workbench.daily.open { day_start }` posts the daily status once for each `day_start`, then answers."

Line 168: replace "The `content` of each Today card holds the `day_start` of the human" with "The `content` of each daily status holds the `day_start` of the human".

Line 177 (check 4 of L1): replace "the first new entry is the Today card, and it lists the item" with "the first new entry is the daily status, and its component Today's schedule lists the item".

After "Acceptance checks of L3", add:

> ### Acceptance checks of the status
>
> Run `kanthord serve server` with a real file system, real git and an LLM stub on loopback. Fixture: `kanthord project create --name a` and `kanthord project create --name b`. `kanthord mission get <project a>` gives the mission. `kanthord mission import apply <mission> --file <import> <3 plan files>`. `kanthord mission node override <node 1> --result success --file <reason>` and `kanthord mission node block <node 2> --file <reason>`. Call `workbench.daily.open` with `day_start` set to the UTC start of the current day, and send one human message to the Yumi session.
>
> 1. Send `/status` to the Yumi session. Pass: the session file holds one new `kanthord.status` entry, and the stub gets 0 requests. `details` lists Needs you, Why work waits, Running now and Projects, in this order.
> 2. In the entry of check 1: Pass: only Needs you names node 2. Projects lists project b in the line of the projects with no open work.
> 3. Send `/status a from=<UTC instant before the block>`. Pass: `details` adds Changes with 1 node end. `content` holds no node name.
> 4. Call `workbench.daily.open` with the next `day_start`. Pass: the first new entry is `kanthord.status`. Its `from` equals the time of the last typed message, and its `content` holds `day_start`. A second call with the same `day_start` posts nothing.
> 5. Call `workbench.daily.open` with the next `day_start` again, with no typed message since check 4. Pass: `from` equals the `day_start` of check 4.
> 6. Generate a token with `kanthord auth jwt generate second`, and call `workbench.daily.open` with it. Pass: the entry of that human holds no `from` and no Changes.
> 7. Restart the server before any user message of a new day, then call `workbench.daily.open` with the same `day_start`. Pass: the new `kanthord.status` entry holds the `from` of the post before the restart.
> 8. The stub makes the Yumi session call `workbench--status--get` with target `a`. Pass: no `pending_approval`. The tool result `content` holds no node name, and its `details` lists the components of project a. The next stub request holds the tool `content`, and no node name and no inbox text.
>
> Unit tests of the Workbench status module: the component order of each scope, the one-fact rule, the row caps, the failure line, the headline grammar with its singular forms, the time source of "new" and the `from=` rule.

### G.3 `workbench-service.vocabulary.md`

Add after "schedule item":

> ## status component
>
> One part of a `/status` answer. It answers one question about one scope from engine reads.
> The components form a closed set: Today's schedule, Needs you, Why work waits, Changes since, Running now, Projects, Node states and Node.
> Ulrich types `/status Acme Mobile`. The card shows Needs you · 3, Why work waits, Running now and Node states · 13 nodes.
>
> ## daily status
>
> The status group of all projects that KanthorD posts at the first open of Daily on each local day.
> The term names no closed set.
> Ulrich opens Daily at 08:05 on Saturday. The daily status shows his schedule of the day, 16 items in Needs you and 20 node ends since Friday 16:52.

In "Needs you" (line 41), the schedule designer adds the open schedule item (`review/schedule-edit-due-proposal.md` E.3). No second edit here.

### G.4 `HANDOFF.md` (ruling R2)

Under "Workbench Service":

Line 190: replace "Build the command runtime and `/status [target] [from=<when>]` of [Commands](workbench-service.md#commands)." with "Build the command runtime of [Commands](workbench-service.md#commands). The status item below builds `/status`."

Line 191 (L1 of the schedule): replace "Also build the Today card and the `day_start` input of `workbench.daily.open`." with "Also build the component Today's schedule of the daily status and the `day_start` input of `workbench.daily.open`. It waits for the status item."

Line 198 (chat parts of `apps`): replace "the summary card after the Today card and the edit mode of `/schedule`." with "the status group and its components, the components of an agent answer, the schedule item form and the Needs you row of an open schedule item." The schedule designer uses the same sentence.

Add:

> - [ ] RULED 2026-12-05 and 2026-12-06 by Ulrich (daily status, open schedule items, agents too), DECIDED 2026-12-05 by Aelita (components), from the review of the Daily UI preview (https://claude.ai/artifact/7ygXRmQroEkwvvNeGmhC2a). Build the status module, `/status` and the daily status of `workbench.daily.open` under [Status](workbench-service.md#status). Also build `daily_from` of the Daily chat record, the Status now path and the read `workbench.needs.list { scope }`, which the live Needs you list, the pills and the row states read. The components are Needs you, Why work waits, Changes since, Running now, Projects, Node states and Node. It waits for the command runtime and L1 of the chats. [workbench-service.impl.md](workbench-service.impl.md#commands) holds the design and the acceptance checks of the status. Delete the item when the engine holds the change.
> - [ ] RULED 2026-12-06 by Ulrich (agents too), from the review of the Daily UI preview (https://claude.ai/artifact/7ygXRmQroEkwvvNeGmhC2a). Build the chat tool `workbench--status--get` for chat agent sessions on the status module. Its result `content` holds identities, states, counts and times, and its `details` holds the components. Today no chat agent tool reads the status, so an agent answer cannot show exact components (`workbench-service.md` Tools, Agent calls). It waits for the status item and L3 of the agent calls. Check 8 of the status covers it. Delete the item when the engine holds the change.
> - [ ] DECIDED 2026-12-05 by Aelita, from the review of the Daily UI preview (https://claude.ai/artifact/7ygXRmQroEkwvvNeGmhC2a). After the status passes its checks, add the component Cost since `<time>` from `tracking.analytics.cost`. A window over 31 days shows the limit line. No budget record exists, so the component shows no budget.

Under "Mission Service", add:

> - [ ] Added 2026-12-05 from the review of the Daily UI preview (https://claude.ai/artifact/7ygXRmQroEkwvvNeGmhC2a). The status of all projects reads `mission.node.list` of each project and pages over every node to count the states. Add a human read of the node state counts of each mission in one call. It is no blocker of the first build.

Existing gap items that the components name, with no change: `HANDOFF.md:84`, `:85`, `:87` (Mission Service); `:97` (Scheduler and delivery); `:111` (Intake Service); `:196`, `:197` (Workbench); `:356` (Footprint, waits for a ruling).

Owning pages: `workbench-service.md` "Status" and "Daily status"; `workbench-service.impl.md` "Commands" and "Acceptance checks of the status"; HANDOFF Workbench Service.

## Dependencies on the other designers

- D1 navigation: the targets of "Open in <feature>", "Open the feature page", "Open node table" and the Needs you links. The MissionChat notes of E.4.
- D2 schedule, agreed rule (B2): a fired Status posts the status group at once, with no [Show status]. A held Status posts its group after the daily status. Its Today's schedule row reads "Status · <target> · posted below" with no counts. An open item is a Needs you row with its acts, and a Today's schedule line "in Needs you". This changes `SlashSchedule.dc.html` `showStatus` (line 1476) and the B.1 Status row of `review/schedule-edit-due-proposal.md` (line 120). The schedule designer owns the rows of Today's schedule, the Main items `sr1`, `sr6`, `sm1` and the shared HANDOFF sentence of line 198.

## Layers

- L1 of the status: components 2 to 8, the headline, the status group, Status now, the partial result, the daily status with `daily_from`. It needs the command runtime and L1 of the chats.
- With Schedule L1: Today's schedule.
- After L3 of the agent calls: `workbench--status--get`.
- L2: Cost since.
- Later, with no design now: the `<project> › <name>` qualifier, a component filter in the command, server health.

## Items for Ulrich

None open. S3 (headline above Today's schedule) is decided 2026-12-06 by Aelita: Today's schedule comes first in the daily status, above the headline.
