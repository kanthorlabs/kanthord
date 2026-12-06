# Lens removal · chat navigation and the agent session page

## Changes 2026-12-06

- Sender rule. This note overrides each earlier line of this file that names KanthorD as a sender, such as the refused-step line "sender KanthorD". (Ulrich, 2026-12-06): every message comes from an agent. Yumi sends in Daily, Jeremy in a project or feature chat, and the called agent on its session page. No sender reads KanthorD. A card built from KanthorD state carries the footer "From KanthorD state at <time>". The "No model turn" line is removed.


Status: proposal, revision 2, after `review/lens-removal-review.md`. Design owner: Aelita. Product owner: Ulrich.
Base: `canvas.json` of 20:36, `Components.dc.html` and `DailyAgents.dc.html` of 20:37, the other boards of 18:42 or earlier.
Scope: the chat-first UI preview boards in `kd-ui/project/` and `canvas.json`. This proposal edits no board.

## Decision

- The lens goes from every board. One page shows one chat and one composer.
- Daily keeps what it shows today: the handoff card with its step bar, the result card and the popover of an invoked chip.
- Each of these gets one link: "Open the chat" for a chat target, "Open the session" for an agent session.
- A run that did not start gets no session link.
- "Open the chat" goes to the chat page. "Open the session" goes to the new agent session page.
- A chat page shows the breadcrumb "<block> › <chat>". An agent session page shows its holder chain.
- Each chat page and each agent session page shows one back link. The back link returns to the board that opened the page.
- Decisions stay inline in Daily: on the approval card and in Needs you. A decision that KanthorD can act on needs no navigation.

Constraints:

- A board holds at most one `form` with a submit button.
- No `aside` and no element with `role="complementary"` holds a `form` or a `textarea`.
- Each link to a chat page or a session page carries `data-nav="chat"` or `data-nav="session"`.
- Each such link carries its origin in `?from=`. A link to a chat with no board carries `href="#"` and `data-board="none"`.
- No board file name, board title, sticky rule or board text holds the word "lens".
- No new text uses "Completed" for a run or a chat. State text uses the words of A.2.

---

## A. The model

### A.1 Links on what Daily shows

| Element | Board | New link | Condition |
|---|---|---|---|
| Handoff card to a chat, below the step bar | DailyHandoff, SlashPlan | "Open the chat" | the chat picked up the request |
| Handoff card to an agent or agent call card, below the step bar | DailyHandoff, DailyAgents, MissionChat | "Open the session" | the run started |
| Result card of a chat | DailyHandoff | "Open the chat", in place of the button "Continue here" | always |
| Result card of a session | DailyHandoff, DailyAgents, MissionChat | "Open the session", in place of "Continue in the lens" and "Open in the lens" | end state Result, Stopped or Failed |
| Result card of a called session, second link | DailyAgents | "Open <caller>", in place of the button "Reply to <caller>" | the caller is an agent |
| Popover of an invoked chip | DailyHandoff, DailyAgents | "Open the session", in place of "Open in the lens" | always |
| Row of the "+n" list | DailyAgents | "Open the session", in place of "Open in the lens" | always |

- The popover keeps each row of today: the model, the state, the context, "Compacted <n> times · last at <t>", "Compaction failed at <t>…" and the automatic compaction line.
- The popover keeps Stop and "Go to the approval".
- Each link is an `a` element with an `href`. No link is a button.

### A.2 State words

The boards use one set of words for the state of a run.

| Place | Words |
|---|---|
| Step bar, step 2 of a chat | "Waiting for the chat", "Picked up" |
| Step bar, step 2 of a session | "Works 0:42", "Waits for you", "Worked" |
| Step bar, step 3 | "No result yet", "Result · 16:12", "Stopped · 16:10", "Failed · 16:11", "Not started · 16:10" |
| Popover state line | "Works 0:42 · started 16:08", "Waits for you since 16:10", "Compacts its context. The work continues after it.", "Idle · last answer 16:12", "Idle" |

- A chat has no end state. Where a board shows the state of a chat after its answer, the text is "Idle · last answer <time>".
- The agent session page uses the popover words for its chip and the step 3 words for its last entry.

### A.3 Not started

- A handoff that the runtime refused shows "Not started · <time>" in step 3. Its handoff card gets no link.
- Its result card keeps the link "Open the agent page". That page is the agent catalog page. No session page exists for that run.

### A.4 Receipt and place

- A receipt reads `<Result> · <time>`, for example "Approved · 16:11".
- When a human decides in another place, the card shows the receipt and, on its own line, "Decided in <place>.", for example "Decided in Daily."
- The receipt never holds the place.

---

## B. Navigation

### B.1 Entry points and targets

| Entry point | Board | Link text | Target |
|---|---|---|---|
| Handoff card or result card of a chat | DailyHandoff, SlashPlan | "Open the chat" | the chat page |
| Handoff card, result card or chip popover of a session | DailyHandoff, DailyAgents, MissionChat | "Open the session" | `AgentSession.dc.html?scenario=<key>` |
| Result card of a called session | DailyAgents | "Open <caller>" | `AgentSession.dc.html?scenario=caller` |
| Needs you row | Main, SlashStatus | the chat link of the row, for example "Edit in Passkey sign-in", "Open the chat" or "Open worker box-mac" | the chat page |
| Reminder card | Main | "Open the chat" | Site refresh: no board |
| Status line of a past day | DailyDay | "Open the chat" | `Plan.dc.html` |
| Status card | SlashStatus | "Open Plan · Data export", "Open in <feature>" | the chat page |
| Schedule card | SlashSchedule | "Open the chat", "Open in <feature>" | the chat page |
| Schedule page item | SchedulePage | the chat link of the item | the chat page, or `Main.dc.html` for Daily |
| Link update | Team | "Open the update in Passkey sign-in" | `MissionChat.dc.html` |
| Edit link | Invite | "Edit in Passkey sign-in" | `MissionChat.dc.html` |
| Existing chat | SlashPlan | "Open Plan · <name>" | the chat page, or no board |

Chat boards: `MissionChat.dc.html`, `Plan.dc.html`, `PlanFresh.dc.html`, `PlanResume.dc.html`, `Team.dc.html`, `Invite.dc.html`.
`Main.dc.html` is the target for the Daily chat. It shows no back link.

Chats of DailyHandoff:

| Chat key | Chat | Target |
|---|---|---|
| `plan` | Plan · Data export | `PlanResume.dc.html` |
| `release` | Release 2.4 sign-off | `Invite.dc.html` |
| `team` | Team · capacity | `Team.dc.html` |
| `worker` | Worker V3 build | `href="#"`, `data-board="none"` |
| `site` | Site refresh | `href="#"`, `data-board="none"` |
| `re` | Reviewer · re@1 | `AgentSession.dc.html?scenario=called` |

Scenario key of each session link:

| Session of the link | Key |
|---|---|
| Reviewer · re@1, called by you, with a result or still in a run | `called` |
| Reviewer · re@1, called by Yumi | `yumi` |
| Engineer · swe@1, any state except stopped or failed | `caller` |
| Reviewer · re@1, called by Engineer · swe@1 | `chain` |
| A session in a feature chat (MissionChat) | `feature` |
| A stopped session | `stopped` |
| A failed session | `failed` |

Preview approximation: a stopped Engineer · swe@1 session opens `stopped`, which shows Reviewer · re@1. A failed session opens `failed`, which shows Engineer · swe@1 only. After "Engineer answers", the link to Engineer · swe@1 opens `caller`, which still shows the approval as pending. The preview adds no key for these cases.

### B.2 Breadcrumb

Chat page:

```html
<nav aria-label="Breadcrumb"><ol>
  <li>Acme Platform</li>
  <li aria-current="page">Plan · Data export</li>
</ol></nav>
```

- The first item is the block. It is plain text, because a block has no page.
- The last item is the chat name, with `aria-current="page"`.
- The text stays the header text of today.

Agent session page: "<holder> › [<agent caller> ›] <session label>".

- The holder is the chat that holds the session: "Daily", or the block and the feature chat, for example "Acme Platform › Plan · Passkey sign-in".
- A chat agent (Yumi, Jeremy) is no crumb. Its chat is the crumb. The request sender names the chat agent.
- An agent caller is a crumb, for example "Daily › Engineer · swe@1 › Reviewer · re@1".
- "Daily" links to `Main.dc.html`. A feature chat links to its chat board. The feature crumb of the key `feature` links to `MissionChat.dc.html`. An agent caller links to `AgentSession.dc.html?scenario=caller`. A block is plain text.
- A crumb link carries no `from` and no `data-nav`.

### B.3 Back link

Board rule:

- Each chat page and each agent session page shows exactly one link whose text starts with "Back to ".
- The opening link carries `?from=<board>[#<anchor>]`, URL-encoded.
- The page reads `location.search` once in its constructor, with the guard `typeof location !== 'undefined'`.
- It accepts only a value that matches `^[A-Za-z]+\.dc\.html(#[a-z0-9-]+)?$`. Otherwise it uses `Main.dc.html`.
- The back link `href` is the accepted value. Its label comes from the origin board:

| Origin board | Label |
|---|---|
| Main, DailyHandoff, DailyAgents, SlashStatus, SlashPlan, SlashSchedule, and any other board | "Back to Daily" |
| SchedulePage | "Back to Schedule" |
| DailyDay | "Back to Fri 4 Dec" |
| MissionChat, Plan | "Back to Plan · Passkey sign-in" |
| PlanFresh, PlanResume | "Back to Plan · Data export" |
| Team | "Back to Team · capacity" |
| Invite | "Back to Release 2.4 sign-off" |

- A link carries an anchor only when its entry is in the seed of its board:

| Board | Anchor | Entry |
|---|---|---|
| DailyHandoff | `card-h0` | the seed handoff `h0`; the link on the seed result card `r0` also carries `card-h0` |
| Main | `needs-<item id>` | each Needs you row |
| DailyDay | `card-0831` | the handoff entry of 08:31 |
| SchedulePage | `item-<item id>` | each schedule item |

- A link on any other entry carries the board name only.
- On load, the browser scrolls to the anchor. Main also reads `location.hash`. For `#needs-<id>`, it expands that row.
- In the canvas host, if the host drops the query, the back link reads "Back to Daily" and targets `Main.dc.html`.

Product rule, for the owning page: the back link returns to the same message in the thread that opened the page. The anchor is the session file entry id of the card. A card of a closed day returns to the page of that day.

### B.4 Decisions

- Approve, Reject and each act of a Needs you row stay on the row and on the approval card of the thread.
- A chat link on a Needs you row gives context only.
- The agent session page shows a pending approval of its session as a mirrored approval card (canvas rule 15). A decision in any place closes it in each place, with the receipt of A.4.

### B.5 Agent session page

Decision: an invoked agent session gets its own page, `AgentSession.dc.html`. It shows the read-only transcript of the session and one composer.

Reasons:

- Each invoked session has its own context and its own pi session file (canvas rule 9).
- A reply continues that session only. No run starts without a human act (rulings addendum).
- The transcript holds tool steps, refused steps and errors. Daily never quotes them (untrusted text ruling).

Page content:

1. Rail. `active="daily"`, or `active="plan"` for the scenario `feature`. The template holds two Rail imports, each in an `sc-if` on `railDaily` and `railPlan`.
2. Header: the breadcrumb of B.2, the back link of B.3 and the chip of the session.
   - The chip popover shows the rows of the DailyAgents popover: model, state, context, compaction lines, automatic compaction line.
   - The popover holds no Stop. The chip has no "■".
3. Transcript, read only, oldest first:
   - The request. A human request is a bubble. A request of a caller has the sender line "Request from <caller> · Approved · <time>" and the request in quotes.
   - Each message, with the agent name as sender.
   - Each tool step in words, for example "Read the criterion of Backfill credential ids" or "Asked to hand off to Reviewer · re@1". No operation name and no JSON.
   - Each refused step, sender KanthorD: "Refused · <time>" and the cause in words.
   - Each result entry, with the step 3 words of A.2.
   - A pending approval of the session, as a mirrored approval card.
4. Composer, the only `form`:
   - Label "Message <session label>". Placeholder "Reply to <session label>".
   - While a run is open, Send is off and the composer shows Stop. This Stop is the only stop control on the page.
   - A draft that starts with `/` does not send. "Commands run in the Daily composer." shows with `role="status"`.
   - A reply starts a run of this session only.

Scenarios. The group "Preview scenario" holds one button per key. `?scenario=<key>` selects the key on load. With no key, the page shows `called`.

| Key | Button | Session | Breadcrumb | Chip state | Transcript |
|---|---|---|---|---|---|
| `called` | Called by you in Daily | Reviewer · re@1 | Daily › Reviewer · re@1 | Idle · last answer 16:12 | request bubble, 2 tool steps, answer, "Result · 16:12" |
| `yumi` | Called by Yumi | Reviewer · re@1 | Daily › Reviewer · re@1 | Idle · last answer 16:12 | "Request from Yumi · Approved · 16:11", steps, answer, result |
| `caller` | Engineer · swe@1 waits for an approval | Engineer · swe@1 | Daily › Engineer · swe@1 | Waits for you since 16:10 | request bubble, "Read the files of its directory", "Ran the unit tests", "Asked to hand off to Reviewer · re@1", mirrored approval card |
| `chain` | Called by Engineer · swe@1 | Reviewer · re@1 | Daily › Engineer · swe@1 › Reviewer · re@1 | Idle · last answer 16:14 | "Request from Engineer · swe@1 · Approved · 16:11", steps, answer, result |
| `feature` | Held by Plan · Passkey sign-in | Reviewer · re@1 | Acme Platform › Plan · Passkey sign-in › Reviewer · re@1 | Idle · last answer 16:14 | "Request from Jeremy · Approved · 16:12", steps, answer, result |
| `stopped` | Stopped by you | Reviewer · re@1 | Daily › Reviewer · re@1 | Idle | request bubble, 1 tool step, "Stopped · 16:10" |
| `failed` | Run failed | Engineer · swe@1 | Daily › Engineer · swe@1 | Idle | request bubble, 1 tool step, "Failed · 16:11. The run ended with an error." |

Preview controls:

- `called`, after a reply: "Answer arrives". It posts the next answer and sets the chip to "Idle · last answer <time>".
- `caller`: "Decided in Daily". It settles the approval as approved in another place. The card shows "Approved · 16:11" and the line "Decided in Daily."

---

## C. Build order and change list

### C.0 Build order

Each step leaves each board in a working state. Each step names the checks of D that it makes pass.

| Step | Work | Checks that pass after the step |
|---|---|---|
| 1 | New board AgentSession (C.6) | D16, D17, D18, D19 |
| 2 | Breadcrumb and back link on the six chat boards (C.5, header part of C.4) | D7, D8, D9 |
| 3 | Lens removal and links: DailyHandoff (C.1), DailyAgents (C.2), SlashPlan (C.3), MissionChat (C.4) | D5, D6, D12, D13, D14, D15 |
| 4 | Link marks, origins and the Main anchor: Main, DailyDay, SlashStatus, Team, Invite (C.7, C.8) | D10, D11, D20 |
| 5 | Components (C.10) and canvas.json (C.11) | D1, D2, D3, D4 |
| 6 | SlashSchedule and SchedulePage, after their current builder ends (C.9) | D10 and D11 with these two boards added |

### C.1 DailyLens.dc.html · rename to DailyHandoff.dc.html

Decision: rename the file to `DailyHandoff.dc.html` and keep the board. It is the only board that previews the `@` handoff to a chat.

Remove:

- `<title>Daily · handoff and lens</title>` (line 5). New text: `<title>Daily · handoff to a chat or an agent</title>`.
- The thread entry `m.isSummary` with "lens closed" and `<section aria-label="Lens summary">` (lines 149-158).
- The block `<sc-if value="{{ lensOpen }}">` with `<aside aria-label="Lens">` (lines 199-243). This removes the lens header, the lens chip and its popover `lenspop`, "Close lens", the lens messages, the text "is working…" and the lens `form` with `input id="askl"`.
- In the script: the state keys `lensDraft`, `lens`, `lensMsgs`, `lensCtx`, `replyIdx`, `lensStart`, `typing`, `lensPopOpen`, `reCont`, `lensNote` (line 293).
- In the script: `onLensChip`, `openLens`, `sendLens`, `closeLens`, `this.lensTrigger`, `this.lensOpener`, the `lensPopOpen` branches of `escape()`, `onOutside()`, `onStrip()` and `onReChip()`, and the `stage: 'lens'` branch of `stopRe()`.
- In the script: each `replies` and `opening` array of `this.chats`, and `this.chats.re.replies`. No element reads them after the lens goes.
- In `renderVals()`: each key that starts with `lens`, and `hasCont`, `contText`, `openLabel`, `open`.

Change:

- Reviewer popover (line 73): the button "Open in the lens" becomes the link "Open the session", `data-nav="session"`, `href="AgentSession.dc.html?scenario=called&from=DailyHandoff.dc.html"`. Use `scenario=stopped` after Stop. `reHasLens` becomes `reHasSession`: true when the Reviewer session exists.
- Result card button (`m.open`, `m.openLabel`): it becomes the link "Open the chat" or "Open the session", with the target of B.1.
- Result card text "Open it in the lens to send a new message." becomes "Open the session to send a new message."

Add:

- `id="card-h0"` on the seed handoff entry `h0`.
- Below the step bar of each handoff card: the link of A.1, when its condition holds.
- `from`: `DailyHandoff.dc.html%23card-h0` on the links of `h0` and `r0`, `DailyHandoff.dc.html` on each other link.

Keep: the `@` picker, the handoff chip in the composer, the handoff card fields, the step bar, the result card body and its question count, the Yumi chip and popover, the fresh context flow, Stop and "■" for Reviewer.

### C.2 DailyAgents.dc.html

Remove:

- The block `<sc-if value="{{ lensOpen }}">` with `<aside aria-label="Lens">` (lines 285-352).
- In the script: `this.lensAnswer` (line 380), the session fields `lens`, `lensRun`, `lensAdded`, the state keys `lens`, `lensDraft`, `lensNote`, and `openLens`, `closeLens`, `sendLens`, `touchCont`.
- The `s.lensRun` branch of `endSession()` and each `s.lens.push(...)` call. The transcript data moves to AgentSession (C.6).
- The `mainStyle` toggle on `s.lens`. Main keeps `flex:999 1 560px`.
- In `renderVals()`: each key that starts with `lens`, and `hasLensNote`, `lensNoteText`, `onSendLens`, `onStopLens`, `lensStopAria`, `onCloseLens`.
- The result card line `rCont` "Continued in the lens · <n> messages · last <t>", and `rHasCont`.
- The control "Answer arrives" of the scenario `lens`.

Change:

- Popover footer (line 50): the button "Open in the lens" becomes the link "Open the session", `data-nav="session"`, with the key of B.1. `hasLensBtn` becomes `hasSessionLink`.
- "+n" row (line 78): the button "Open in the lens" becomes the link "Open the session". The "■" button stays.
- `compactLine` (line 1035): "Each message stays in the lens." becomes "Each message stays in its session."
- Result card, completed: the button "Continue in the lens" becomes the link "Open the session".
- Result card, completed, called by an agent: `rNote2` "Reply to <caller> in the lens to start that run." becomes "Open <caller> to start that run." The button `rBtn2` "Reply to <caller>" becomes the link "Open <caller>", `href="AgentSession.dc.html?scenario=caller&from=DailyAgents.dc.html"`.
- Kind `stopped` (line 1153): "Open it in the lens to send a new message." becomes "Open the session to send a new message."
- Kind `failed` (line 1154): "The lens shows the error." becomes "The session page shows the error."
- Stopped and failed card: "Open in the lens" becomes the link "Open the session". The `notstarted` card keeps "Open the agent page" and gets no session link (A.3).
- Scenario `{ key: 'lens', name: 'Lens on an agent session' }` becomes `{ key: 'session', name: 'Result card and Open the session' }`. Note: "Open the session on the result card or in the Reviewer popover. It goes to the agent session page."

Add:

- Below the step bar of each handoff card and each agent call card: the link "Open the session", except for "Not started".
- `from=DailyAgents.dc.html` on each session link.

Keep: the popover rows and its Stop and "Go to the approval", "■" on each active chip, Approve and Reject on the approval card and in the Needs you panel, Stop Yumi, the scenario "Agent popover" and its controls "Compacts" and "Compaction failed".

### C.3 SlashPlan.dc.html

Remove:

- The step 3 keys `barLens` and `lensLabel` (line 111). Step 3 becomes `bar3` and `step3Label`, with "No result yet" (A.2).
- The preview buttons "Preview: the lens opens" (line 115) and "Open the lens" (line 116), with `showToLens`, `toLens`, `showReopen`, `reopen`. Stage 2 goes.
- The turn kind `summary` with "lens closed" and `<section aria-label="Lens summary">` (line 149).
- The block `<sc-if value="{{ lensOpen }}">` with `<aside aria-label="Lens">` (lines 207-273).
- In the script: `lensId`, `lensDraft`, `lensPop`, `onLensChip`, the `lensPop` branches of `escape()`, `onOutside()` and `onStrip()`, `lensSeed`, `toLens`, `reopen`, `sendLens`, `closeLens`, and each `renderVals()` key that starts with `lens`.

Change:

- `showChatLink` is true from stage 1. The link "Open the chat" gets `data-nav="chat"` and `href="PlanFresh.dc.html?from=SlashPlan.dc.html"`.
- The link "Open Plan · <name>" of an existing chat (`exOpenHref`) gets `data-nav="chat"` and `from=SlashPlan.dc.html`. With `href: '#'` it gets `data-board="none"`.

### C.4 MissionChat.dc.html

Remove:

- The block `<sc-if value="{{ lensOpen }}">` with `<aside aria-label="Lens">` (lines 260-268).
- In the script: `ag.lens`, `agOpenLens`, `lensOpen`, `closeLens`, `lensTitle`, `lensFrom`.

Change:

- Header line "Acme Platform › Plan · Passkey sign-in" (line 23) becomes the breadcrumb of B.2. Add the back link of B.3 to the right end of the header.
- The button "Continue in the lens" (line 205) becomes the link "Open the session", `data-nav="session"`, `href="AgentSession.dc.html?scenario=feature&from=MissionChat.dc.html"`.
- Below the step bar of the Reviewer handoff card: the same link, while the run is open or after it.

Keep: the aside "Needs you in this feature". It holds no form.

### C.5 Plan.dc.html, PlanFresh.dc.html, PlanResume.dc.html, Team.dc.html, Invite.dc.html

- The header line "<block> › <chat>" becomes the breadcrumb of B.2, with the same text.
- PlanFresh and PlanResume: the banner link "Back to Daily" (line 30) becomes the back link of B.3.
- Plan, Team and Invite: add the back link of B.3 at the right end of the header.
- Each board reads `from` as B.3 states.
- Team line 58 "Open the update in Passkey sign-in" and Invite line 115 "Edit in Passkey sign-in": add `data-nav="chat"` and `from=Team.dc.html` or `from=Invite.dc.html`.

### C.6 AgentSession.dc.html · new board

- Title: `<title>Agent session · transcript and session composer (planned)</title>`.
- Content of B.5: two Rail imports, breadcrumb, back link, chip and popover, read-only transcript, mirrored approval card, one composer, the scenario group, the preview controls.
- Data: the tool steps, answers, refused step and error that leave DailyAgents (C.2) and MissionChat (C.4), in words.

### C.7 Main.dc.html

- Add `id="needs-<item id>"` on each Needs you row.
- Each chat link of a row (`chat(label, href)`, line 230) gets `data-nav="chat"` and `from=Main.dc.html%23needs-<item id>`.
- The constructor reads `location.hash`, with the guard `typeof location !== 'undefined'`. For `#needs-<id>`, that row starts expanded.
- The reminder link "Open the chat" (line 153) gets `data-nav="chat"` and `data-board="none"`.

### C.8 DailyDay.dc.html, SlashStatus.dc.html

- DailyDay: the handoff entry of 08:31 gets `id="card-0831"`. Its link "Open the chat" (line 61) gets `data-nav="chat"` and `href="Plan.dc.html?from=DailyDay.dc.html%23card-0831"`.
- SlashStatus: each chat link (lines 398, 865, 896, 988) gets `data-nav="chat"` and `from=SlashStatus.dc.html`. A link with `href: '#'` gets `data-board="none"`.

### C.9 SlashSchedule.dc.html, SchedulePage.dc.html · after the current builder ends

- SlashSchedule: each chat link (chats table line 257-258, link line 1341) gets `data-nav="chat"` and `from=SlashSchedule.dc.html`. A link with `'#'` gets `data-board="none"`.
- SchedulePage: each item gets `id="item-<item id>"`. Each chat link (chats table lines 140-147) gets `data-nav="chat"` and `from=SchedulePage.dc.html%23item-<item id>`. A link with `href: '#'` gets `data-board="none"`.

### C.10 Components.dc.html

Replace the entry `'Lens'` with:

```js
['Chat breadcrumb', 'planned', 'The header of each chat page and each agent session page. A chat page shows <block> › <chat>. An agent session page shows its holder chain; a chat agent is no crumb. One back link returns to the page that opened it.', 'Acme Platform › Plan · Data export   [Back to Daily]\nDaily › Engineer · swe@1 › Reviewer · re@1   [Back to Daily]', 'the chat record, the call chain, the origin of the link', 'go back to the origin', 'KanthorD'],
```

Change:

- `'Agent popover'`: sample line `[Stop] [Open in the lens]` becomes `[Stop] [Open the session]`. Acts become `'stop, open the session, go to the approval, start a fresh context (Yumi only)'`.
- `'Agent result card'`: sample line `[Continue in the lens]` becomes `[Open the session]`. Acts become `'open the session, open the agent page'`.
- `'Handoff'`: acts become `'send, cancel, open the chat'`.
- `'Handoff to an agent'`: acts become `'stop, go to the approval, open the session'`.

`home` map:

- Delete `'Lens': ['daily', 'Daily lens']`.
- Add `'Chat breadcrumb': ['shared', 'Feature chat, Plan, Planning fresh, Planning resume, Team, Invite, Agent session']`.
- In each value, replace `Daily lens` with `Daily handoff`.
- `'Agent popover'` and `'Agent result card'`: add `Agent session`.

### C.11 canvas.json

Boards:

- Delete the key `"DailyLens.dc.html"`. Add `"DailyHandoff.dc.html"` with the same `expand`, `h`, `is_interactive`, `w`, `x`, `y`, and the title `"Daily · handoff to a chat or an agent"`.
- `"MissionChat.dc.html"`: the title `"Feature chat · after Apply, with Daily side by side"` becomes `"Feature chat · after Apply, with Needs you of this feature"`.
- Add `"AgentSession.dc.html": { "expand": "fill", "h": 1900, "is_interactive": true, "title": "Agent session · transcript and session composer (planned)", "w": 1440, "x": 10640, "y": 0 }`.
- Daily row, x at y 0: Main 0, DailyDay 1520, SlashStatus 3040, DailyHandoff 4560, SlashPlan 6080, SlashSchedule 7600, DailyAgents 9120, AgentSession 10640, SchedulePage 12160, DailyComponents 13680, Diary 15200 (w 300).
- Note `t1`: `maxW` stays 15500. The row ends at 15500.
- `order`: replace `"DailyLens.dc.html"` with `"DailyHandoff.dc.html"`. Add `"AgentSession.dc.html"` after `"DailyAgents.dc.html"`.

A scan of `canvas.json` of 20:36 finds "lens" in the key, the title and the `order` entry of DailyLens, and in rule 11. It finds "side by side" in the MissionChat title. No other title and no other note holds "lens" or "beside".

Sticky `s1`. Each new text below starts from the rule text of 20:36.

Rule 9, new text:

> 9. One Daily thread per human: Yumi plus the agents that the human invokes, each in its own session and context. The thread runs day by day. The header strip shows Yumi and each invoked session that works, waits for you or compacts. The popover of an invoked session links its agent session page. pi compacts the context of each session by itself near the limit of its context window; the session file keeps each message. A fresh context starts from the Yumi popover and applies to Yumi only. The schedule and the run summary live in Daily. The main view shows today. The diary on the right holds one summary per closed day; a day opens as its full chat.

Rule 11, new text:

> 11. Daily is a router, not a workspace. @ sends a handoff to a chat or an agent: a request plus the context that Daily picks. The chat or the agent works in its own context and returns a result. The handoff card, the result card and the chip popover link the page of that chat or agent session. Yumi keeps the result card of a chat. Yumi reads the result text of an agent only when the human asks. In any chat, the human or an agent can call another agent. A call by an agent waits for a human approval. A schedule item that an agent creates with the grant waits for no approval. /plan <project> <request> creates a feature chat and attaches nothing. Jeremy asks for each resource that the request names (rule 12).

Rule 13: no change.

Rule 15, new text:

> 15. An item that needs the human lives on the project. It shows in its feature chat and in Daily. Daily decides each item that KanthorD can act on inline, with no navigation. A decision in Daily, in its feature chat, on the agent session page or on the Schedule page closes it everywhere and names where it was decided.

Rule 16, new:

> 16. One page shows one chat and one composer. A chat page shows the breadcrumb <block> › <chat>. An agent session page shows its holder chain. One back link returns to the page that opened it.

### C.12 Brainstorm pages · Aelita applies them on PR #492

Worktree `.dev/handoff-ui-preview-2`, folder `docs/brainstorm/`.

- `workbench-service.md:94`: append "The popover of a called session links its agent session page."
- `workbench-service.md:95`, new text: "The agent session page shows every message and tool step of one called session, each tool step in words. A reply on that page is a message of that session, and its composer takes no command. One page shows one chat and one composer."
- `workbench-service.md`, new bullet after line 96: "A chat page shows the breadcrumb `<block> › <chat>`. An agent session page shows its holder chain; a chat agent is no crumb. One back link returns to the message that opened the page. The anchor is the session file entry id of that message. A message of a closed day returns to the page of that day."
- `workbench-service.md:112`: "or a called session from its lens" becomes "or a called session from its agent session page".
- `workbench-service.vocabulary.md:47-51`: delete the entry `## lens`. Add the entry `## agent session page` in its alphabetical place: "The page of one called session: every message and tool step, and one composer. A human replies in it as in the session. The term names no closed set. Ulrich opens the agent session page of the `re@1` session that Yumi called, and reads each tool step."
- `HANDOFF.md:170`: "and the lens of a called session" becomes "and the agent session page of a called session".
- `HANDOFF.md:198`: "the `@` picker and the lens with its chain header" becomes "the `@` picker, the agent session page with its chain breadcrumb, the chat breadcrumb and the back link".
- `review/rulings-addendum.md:48`: "a called session from the lens" becomes "a called session from its agent session page". Lines 92-96 and 104-105: replace each lens button and lens header with the session link and the breadcrumb of B.2.

### C.13 Published preview · Aelita

- Republish the UI preview artifact: remove `DailyLens.dc.html`, add `DailyHandoff.dc.html` and `AgentSession.dc.html`, and send `canvas.json` and each changed board.

---

## D. Acceptance checks

Harness. The boards run in Node under a `DCLogic` stub, as in `h_core.js`, `h_da.js` and `builderb/harness.js`. No browser and no `support.js`.

- New helper `scratchpad/lens/h_nav.js`, built on `h_core.js` (`load`, `parse`):
  - `mount(file, search, hash)`: sets `global.location = { search, hash, href: file + search + hash }`. Stubs `setTimeout` and `clearTimeout` with the flush queue of `builderb/harness.js`. Returns `new C({})`.
  - `html(c)`: walks the `parse` tree with `c.renderVals()`. It expands `sc-for` and `sc-if`, puts each `{{ path }}` value in place and returns the HTML string. It keeps a table from each `onClick`, `onChange` and `onSubmit` value to its function.
  - `click(c, text)`: finds the first `button` or `a` whose text, with tags removed and spaces trimmed, equals `text`. It calls the `onClick` function with `{ preventDefault() {}, currentTarget: null, target: {} }` and flushes the queue. It fails when no element has that text.
  - `send(c, text)`: calls the `onChange` of the `input` in the only `form` with `{ target: { value: text } }`, then the `onSubmit` of that form, then flushes.
  - `links(c)`: returns each `<a …>…</a>` of `html(c)` as its attributes and its text.
- Checks file `scratchpad/lens/checks.js`. Command: `node scratchpad/lens/checks.js`. It prints `PASS Dn` or `FAIL Dn <reason>` per check. It exits with 1 when a check fails.
- Each check fails on the boards of today. "Today" names the cause.

Static checks:

- D1. `grep -ril 'lens' kd-ui/project/*.dc.html kd-ui/project/canvas.json`. Pass: no output, exit code 1. Today: 5 boards and `canvas.json` match.
- D2. `grep -riE 'beside Daily|side by side' kd-ui/project/*.dc.html kd-ui/project/canvas.json`. Pass: no output, exit code 1. Today: `Components.dc.html` and the MissionChat title match.
- D3. `test ! -e kd-ui/project/DailyLens.dc.html && test -e kd-ui/project/DailyHandoff.dc.html && test -e kd-ui/project/AgentSession.dc.html`. Pass: exit code 0. Today: DailyLens exists.
- D4. `JSON.parse` of `canvas.json`. Pass: the set of `boards` keys equals the set of `order` entries. Each key names a file that exists. No title holds "lens". `notes.s1.text` holds "16. One page shows one chat and one composer.", "Yumi keeps the result card of a chat." and "A schedule item that an agent creates with the grant waits for no approval." Today: rule 16 is absent.

Template checks (`parse` of the raw template of each `*.dc.html`):

- D5. One composer. Pass: each board holds at most one `form` that holds a `button` with `type="submit"`. Today: DailyLens, DailyAgents and SlashPlan hold two.
- D6. No form in a side region. Pass: no `aside` and no element with `role="complementary"` holds a `form` or a `textarea`. Today: the lens `aside` of DailyLens, DailyAgents and SlashPlan holds a `form`.
- D7. Chat breadcrumb. Pass: each chat board holds `nav aria-label="Breadcrumb"` with an `ol` of two `li`. The first `li` text is the block. The second `li` has `aria-current="page"` and the chat name. Expected: MissionChat and Plan "Acme Platform" and "Plan · Passkey sign-in"; PlanFresh and PlanResume "Acme Platform" and "Plan · Data export"; Team "Acme Platform" and "Team · capacity"; Invite "Acme Platform" and "Release 2.4 sign-off". Today: no board holds the `nav`.

Rendered checks (`h_nav.js`):

- D8. Back link from the origin. For each chat board, `mount(board, '?from=SchedulePage.dc.html%23item-1')`. Pass: exactly one link has a text that starts with "Back to ". Its text is "Back to Schedule" and its `href` is `SchedulePage.dc.html#item-1`. Then `mount(board, '?from=DailyAgents.dc.html')`. Pass: "Back to Daily", `href` `DailyAgents.dc.html`. Today: Plan, MissionChat, Team and Invite have no back link. PlanFresh and PlanResume show "Back to Daily" with `Main.dc.html`.
- D9. Refused origin. For each chat board, mount with each of `?from=https%3A%2F%2Fexample.org%2F`, `?from=javascript%3Aalert(1)`, `?from=..%2Fx.dc.html` and no query. Pass: the back link text is "Back to Daily" and its `href` is `Main.dc.html`. Today: four boards have no back link.
- D10. Marked links. Boards: Main, DailyHandoff, DailyAgents (each key of `scenarioList`, via `c.setState(c.seed(key))`), DailyDay, SlashStatus, SlashPlan, MissionChat, Team, Invite. Pass:
  - each link whose `href` path is a chat board or `AgentSession.dc.html` carries `data-nav`;
  - each `data-nav="chat"` link has a path in the chat boards or `Main.dc.html`, or `href="#"` with `data-board="none"`;
  - each `data-nav="session"` link has the path `AgentSession.dc.html` and a `scenario` in `called`, `yumi`, `caller`, `chain`, `feature`, `stopped`, `failed`.
  - Today: the links of Main, DailyDay, Team and Invite carry no `data-nav`.
- D11. Origin on each marked link. Same boards and links as D10, less the links with `data-board="none"`. Pass: the decoded `from` matches `^[A-Za-z]+\.dc\.html(#[a-z0-9-]+)?$` and names the current board. When it holds an anchor, `html()` of the current board, mounted fresh, holds an element with that id. Today: no link carries `from`.
- D12. DailyHandoff chat links. `mount('DailyHandoff.dc.html', '')`. Pass: `html()` holds `id="card-h0"`. The seed result card holds a link "Open the chat", `data-nav="chat"`, `href="PlanResume.dc.html?from=DailyHandoff.dc.html%23card-h0"`. Then `click(c, '@Worker V3 build what blocks LB2?')`, `click(c, 'Send')`. Pass: the new result card holds "Open the chat" with `href="#"` and `data-board="none"`. Today: the result card holds the button "Continue here", and the board name is DailyLens.
- D13. DailyAgents session links. For each key of `scenarioList`, seed it, then click each preview control once in list order. After each click, pass:
  - each result card with "Result · ", "Stopped · " or "Failed · " in its title or sender line holds one link "Open the session";
  - a result card with "Not started · " holds no session link and holds "Open the agent page";
  - in the key `call`, after "Approve", "Engineer answers", "Reviewer calls back" and "Result arrives", the Reviewer result card link has `scenario=chain` and the link "Open Engineer · swe@1" has `scenario=caller`.
  - Today: each result card holds a button "Continue in the lens" or "Open in the lens".
- D14. Chip popover keeps the compaction facts. Seed `popover`. `click(c, 'Compaction failed')`. Click the chip whose text starts with "Reviewer · re@1". Pass: the popover section holds "Compaction failed at", "compacts by itself near" and a link "Open the session" with `scenario=called`. Today: the popover holds the button "Open in the lens".
- D15. MissionChat session link. `mount('MissionChat.dc.html', '')`. `click(c, 'Jeremy calls an agent (planned)')`, `click(c, 'Send')`, `click(c, 'Approve')`, `click(c, 'Preview: the result arrives')`. Pass: the result card holds the link "Open the session" with `href="AgentSession.dc.html?scenario=feature&from=MissionChat.dc.html"`. `html()` holds no `aside` other than the one labelled "Needs you in this feature". Today: the result card holds the button "Continue in the lens".
- D16. AgentSession breadcrumb and rail. For each key of B.5, `mount('AgentSession.dc.html', '?scenario=<key>')`. Pass: the `li` texts of the breadcrumb equal the B.5 column, in order. The last `li` has `aria-current="page"`. `renderVals().railPlan` is true only for `feature`. With no query, the key is `called`. Today: the board does not exist.
- D17. AgentSession words. For each key, render. Pass: the text has no match of `/[a-z]+--[a-z]+--[a-z]+/`, no `{"`, no "mission" and no "claim". The key `caller` holds "Asked to hand off to Reviewer · re@1". The key `chain` holds "Request from Engineer · swe@1 · Approved · 16:11". Today: the board does not exist.
- D18. Mirrored approval. Key `caller`. Pass: one approval card with the buttons "Approve" and "Reject". `click(c, 'Approve')`. Pass: an element holds exactly the text matched by `^Approved · \d{1,2}:\d{2}$`, and "Approve" and "Reject" are gone. `global.location.href` keeps its mount value. Mount again, `click(c, 'Decided in Daily')`. Pass: the receipt element holds "Approved · 16:11" and a separate element holds "Decided in Daily." Today: the board does not exist.
- D19. Session composer. Key `called`. Pass: one `form`; its input has the label "Message Reviewer · re@1". `send(c, '/status')`. Pass: an element with `role="status"` holds "Commands run in the Daily composer." and the count of bubbles does not change. `send(c, 'Check rows 12 to 40')`. Pass: one new bubble holds "Check rows 12 to 40"; the chip text holds "works"; the composer shows "Stop"; the page holds no "■" and no other "Stop". `click(c, 'Answer arrives')`. Pass: the popover state line starts with "Idle · last answer ". Today: the board does not exist.
- D20. Main anchor. `mount('Main.dc.html', '', '#needs-b1')`. Pass: `html()` holds `id="needs-b1"`, and the button of that row has `aria-expanded="true"`. Today: Main reads no hash and its rows hold no id.

After step 6 (C.9), add SlashSchedule (each scenario) and SchedulePage to D10 and D11.
