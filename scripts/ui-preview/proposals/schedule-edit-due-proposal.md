# Proposal: edit a schedule item, and the call to action at the due time

## Changes 2026-12-06

Ulrich question and Aelita decision, applied to the boards. This note overrides each earlier section of this file where they differ.

- A Reminder at its due time posts no message. The fired Reminder card is removed from Daily on each board.
- The Reminder becomes a live row in Needs you with Done, Snooze and Edit. The pill count goes up. Edit opens the existing form in the row.
- The Needs you row now offers Edit. The earlier text "the Needs you row offers no Edit" no longer applies.
- The Schedule line reads "<time> · Reminder · <text> · due · in Needs you". After a decision it shows the receipt with its place, as before.
- A fired Status item still posts its status group. A missed act keeps Run now and Cancel on its Needs you row.
- A decision on the row shows the receipt on the row only. The row receipt has no "in Daily" place, because no card exists.
- The creator ("Set by <agent> <time>") shows in the facts of the form of the row.
- Sender rule (Ulrich, 2026-12-06): every message comes from an agent. Yumi sends in Daily, Jeremy in a project or feature chat, and the called agent on its session page. No sender reads KanthorD. A card built from KanthorD state carries the footer "From KanthorD state at <time>". The "No model turn" line is removed.

Date: 2026-12-06 (revision 3). Author: Aelita (sub-agent). Scope: the schedule part of the chat-first UI preview, `canvas.json` sticky `s1`, and the Schedule sections of `workbench-service.md`, `workbench-service.impl.md` and `workbench-service.vocabulary.md`. This proposal edits no board.

Revision 2 applies the first review of `review/schedule-edit-due-review.md`: blockers B1 to B9 and suggestions S1 to S16. It records the ruling of Ulrich on B.7. It follows the coordination with `review/status-components-proposal.md` (section 0.2).

Revision 3 applies the "Revision 2 review" of the same file: B8, B10, B11, B12 and S19 to S22. B12 follows the decision of Aelita of 2026-12-06 (section 0.2).

Base:

- Boards in `scratchpad/kd-ui/project/` on 2026-12-06, after the lens build. `DailyLens.dc.html` is now `DailyHandoff.dc.html`. `AgentSession.dc.html` is new. `DailyReport.dc.html` is deleted, and this proposal names no daily report.
- `canvas.json` of 2026-12-06. Rules 15 and 16 hold the text of the lens build.
- Brainstorm worktree `.dev/handoff-ui-preview-2` at `b1f2c803`, the head of PR #492.

Line numbers are from 2026-12-06. Each reference also names the symbol, because the boards change often.

Owner requests (Ulrich, 2026-12-05):

1. "We did not have a flow to edit a schedule item. Need a design for it."
2. "A schedule item needs to appear as a call to action to the human at its scheduled time. Need a design for it."

## 0. Context

### 0.1 What the boards do today

- `SlashSchedule.dc.html` `edit(id)` (line 904) puts `/schedule <when> <what>` into the composer, with the chip "Editing the reminder for …". `submitEdit` (line 911) parses the composer text. The Yumi card (`agentButtons`, line 1388) uses the same path.
- `SchedulePage.dc.html` `buttonsOf` (line 448) renders Edit as a link to the source chat (line 465). The command text is only in the `title`.
- `DailyAgents.dc.html` renders Edit as `sLink('Edit')`, a link to `SlashSchedule.dc.html` (lines 991-992).
- `workbench-service.impl.md` says "Edit calls `update` with the text after `/schedule` and sends no message."
- No board counts an open schedule item in Needs you. `SlashSchedule.needsCount` (line 661) is `13 - resumed`. `Main.dc.html` Needs you holds 14 engine rows, and its Today card lists open schedule items.
- The `SchedulePage` default preview "Busy week" (clock Sat 5 Dec 16:10) holds three open items: m1, r6 and r1 (`defs`, lines 297-299).

### 0.2 Settled before this revision

- Ruled 2026-12-05 by Ulrich: an open schedule item counts in Needs you. It is a row under "Holds nothing", and it counts in the pill.
- Coordination with the status design (`review/status-components-proposal.md`, in revision):
  - A Status item that fires posts the status group of its scope at once. It has no [Show status] button.
  - The Today's schedule row of a fired Status reads "posted below", with no counts.
  - An open schedule item shows as a Needs you row with its acts. Today's schedule lists it as one line that ends "in Needs you", with no acts.
- Decided 2026-12-06 by Aelita (B12 of the revision 2 review). The status designer applies the same decision.
  - A status group is a snapshot, except its Needs you component.
  - The headline keeps the count at the card time: "16 items need you, 13 of them new" at 08:05.
  - The live list is the Needs you component of the latest status group whose scope is the default scope of the chat (all projects in Daily). It reads the live store, so a due item joins it at its due time: sr1 at 09:00.
  - When the live count differs from the headline count, the heading reads "Needs you · 17 now".
  - Each other Needs you component shows its rows of the card time, each with its live state and receipt. No row freezes.
  - A row of the live list has the id `needs-<id>`. A row of another group has the id `s<seq>-<id>`.
  - One fact stays in one component. Main holds no second live Needs you section.
- Lens build marks stay: `data-nav`, `data-board`, `from=` parameters, row ids `needs-<id>` (Main), `item-<id>` (SchedulePage), `card-0831` (DailyDay).

## A. Edit flow

### A.1 Decisions

- E1. One edit surface: the schedule item form. It opens inline, in place of the body of the card or the row where the human pressed Edit. The same form serves every entry point.
- E2. The form is no composer. It takes no command and sends no message to an agent. A page still shows one chat and one composer (rule 16).
- E3. Entry points: the Schedule page row, the human set card ("Reminder · …", "Status · …"), the agent card "Scheduled by <agent>", the row of the `/schedule` list card, and the fired Reminder card. Today's schedule and the Needs you row offer no Edit.
- E4. At most one form is open on a page. Edit in a second place closes the first form with no change.
- E5. The `/schedule` command always creates a new item. The composer edit path, its chip and `submitEdit` go away.

### A.2 What is editable

| Kind | State | Fields | Layer |
|---|---|---|---|
| Reminder | `scheduled`, `off` | What (1 to 500 characters), When | L1 (When as a repeat: L2) |
| Reminder | `open`, one-off | What, When. A new When gives the item a new due time. | L1 |
| Reminder | `scheduled` with an open run, repeat | What, When. The open run stays open. | L2 |
| Status | `scheduled`, `off` | Status of (target), When | L2 |
| Act | any | No Edit. The human cancels and schedules again. | L4 decides later |
| any | `ended` | No Edit | - |

- The kind never changes. The chat never changes. The form shows the chat as a read-only line: "Chat Daily" or "Chat Acme Platform › Plan · Passkey sign-in".
- An agent card adds the read-only line "Set by Yumi Sat 5 Dec 16:11".
- When accepts the local grammar of `/schedule`: `14:00`, `tomorrow 10:00`, `mon 09:00`, `14 dec 09:00`, `+2h`, `every weekday 08:30`, `cron "30 8 * * 1-5"`. A one-off can become a repeat, and a repeat can become a one-off (L2).
- A change from a repeat to a one-off keeps the open run in `last`. When the one-off fires, the B.4 rule replaces that run.
- The form opens with When set to the resolved form of today (`resolvedWhen`). Hint line under When: `Examples: 14:00, tomorrow 10:00, mon 09:00, every weekday 08:30, cron "30 8 * * 1-5"`.
- Status of holds the text of the target. The server resolves it with the `/status` resolver in the scope of the chat of the item.

### A.3 Preview

- The preview updates at each change of a field. It sits in an `aria-live="polite"` region.
- A refusal shows only on Save or when the field loses focus. While the human types, the preview keeps its last valid lines.
- One-off: "Runs Mon 7 Dec 10:00."
- Repeat (L2): three lines. `<reading> · <pattern>` (`repeatLabel`), `Next: <run> · <run> · <run>` (`nextLine`), `UTC pattern <pattern>` (`utcLine`).
- Repeat of an `off` item: the first and the third line, plus "Turned off. Turn on to start the runs."
- Repeat with an open run: the three lines, plus "The open run of Fri 4 Dec 08:45 stays open."

### A.4 Refusals

The form uses the parser of `/schedule`, so the texts stay the same.

| Input | Refusal text |
|---|---|
| When `25:00` | “25:00” is not a time. Use 14:00, mon, mon 09:00, tomorrow or +2h. |
| When `every month` | “month” is not a repeat. Use every day, every weekday or every mon. |
| One-off more than 30 days ahead, and a past date such as `4 dec 09:00` (it resolves to next year) | Pick a time within 30 days. |
| `cron "30 8 * *"` | “30 8 * *” is not a cron pattern. Use five fields: minute hour day month weekday. Example: cron "30 8 * * 1-5". |
| `cron "*/5 8 * * *"` | The minute takes one number. An item runs at most once an hour. |
| `cron "0 9 31 2 *"` | This pattern runs on no day in the next 30 days. |
| `cron "0 6 1 * *"` at UTC+7 | This pattern has no single UTC pattern. Split it into two items, or pick another hour. |
| What empty | Write the text of the reminder. |
| What over 500 characters | A reminder holds at most 500 characters. |
| Status of with no match | “<text>” names no project, feature or node. |
| Status of with 2 or more matches | “<text>” matches <n> nodes. Type more of the name. |
| Status of outside the chat | “<text>” is outside <chat name>. Use /schedule in Daily. |
| Server: another write changed the item after the form opened | This item changed while you edited it. Check the values and save again. |
| Server: the resolved time is past at save | This time is past. Pick a later time. |

- Save with a refusal sends nothing, keeps the form and moves focus to the field with the refusal. Only that field gets `aria-invalid="true"`, and its `aria-describedby` names the error line.
- After the "changed" refusal, the form keeps the values of the human and takes the new `revision`. The next Save sends again.
- When the new state is `ended` (Done or Cancel in a second place), the form closes and the card shows its receipt. Focus moves to the receipt.

### A.5 Save, stop, receipts

- Save with no field changed closes the form. It writes nothing and shows no receipt.
- The client sends `at` or `cron` only when the When field changed. Save of an open one-off with no change of When changes the text and keeps the run open.
- Save with a change sends one `workbench.schedule_item.update` and no chat message. The card or the row shows the new values and the receipt "Changed · <time>".
- On a fired card with a new When, the old run shows only its old due time. That receipt reads "Changed to <day> <time> · <time>", as "Snoozed to <day> <time> · <time>" does.
- Each other place of the same item renders the new values from the store. Its receipt names the place: "Changed · 16:11 · on the Schedule page", "· in Daily", "· in Plan · Passkey sign-in".
- Stop editing (button) and Esc close the form with no write and no receipt.
- Focus on open: the first field (What or Status of). Focus on close: the Edit button of the same card or row. When the card or the row has no Edit button after Save, focus moves to its receipt. The receipt has `tabindex="-1"`.

### A.6 Who edits

- Only the human who owns the item edits it. An item that an agent created belongs to the human of the run, so that human edits it like an own item.
- No agent edits an item. The schedule grant covers `workbench--schedule_item--create` only, and no update tool exists for a model.
- After an edit, the agent card keeps "Scheduled by Yumi" and adds "Changed · <time>".

### A.7 Concurrency

- The item holds `revision`, an integer. Each write adds 1: create, update, fire, done, snooze, cancel, turn off, turn on.
- `update` carries `expected: { revision }`, the value that the form opened with.
- The server refuses a mismatch with 409 `workbench.schedule_item.changed`. This covers a run that fires during the edit, and an edit of any field in a second tab.
- A one-off that fired during the edit is `open`. The second Save with a new When gives it the new due time and closes the open run as "Changed to …".
- A repeat run that fired during the edit stays open. The second Save changes the item.
- When the item ended during the edit, the form closes (A.4).

### A.8 Keyboard and ARIA

- The form is a `<form>` with `aria-label` and no `role`: "Edit the reminder for Mon 7 Dec 09:00" or "Edit the status of Acme Mobile for Mon 7 Dec 08:30". At most one form is open (E4), so the page holds at most one form landmark.
- Each field has a visible `<label for>`: "What", "Status of", "When". Ids: `edit-what-<item id>`, `edit-target-<item id>`, `edit-when-<item id>`, `edit-error-<item id>`.
- When has `aria-describedby` that names the hint and the preview region. An invalid field adds the error id.
- Enter in a field submits the form. Esc closes it. Tab order: fields, Save, Stop editing.
- Buttons: [Save] (primary), [Stop editing]. Each Edit button keeps its `aria-label` "Edit the <word> for <day> <time>" and gets `aria-expanded`.
- The receipt keeps `role="status"`.

## B. Call to action at the due time

### B.1 Per kind

| Kind | At the due time | Waits for the human | Needs you row | Layer |
|---|---|---|---|---|
| Reminder | The fired card posts in Daily, with the text in quotes. Before the first open of the day, no card posts (written hold). | Yes: state `open`, or `last.open` for a repeat run | Yes, in Holds nothing | L1 |
| Status | The status group of its scope posts at once, with no [Show status] button. Its sender reads "<time> · scheduled status · <scope>". A held Status posts its group after the daily status at the open. | No | No | L2 |
| Act, ran | The receipt card "<Paused or Resumed> · <time>". | No | No | L4 |
| Act, not run | The card "Not run · <time>" with the cause. | Yes, state `open` | Yes, in Holds nothing | L4 |
| Act, missed (KanthorD stopped) | The card "Not run · <time>", "KanthorD was not running at <time>. It started at <time>." | Yes, state `open` | Yes, in Holds nothing | L4 |

- An act runs at its due time with no approval at that time. The human confirmed it at create ("Schedule this act?"). This follows the L4 rules as written. L4 starts after Ulrich rules the identity that runs a timed act.
- A browser notification is out of scope. No page plans one.

### B.2 Places

- The fired card posts only in the newest Daily session of the human, as written. A card of an item from a project chat or a feature chat adds [Open the chat].
- Needs you reads each item with state `open` or with `last.open`. The row counts in the Daily pill. It also counts in the pill of its chat, when that chat is a project chat or a feature chat.
- The Needs you row: badge "Reminder" or "Not run · scheduled act". Title: the text in quotes, or the act in words. Sub line: the chat, or "Daily". "since <time>", or "since <day>" for an earlier day.
- A Daily Reminder has no project. Its row shows under the project filter "All" only. An act shows under the project of its target.
- Today's schedule lists an open item as one line that ends "in Needs you". The line has no acts. After a decision, the line shows the receipt with the place.
- Today's schedule lists a fired Status as one line that ends "posted below". The line has no counts.
- The Schedule page lists the item in "Open". The `/schedule` list card lists it in "Open".
- The Needs you row and the Open row show from the due time, because they read the store. This holds also before the first open of Daily.

### B.3 Acts

| Place | Reminder, one-off | Reminder, repeat run | Act not run | Act missed |
|---|---|---|---|---|
| Fired card | [Done] [Snooze to <time>] [Edit] | [Done] [Edit] | [Open in <feature>] [Done] | [Run now] [Cancel] |
| Needs you row | [Done] [Snooze to <time>] | [Done] | [Done] | [Run now] [Cancel] |
| Schedule page Open row | [Done] [Snooze to <time>] [Edit] | [Done] [Edit] [Turn off] [Cancel] | [Done] | [Run now] [Cancel] |
| `/schedule` list Open row | [Done] [Edit] | [Done] [Edit] | [Done] | [Run now] [Cancel] |
| Today's schedule line | none | none | none | none |

- A source chat other than Daily adds [Open the chat] to the fired card and to the Needs you row.
- Snooze keeps one choice and the written rule: before 14:00 local, 14:00 of that day; else 09:00 of the next day. Edit sets any other time.
- A repeat run has no Snooze. The item holds one `due_at`, and the next run comes at its time.

### B.4 Nobody acts

- An open item stays open. KanthorD posts no second card and no reminder of the reminder.
- At the day end, an open item carries to the next day, marked with its source day (rule 14). Today's schedule lists it in "Still open from earlier days". The Needs you row shows "since Fri".
- One item holds at most one open run. When the next run of a repeat item fires and the previous run is open, the new run replaces it. The old card and the old Today's schedule line show "Next run posted · <day> <time>". The Needs you row stays one row, with the new due time.

### B.5 Missed runs

- The human did not open Daily: Today's schedule lists each fired item in "Fired before you opened Daily". An open item reads "in Needs you". Example: "07:30 · Resume Crash detail screen · Not run · in Needs you".
- KanthorD was stopped: the item posts at the next start with the late mark, as written. One banner per start. A late act does not run. It is `open` with the result `missed`.

### B.6 One decision closes each place (rule 15)

- Done, Snooze, Edit, Run now and Cancel write the store once. The result holds the code, the time and the place. For a repeat run, `last` holds them.
- The place of the decision shows "<Result> · <time>". Each other place shows "<Result> · <time> · <place>".
- Place words: "in Daily" (a card of the Daily thread), "in Needs you", "on the Schedule page", "in <chat name>" (the `/schedule` list of a chat).
- Example: Done on the Needs you row at 09:13 gives "Done · 09:13" on the row and "Done · 09:13 · in Needs you" on the fired card. The pill drops by 1.
- Done on an open item ends it with the result Done. The Completed row keeps the cause of the fire as its reason line.

### B.7 Needs you count

Ruled 2026-12-05 by Ulrich: an open schedule item counts in Needs you. It is a row under Holds nothing, and it counts in the pill.

- The count is the engine items plus the open schedule items.
- At 16:10 the world holds no open schedule item, so "Needs you · 13" at 16:10 stays on every board. The Schedule page story closes the three morning items before 16:10 (C.3): r1 Done at 09:13, m1 Cancel at 09:14, the Fri run of r6 Done at 09:15. m1 runs no act, so Crash detail screen stays Paused at 16:10, as SlashStatus, SlashSchedule and the Main row "Paused · environment × 2" show.
- The morning counts: 15 at 07:00 (14 engine items and the Fri run of r6), 16 at 08:05 (and m1, missed at 07:30), 17 at 09:12 (and r1, due 09:00).
- Decided 2026-12-06 by Aelita: the headline of a status card keeps the count at the card time. The Needs you component of the latest status group of the default scope of the chat is the live list (section 0.2). The 08:05 daily status reads "16 items need you" in its headline and "Needs you · 17 now" in its component at 09:12.
- `SlashSchedule` after Jump: the pill adds each open item. Scenario "day" reads 13 at 10:12, not 12. Scenario "fails" reads 13. Scenario "late" reads 15.

### B.8 Layers

- L1: the form for a one-off Reminder, the fired Reminder card with Edit, the Needs you row, the Open row, Today's schedule lines, Done and Snooze, the receipts with the place, `revision`.
- L2: When as a repeat, the 3-run preview and the UTC pattern, Status of, the repeat run rule of B.4, the Status post.
- L3: Edit on the agent card.
- L4: the act rows (not run, missed, Run now).

## C. Board changes

All changes keep the board rules: no code comment, `type="button"`, `aria-label` from data, a hint attribute on each `sc-if` and `sc-for`. Each change keeps the lens marks of section 0.2.

### C.1 Shared form contract

Each board that offers Edit holds the same methods, the same render shape and the same time parser.

- Parser: copy this full set from `SlashSchedule.dc.html` without a change. A board keeps a member that it already holds when that member is equal.
  - Methods: `parseClock`, `parseWhen`, `parseCronWhen`, `whenError`, `nextOccurrence`, `repeatCommand`, `shortcutOf`, `dk`, `dayStart`, `pad`, `parseField`, `cronValue`, `parseCron`, `cronDayOk`, `cronRuns`, `utcPattern`, `fmtSet`.
  - Preview methods: `nextRuns`, `runLabel`, `nextLine`, `readingOf`, `repeatLabel`, `utcLine`, `clockOf`, `dayOf`, `longOf`.
  - Constants of the constructor: `base`, `minute`, `hour`, `dayMs`, `dayNames`, `dayKeys`, `monthNames`, `monthKeys`, `rules`, `horizon`, `zoneOffset`, `notTime`, `notRepeat`, `minuteError`, `utcError`, `noRunError`, `cronExample`.
  - `SchedulePage` lacks `dk`, `dayStart`, `rules`, `horizon` and the parse methods. `DailyAgents` and `Main` lack the full set.
- State: `editId` (item id or null), `editPlace` (a string that names the card or the row), `draft: { text, target, when }`, `editRev`, `editError`, `editField` (the field with the refusal).
- Methods: `openEdit(id, place)`, `editField(name, value)`, `saveEdit()`, `stopEdit()`. `escape()` calls `stopEdit()` when `editId` is set.
- A card or a row with the open form renders `hasForm: true` and:

```
form: {
  aria, hasText, text, onText, textId, textInvalid,
  hasTarget, target, onTarget, targetId, targetInvalid,
  when, onWhen, whenId, whenHint, whenInvalid,
  facts: [{ text }],
  preview: [{ text, style }],
  hasError, error, errorId,
  onSubmit, onStop
}
```

- Each `*Invalid` value is `'true'` or `'false'`.
- Template block (one copy per board, inside the card or the row): `<sc-if value="{{ x.hasForm }}" hint-placeholder-val="{{ false }}"><form aria-label="{{ x.form.aria }}" onSubmit="{{ x.form.onSubmit }}">`. Inside: a label and an input for What (`sc-if x.form.hasText`), Status of (`sc-if x.form.hasTarget`) and When, each with `aria-invalid`. Then the `facts` lines, the preview `<div aria-live="polite">`, the error line with `id="{{ x.form.errorId }}"`, `<button type="submit">Save</button>` and `<button type="button" onClick="{{ x.form.onStop }}">Stop editing</button>`.

### C.2 `SlashSchedule.dc.html`

Edit:

- Delete `edit(id)` (line 904), `submitEdit(raw)` (line 911), the line `if (this.state.editId) { this.submitEdit(raw); return; }` of `submit()` (line 944), the chip block of the template (lines 213-219, `aria-label="Editing"`), and `hasChip`, `chipText`, `onChipRemove`, `hasEditError`, `editError` of `renderVals` (lines 1574-1576). `escape()` (line 1234) calls `stopEdit()`.
- Add the C.1 methods. `saveEdit()` reuses `parseWhen`, `whenError`, `parseWhat`, `resolveTarget` and the 30-day check of `parseInput`. It keeps the kind. It writes `item.text` or the target, then `item.at` and `item.repeat` only when When changed, then `item.receipt = 'Changed · ' + clock`. It adds no turn. SlashSchedule holds no `rev`, because no check of this board reads it. The concurrency preview is on `SchedulePage` only.
- `saveEdit()` on an item with `openOcc`, no repeat and a changed When: close the occ with `occ.receipt = 'Changed to ' + longOf(at) + ' · ' + clock`. Set `item.openOcc = null` and `item.state = 'scheduled'`.
- Store `item.receiptPlace` with each human act. The other places add " · in Daily", " · in Needs you" or " · in <listIn>" when the place differs.
- `itemButtons` (line 1320) and `agentButtons` (line 1388): Edit calls `this.openEdit(item.id, 'turn:' + t.id)`. The list rows (`upRows`, `openRows`, lines 1486-1490) use `'list:' + t.id`.
- `itemCard`, `firedCard` and the list rows render `hasForm` and `form` when `s.editPlace` names that place.

Due:

- `occButtons` (line 1330), type `reminder`: [Open the chat] (when the chat is not Daily), [Done], [Snooze to <time>] (one-off only), [Edit].
- `occButtons`, type `status`: delete [Show status].
- `fireEvent` (line 1123), type `status`: feed one `statusCard` turn, the turn kind of `showStatus` (line 1041), with `target` set to the scope of the item, no `cmd` and `scheduled: true`. Its sender rest reads "<time> · scheduled status · <scope>". The fired title card "Status · <target> · due <time>" goes away.
- `openDaily` (line 1101): for each held occ of type `status`, feed that `statusCard` turn after the summary card, so after the whole daily status (Today card and summary card).
- `openRows` of the list card, type `missed`: [Run now] [Cancel], as `occButtons` gives.
- `fireEvent` (line 1123), type `reminder`: when `item.openOcc` names an open occ, set its `receipt = 'Next run posted · ' + longOf(due)` and `closed = true` before the new occ opens.
- `openDaily` (line 1101) and `occRowText`: a row of an open occ ends "in Needs you". A Status row reads `<time> · Status · <target> · posted below`. A ran act keeps "<Paused or Resumed>". `groupRows` gives each Today's schedule row no buttons. A row shows its receipt after a decision.
- `needsCount(st)` (line 661): `13 - resumed + open`, with `open` the count of occs where `occIsOpen` is true. In a project chat or a feature chat: `cfg.pill` plus the open occs of the items of that chat.
- `needRows` (line 654): count each open item of a project chat in its project line. Add the line "Daily · <n> · Reminder <n>" for open Daily items. Under the lines, add one row per open occ: "<kind> · <subject> · <chat> · since <time>", with the Needs you acts of B.3. Done on that row sets the place `needs`. Template: the Needs you panel (lines 63-69).

### C.3 `SchedulePage.dc.html`

Seed (B1, B3):

- `defs` "Busy week" (clock Sat 5 Dec 16:10) closes the three morning items:
  - r1: `state: 'ended'`, `result: { code: 'done', at: stamp(5, 9, 13) }`.
  - m1: `state: 'ended'`, `result: { code: 'canceled', at: stamp(5, 9, 14) }`. Keep `note` and `cause`. Crash detail screen stays Paused.
  - r6: no `lastOpen`.
  - e3: `result: { code: 'done', at: stamp(4, 9, 5), found: 'Executing', expected: 'Paused' }`.
- The Completed reason line comes from `found` and `expected`, or from `note`, whatever the result code.
- Add the preview "Sat 09:12": key `morning`, clock `stamp(5, 9, 12)`. Its seed is the seed of today: m1 `open` with `missed`, r6 with `lastOpen` Fri 08:45, r1 `open`, e3 as above. `previewDefs` (line 548) becomes `[['busy', 'Busy week'], ['morning', 'Sat 09:12'], ['empty', 'Empty']]`.
- `seed(key)` (line 319) takes the clock of the key.
- Each item gets `rev: 0`.

Edit:

- `buttonsOf` (line 448): replace the Edit `link(...)` (line 465) with `btn('Edit', () => this.openEdit(i.id, 'page'), 'Edit the ' + word + ' for ' + at)`. Offer Edit for `scheduled` and `off` Reminder and Status rows, for an `open` one-off Reminder, and for a repeat with `lastOpen`.
- Open rows: an `open` one-off Reminder [Done] [Snooze to <time>] [Edit]. A repeat with `lastOpen`: [Done] [Edit] [Turn off] [Cancel].
- `row()` (line 482): add `hasForm` and `form`. Template: add the C.1 block inside the `<article id="{{ r.domId }}">` (line 66).
- Add the C.1 parser and methods. `resolvedWhen` (line 367) gives the start value of When. Delete `commandOf` (line 376) when no reader remains.
- Concurrency preview: inside the open form, a dashed button "Preview: <time> arrives" (`form.hasFire`, `form.onFire`), styled as the Main button "Preview: the merges arrive". It sets `clock` to the item due time, moves the item to `open` and adds 1 to `rev`. It shows only for an item due today.
- `saveEdit()` refuses when `rev` differs from `editRev`. Text: "This item changed while you edited it. Check the values and save again." A refused save keeps the clock and takes the new `rev`.

### C.4 `Main.dc.html`

Run after the lens build, which is done. If the status rework of `status-components-proposal.md` lands first, apply the Needs you rows to the live Needs you component of the 08:05 daily status and the lines to its Today's schedule component. Main then holds no second live Needs you section (section 0.2).

- `this.items` (line 235): add three rows, each `sec: 'none'`, `quick: true`, `count: 1`. `row()` gives each the id `needs-<id>` and each chat link `data-nav="chat"` and the `from=Main.dc.html%23needs-<id>` parameter, as for the other rows.
  - `sr1`: badge "Reminder", title "“Reply to the Bakery client about the footer copy”", project "Bakery client › Site refresh", since "since 09:00", facts ["Set Fri 4 Dec 17:30 in Bakery client › Site refresh."], acts [act('Done', 'Done'), act('Snooze to 14:00', 'Snoozed to Sat 5 Dec 14:00'), chat('Open the chat', '#')].
  - `sr6`: badge "Reminder", title "“Check the LA7 run in Worker V3 build”", project "KanthorD › Worker V3 build", since "since Fri", facts ["Repeats every weekday 08:45. Next run Mon 7 Dec 08:45."], acts [act('Done', 'Done'), chat('Open the chat', '#')].
  - `sm1` (L4): badge "Not run · scheduled act", title "Resume Crash detail screen", project "Acme Mobile › Crash triage", since "since 07:30", facts ["KanthorD was not running at 07:30. It started at 07:50.", "It paused after 3 of 3 failures. One more failure pauses it again."], acts [act('Run now', 'Resumed', 'Resume Crash detail screen now? It is Paused at attempt 1. It goes to Available.', 'Resume'), act('Cancel', 'Canceled')].
- The count reads 17 at 09:12. In the status rework, these rows live in the live list: the Needs you component of the latest status group of all projects on Main, the 08:05 daily status. Its heading reads "Needs you · 17 now" at 09:12, because the headline keeps "16 items need you". Its rows keep the ids `needs-<id>`. The Main pill "Needs you · 17" links to `#needs-you`. A row of another status group uses the id `s<seq>-<id>` and shows its live state and receipt.
- The 07:00 text (line 67), while it exists: "14 items need you." becomes "15 items need you."
- Today's schedule (lines 134-145, `section aria-label="Today’s schedule"`), first section row: "07:30 · Resume Crash detail screen · Not run · in Needs you". Last section row: "Fri 4 Dec 08:45 · Reminder · “Check the LA7 run in Worker V3 build” · in Needs you". The rows hold no buttons.
- The 09:00 reminder card (`section aria-label="Reminder"`, lines 150-154): render the buttons from data `reminderButtons`: [Open the chat] [Done] [Snooze to 14:00] [Edit]. The link keeps `data-nav="chat"` and `data-board="none"`. Edit opens the C.1 form in the card. Delete `reminderOpen`, `onReminderDone`, `onReminderSnooze` (line 418 and after) when no reader remains.
- Rule 15: `sr1` and the 09:00 card share one decision. The place of the decision shows "<Result> · 09:13". The other place adds " · in Daily" or " · in Needs you".
- Line 62: "1 item carried to today" becomes "2 items carried to today".

Values for the status design (`h_status.js` M1c and M1d), with the decision of section 0.2:

- The 08:05 headline (snapshot) counts 16 items: "16 items need you, 13 of them new." The Fri run of r6 opened before Fri 16:52, so it is not new. M1c expects that text.
- The Needs you component (live at the board time 09:12) counts 17 items: Acme Platform 9, Acme Mobile 5, KanthorD 2, Bakery client 1. M1d expects "Needs you · 17 now" after the 08:05 sender.
- Filter options at 09:12: "All · 17", "Acme Platform · 9", "Acme Mobile · 5", "KanthorD · 2", "Bakery client · 1".
- The component shows 10 rows, then "and <n> more" with Show all. At 08:05 it holds 13 rows (11 engine rows, sr6, sm1): "and 3 more". From 09:00 the live component adds sr1, so at 09:12 it holds 14 rows: "and 4 more".

### C.5 `DailyAgents.dc.html`

- The `isSched` render (lines 989-992): replace `sLink('Edit')` with `sBtn('Edit', () => this.openEdit(x.id, 'card'))`. Render `hasForm` and `form` in the `isSched` section (template from line 173). Save writes `x.title` and `x.text`, and `x.receipt = 'Changed · ' + stamp(clock)`.
- Add the C.1 parser and methods.
- Delete `sLink` when no reader remains.

### C.6 `DailyDay.dc.html`

- After the block `id="card-0831"` (lines 59-63), add the fired card of 08:45: sender "KanthorD · 08:45 · reminder (planned) · KanthorD › Worker V3 build", text "Check the LA7 run in Worker V3 build. Still open. It carries to Needs you of Sat 5 Dec."
- The 09:00 act entry (lines 70-72): add the receipt "Done · 09:05".
- "What happened" (line 34): "Needs you held 9 items, all decided by 08:20." becomes "Needs you held 12 items. 10 were decided, and 2 carry to Sat 5 Dec." The 07:00 card "Needs you · 9 items · all decided by 08:20" stays, because it is the morning queue.
- Day summary "Carried to Sat 5 Dec" (line 36): add "Reminder “Check the LA7 run in Worker V3 build”, due 08:45, still open."
- `Diary.dc.html` entry `fri4` (line 41): meta "1 carried to Sat" becomes "2 carried to Sat".

### C.7 `Components.dc.html`

- Add the row after "Agent schedule card" (line 77):
  `['Schedule item form', 'planned', 'Edit opens this form in place of the card or the row. The fields are What or Status of, and When. The preview shows the next run, or the next 3 runs and the UTC pattern of a repeat. Save shows Changed and the time. Esc closes it with no change.', 'Edit the reminder for Mon 7 Dec 09:00\nWhat  Review the LA7 exit gate result\nWhen  mon 10:00\nRuns Mon 7 Dec 10:00.\n[Save] [Stop editing]', 'the schedule item', 'save, stop editing', 'KanthorD, no model turn']`
- Add the row after it:
  `['Fired schedule item', 'planned', 'A Reminder at its due time, or an act that did not run. It waits for the human in Needs you, on its card in Daily and on the Schedule page. Today’s schedule lists it as one line. A decision in one place closes it in each place.', 'KanthorD · 09:00 · schedule\nReminder · due 09:00\n“Review the LA7 exit gate result”\n[Done] [Snooze to 14:00] [Edit]', 'the open schedule item', 'done, snooze, edit; run now and cancel for a missed act', 'KanthorD, no model turn']`
- `home` (line 101): add `'Schedule item form': ['daily', 'Daily, Slash schedule, Schedule page, Daily agents']` and `'Fired schedule item': ['daily', 'Daily, Slash schedule, Schedule page']`.
- "Needs you" row (line 92): the purpose starts "Every item that waits for the human, read from the engine and the schedule at render time." The data column ends ", open schedule items". The acts column ends ", schedule done, schedule snooze".

### C.8 `canvas.json` sticky `s1`

Rule 4, new text:

> 4. Each act button maps to one human act of the engine (unblock, override, discard, resume, finding decide, follow-up decide, inbox done) or of the schedule (planned). An agent with the schedule grant creates a schedule item at once, with no approval. The card posts in Daily, says "Scheduled by <agent>" and offers Edit and Cancel. Edit opens one form in the card or the row: the text or the status target, and When. The form shows the next run, or the next 3 runs and the UTC pattern of a repeat. Save shows "Changed · <time>". Esc closes the form with no change. An act has no Edit. The client sends each time to the server in UTC. A repeat item goes as one UTC pattern, and its local time moves one hour at a daylight saving change. A local pattern with no single UTC pattern is refused.

Rule 14: change "read from the engine." to "read from the engine and the schedule." Append after "To come back to a thread, use Snooze on its row.":

> A schedule item that fired and waits for the human is a row of Holds nothing: a Reminder, or an act that did not run. A Status waits for no human.

Rule 15, new text on the current base (lens build):

> 15. An item that needs the human lives on the project. It shows in its feature chat and in Daily. Daily decides each item that KanthorD can act on inline, with no navigation. A decision in Daily, in its feature chat, on the agent session page or on the Schedule page closes it everywhere and names where it was decided. A schedule item that waits for the human shows in Needs you, on the Schedule page and in the schedule list of its chat. A Daily Reminder has no project and shows under the filter All. An act shows under the project of its target.

Rules 11 and 16: no change.

## D. Acceptance checks of the boards

Harness: a new `scripts/ui-preview/h_edit_due.js` in node.

- It loads each board with `load` of `h_core.js`, which reads the board file.
- It drives `SlashSchedule` with `mk`, `clickBtn` and `type` of `h_scn.js`. First change `h_run.js` lines 4-6: read the script and the template of `kd-ui/project/SlashSchedule.dc.html` with absolute paths, in place of `sched_script.js` and `sched_tpl.html`. That change also moves each harness that requires `h_scn.js`.
- It reads visible text with the `render` function of `h_status.js` (copy it or export it).
- Each check walks the template with `check` of `h_core.js` and needs 0 missing references.

Command: `node scripts/ui-preview/h_edit_due.js`. Pass: it prints `edit-due fails 0 missing 0` and exits 0. Each check below fails on the boards of today and passes after section C.

`ev(v)` means `{ target: { value: v } }`. `submit` means `{ preventDefault() {} }`.

### SlashSchedule

- S1 (L1). Fixture `mk('reminder')`. Press Edit on the set card. Pass: `state.input === ''`, `renderVals().hasChip === undefined`, the set card has `hasForm === true`, `form.text` equals the sample, `form.when === 'mon 09:00'`, `form.preview[0].text === 'Runs Mon 7 Dec 09:00.'`.
- S2 (L1). After S1, `form.onWhen(ev('mon 10:00'))`, then `form.onSubmit(submit)`. Pass: the item `at` is Mon 7 Dec 10:00, the card title is "Reminder · Mon 7 Dec 10:00", the receipt is "Changed · 16:11", `hasForm === false`, the turn count equals the count before Edit.
- S3 (L1). Fixture `mk('reminder')`. Edit, `form.onText(ev('Other text'))`, `form.onStop()`. Pass: the item text equals the sample, no receipt, `hasForm === false`. Again with `c.escape()` in place of `onStop`: the same result.
- S4 (L1). Fixture `mk('reminder')`. Edit, then each value and Save. Pass: When `25:00` gives "“25:00” is not a time. Use 14:00, mon, mon 09:00, tomorrow or +2h." with `whenInvalid === 'true'` and `textInvalid === 'false'`. When `20 jan 09:00` gives "Pick a time within 30 days.". What `''` gives "Write the text of the reminder." with `textInvalid === 'true'`. The item stays the same, and the form stays open.
- S5 (L2). Fixture `mk('repeat')`. Edit on the card "Status · Acme Mobile · every weekday 08:30". Pass: `form.when === 'every weekday 08:30'`, `form.target === 'Acme Mobile'`, `form.hasText === false`. `cron "0 6 1 * *"` gives the UTC refusal text. `cron "*/5 8 * * *"` gives "The minute takes one number. An item runs at most once an hour." `cron "0 9 31 2 *"` gives "This pattern runs on no day in the next 30 days." `cron "30 9 * * 1-5"` gives the preview `every weekday 09:30 · 30 9 * * 1-5` | `Next: Mon 7 Dec 09:30 · Tue 8 Dec 09:30 · Wed 9 Dec 09:30` | `UTC pattern 30 2 * * 1-5`.
- S6 (L3). Fixture `mk('agent')`. Edit on "Scheduled by Yumi". Pass: `form.facts` holds "Set by Yumi Sat 5 Dec 16:11". When `tue 09:00` and Save: the first line is "Reminder · Tue 8 Dec 09:00", and the receipt is "Changed · 16:12".
- S7 (L1). Fixture `mk('list')`. Press Edit on the list row of "Check the passkey copy with Hoa". Pass: that list row has `hasForm === true`, and no set card has `hasForm === true`.
- S8 (L1). Fixture `mk('reminder')`, Jump. Pass: the fired card buttons are `Done,Snooze to 14:00,Edit`, and `pillLabel === 'Needs you · 14'`. Press Done. Pass: receipt "Done · 09:01", pill "Needs you · 13".
- S9 (L1). Fixture `mk('reminder')`, Jump. Edit on the fired card, When `15:00`, Save. Pass: the fired card receipt is "Changed to Mon 7 Dec 15:00 · 09:01", the item is `scheduled` at Mon 7 Dec 15:00, pill "Needs you · 13". Second fixture: Edit, What `New text` only, Save. Pass: the item is still `open` with due 09:00, and the text is "New text".
- S10 (L1). Fixture `mk('reminder')`, Jump, open Needs you. Pass: `needRows` holds the line "Daily · 1 · Reminder 1" and one row "Reminder · “Review the LA7 exit gate result before the Monday sync” · Daily · since 09:00" with the buttons `Done,Snooze to 14:00`. Press Done on that row. Pass: the row receipt is "Done · 09:01", and the fired card receipt is "Done · 09:01 · in Needs you".
- S11 (L1). Fixture `mk('day')`, Jump. Pass: `pillLabel === 'Needs you · 13'`. Fixture `mk('late')`, Jump. Pass: `pillLabel === 'Needs you · 15'`.
- S12 (L2). Fixture `mk('reminder')`, `type(c, '/schedule every day 09:00 Stand-up notes')`, Jump. Pass: exactly one open occ of that item. The Today's schedule row of its Sun 6 Dec 09:00 run shows the receipt "Next run posted · Mon 7 Dec 09:00". `pillLabel === 'Needs you · 15'`.
- S13. Template: `SlashSchedule.dc.html` holds no "Editing the " text and no `submitEdit`. The form block holds `<form aria-label="{{`, no `role="group"` on a form, `aria-live="polite"` and `aria-invalid="{{`.
- S14 (L1, L2). Fixture `mk('day')`, Jump. Pass: the Today's schedule rows read "08:30 · Status · Acme Mobile · posted below", "09:00 · Reminder · “Review the LA7 exit gate result before the Monday sync” · in Needs you" and "09:00 · Resume Crash list screen · Acme Mobile › Crash triage · Resumed". Each row has 0 buttons. The turn right after the summary card is a status card of Acme Mobile, with the sender rest "10:12 · scheduled status · Acme Mobile" and no `cmd`. The board renders no button "Show status".
- S15 (L4). Fixture `mk('late')`, Jump, `/schedule` typed. Pass: the Open row of the missed act has the buttons `Run now,Cancel`.

### SchedulePage

- P0 (B1). Fixture `pickPreview('busy')`. Pass: the group "Open" is absent, "Ongoing · 11", "Completed · 7". The Completed chips read `Canceled,Done,Done,Done,Done,Posted,Canceled`. The row of "Resume Crash list screen" has the reason "Crash list screen is Executing, not Paused." The row of "Resume Crash detail screen" has the reason "KanthorD was not running at 07:30. It started at 07:50."
- P1 (L1). Fixture `pickPreview('morning')`. Row r4 ("Review the LA7 exit gate result before the Monday sync"). Pass: its Edit is a button (`isButton === true`). Press it. Pass: the row has `hasForm === true` and `form.when === 'mon 09:00'`.
- P2 (L1). After P1, When `mon 11:00`, Save. Pass: `whenMain === 'Mon 7 Dec 11:00'`, receipt "Changed · 09:13".
- P3 (L1). Fixture `morning`. Row r2 ("Send the capacity numbers to Minh", Sat 18:00). Edit, When `19:00`, press `form.onFire`, Save. Pass: `form.error === 'This item changed while you edited it. Check the values and save again.'`, r2 is `open`, and the clock reads 18:00. Save again. Pass: r2 is `scheduled` at Sat 5 Dec 19:00, receipt "Changed to Sat 5 Dec 19:00 · 18:01".
- P4 (L1, L2). Fixture `morning`. Pass: row r1 buttons are `Done,Snooze to 14:00,Edit`. Row r6 buttons are `Done,Edit,Turn off,Cancel`.

### Main

- M1 (L1, L4). Read the live list: the Needs you component of the latest status group of all projects on Main (before the status rework: the section "Needs you"). Pass: `openCount === 17`, the heading reads "Needs you · 17 now" (before the status rework: "Needs you · 17"). Its section "Holds nothing" holds two rows with the badge "Reminder" and one with "Not run · scheduled act". Their row ids are `needs-sr1`, `needs-sr6` and `needs-sm1`. After the status rework, the pill "Needs you · 17" links to `#needs-you`.
- M2 (L1). In the same live Needs you component, call the Done of `reminderButtons`. Pass: the card receipt is "Done · 09:13", the row `needs-sr1` is done with the receipt "Done · 09:13 · in Daily", `openCount === 16`. New fixture: press Done on the row `needs-sr1`. Pass: the card receipt is "Done · 09:13 · in Needs you".
- M3 (L1). Pass: `reminderButtons` labels are `Open the chat,Done,Snooze to 14:00,Edit`, and the link has `data-nav="chat"`. The rendered section "Today’s schedule" holds "07:30 · Resume Crash detail screen · Not run · in Needs you" and "Fri 4 Dec 08:45 · Reminder · “Check the LA7 run in Worker V3 build” · in Needs you", and no button.

### DailyAgents

- A1 (L3). Fixture `seed('approvals')`. Pass: the Edit of the schedule card is a button. Press it. Pass: the card has `hasForm === true` and `form.when === 'mon 09:00'`.

### Components, canvas.json and the parser copies

- K1. `new C({ scope: 'daily' }).renderVals()` does not throw, and `items` holds the names "Schedule item form" and "Fired schedule item". The "Needs you" purpose holds "read from the engine and the schedule".
- K2. `JSON.parse(fs.readFileSync(dir + 'canvas.json'))`: `notes.s1.text` holds "Edit opens one form in the card or the row", "read from the engine and the schedule" and "A Daily Reminder has no project and shows under the filter All. An act shows under the project of its target."
- K3. `C.prototype.parseWhen.toString()`, `C.prototype.parseCronWhen.toString()` and `C.prototype.whenError.toString()` are each the same on `SlashSchedule`, `SchedulePage`, `DailyAgents` and `Main`. On each of the four boards, `new C({})` then `parseWhen(['every', 'weekday', '08:30'], c.base + 16 * c.hour)` answers `ok: true` and does not throw.

### Regression

Rewrite these harness lines, then run each harness:

- `h_cron.js` lines 56-66: form checks in place of the composer round trip. Open the form on the item, and check that `form.when` equals `cron "30 8 * * 1,3,5"` without a change. Save `cron "0 7 * * 1-5"`, and the item holds `raw: true`. Save `every weekday 07:00`, and `form.when` then reads `every weekday 07:00`. Save `cron "0 7 * * *"`, and `form.when` keeps the cron form. Save `cron "99 7 * * *"`, and `form.error` holds "is not a cron pattern".
- `h_cron.js` lines 96-97: the agent card Edit opens the form, and `form.when === 'mon 09:00'`.
- `h_rev.js` line 5: "Needs you · 13". The "B1 counts" assert reads the status card that the fire posts after the summary card ("1 is paused and 1 is blocked"), in place of `/0 run · 1 paused · 1 blocked/` on the dump. Lines 34 and 36 (S11 and S12): use `openEdit`, `editField`, `saveEdit` and `form.hasError`.
- `h_ui.js` lines 14-24: delete them. They call `edit()` and `onChipRemove`.
- `h_da.js` line 11: replace "Edit links to the Slash schedule board" with check A1.
- `h_tabs.js` line 28: `Today,Next 7 days,Later` for "Busy week". Add a check on `morning` for `Open,Today,Next 7 days,Later`.
- `h_tabs.js` line 39: "Ongoing · 11" and "Completed · 7". Line 45: `Canceled,Done,Done,Done,Done,Posted,Canceled`. Line 46: read the reason of the row of "Resume Crash list screen".
- `h_tabs.js` lines 92 and 94: open the form, and check `form.when === 'cron "30 8 * * 1,3,5"'` and `form.when === 'every weekday 08:30'`.
- `h_rev.js` line 39: read the status card that the fire posts (C.2), in place of a press of "Show status".
- `h_cron.js` lines 83-84: after the "repeat" Jump, expect two turns of kind `statusCard` with `scheduled: true`, in place of two turns of kind `fired`.
- `h_cron.js` lines 104-108: use `openEdit` and `saveEdit` with `cron "0 9 * * 1-5"` on the agent card.

Then: `node h_cron.js`, `h_tabs.js`, `h_da.js`, `h_main.js`, `h_rev.js`, `h_ui.js`, `node harness.js kd-ui/project/SchedulePage.dc.html`, and `builderb/harness.js` on the chat boards. Pass: 0 fails and 0 missing each.

## E. Brainstorm page changes (for PR #492)

### E.1 `workbench-service.md`, section Schedule

Add after the bullet "In a project chat, `status` with no target means the project of the chat. …" (the last bullet before "### Today card"):

```
- Ruled 2026-12-05 by Ulrich: an open schedule item counts in Needs you. It is a row under Holds nothing, and it counts in the pill.
- Decided 2026-12-05 by Aelita, from the requests of Ulrich of the same day: a human edits an item in one form.
```

Add after the subsection "### Today card", before "### Schedule page":

```
### Edit

- Edit opens one form in place of the card or the row. Each surface of an item uses the same form: the Schedule page row, the set card, the agent card, the row of the `/schedule` list and the fired Reminder card.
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

- At its due time, a Reminder posts its fired card in Daily and waits for the human. A Status posts the status group of its scope and waits for no human. An act runs with no approval at that time, because the human confirmed it at create.
- An act that did not run, or that a stop of KanthorD made late, waits for the human.
- Ruled 2026-12-05 by Ulrich: each item that waits for the human is an item of Needs you. It also shows in "Open" of the Schedule page and of the list of its chat.
- The Today card lists an item that waits as one line that ends "in Needs you", with no acts. It lists a fired Status as one line that ends "posted below".
- A Reminder offers Done, Snooze and Edit. A repeat run offers Done and Edit. Snooze picks 14:00 of that day before 14:00, else 09:00 of the next day.
- An item that waits stays open until the human decides. It carries to the next day with its source day.
- An item holds at most one open run. A new run of a repeat item replaces the open run, and the old card shows "Next run posted · <day> <time>".
- A decision in one place closes the item in each place. The other places name where the human decided.
- Done ends the item with the result Done. The Completed list keeps the cause of the fire.
- Decided 2026-12-06 by Aelita: a status card keeps the facts of its card time, and its headline keeps the count of that time. The live list is the Needs you component of the latest status group whose scope is the default scope of the chat, all projects in Daily. It reads the live store, so a due item joins it at its due time. When its count differs from the headline count, the heading reads "Needs you · <n> now". Each other Needs you component shows its rows of the card time, each with its live state and receipt. One fact stays in one component, so a page holds no second live Needs you section.
- KanthorD sends no browser notification.
```

The status design owns each other change of "### Today card".

In "### Schedule page", add after "A repeat item with an open run shows in "Open". A turned-off item shows in "Later".":

```
- A row of an open item offers the acts of its fired card. Edit opens the form in the row.
```

### E.2 `workbench-service.impl.md`, section Schedule

Replace the L1 and L2 lines of the record:

```
  - L1: `id` (`schedule_item_<ulid>`), `human`, `kind`, `text` (1 to 500 characters), `due_at` (UTC ms), `source_chat` (a chat identity), `created_at`, `state`, `result: { code, at, place }` and `revision`.
  - L2: `target` (`{ project_id }`, `{ project_id, feature }` or `{ node_id }`), `repeat` (null or a cron pattern in UTC) and `last: { due_at, code, open, at, place }`.
```

Replace the readers bullet:

```
- Readers: `created_at` serves the card meta line. `result.at` serves the receipts. `result.place` and `last.place` serve the place in the receipts of the other places: a chat identity, `schedule_page` or `needs_you`. `last.open` serves the late badge, Needs you and the open run of a repeat item. `revision` serves the check of `.update`.
```

Replace the result codes bullet:

```
- The result codes are `done`, `canceled`, `changed` and `snoozed` (L1), `posted` (L2), and `ran`, `not_run.<engine code>` and `missed` (L4).
```

Replace the bullet "Edit calls `update` with the text after `/schedule` and sends no message." with:

```
- Each write adds 1 to `revision`: create, update, fire, done, snooze, cancel, turn off and turn on.
- `.update { id, expected: { revision }, text?, target?, at? | cron? }` takes the time in the UTC forms of the parser. The client sends `at` or `cron` only when the time changed. The operation writes the item once, sets `result` to `changed` with the place, and posts no entry. An `open` one-off item with a new time moves to `scheduled`.
- `target` is the text of the field. The server resolves it with the `/status` resolver in the scope of `source_chat`.
- The parser refuses an `at=` instant that is not in the future.
- `.update` refuses a `revision` that differs from `expected.revision` with 409 `workbench.schedule_item.changed`.
- `.update` refuses an item in state `ended` and an item of kind act with 409 `workbench.schedule_item.not_editable`. A refusal of the parser or of the resolver answers 400 `workbench.schedule_item.invalid` with the refusal text.
- `.done`, `.snooze`, `.cancel` and `.update` take `place` from the client.
- `.done` on a repeat run writes `last.code`, `last.at` and `last.place`, and it clears `last.open`. The item stays `scheduled`.
- A fire of a repeat item with `last.open` replaces that run: `last` takes the new run. The old card reads the store and shows "Next run posted".
- Needs you reads each item of `workbench.schedule_item.list` with state `open` or with `last.open`.
```

Add to the table of "## Error codes":

```
| 409   | `workbench.schedule_item.changed`         | The revision of an update differs from the stored revision.            |
| 409   | `workbench.schedule_item.not_editable`    | An update names an ended item or an act.                               |
| 400   | `workbench.schedule_item.invalid`         | The parser or the resolver refuses the text, the target or the time.   |
```

Add to "### Acceptance checks of L1":

```
7. Create a Reminder due in 10 min. Call `workbench.schedule_item.update` with `expected.revision` of the list answer, the text "Call Hoa at 10" and `at=<UTC instant of now plus 20 min>`. Pass: the list answers the new text, the new `due_at` and a `revision` 1 higher. `result.code` is `changed`, the Daily file holds no new entry, and the stub gets 0 requests.
8. Call update with the old `expected.revision` and only a new text. Pass: 409 `workbench.schedule_item.changed`, and the item stays the same.
9. Create a Reminder due in 60 s, read its `revision` and wait 70 s. Call update with that `revision`. Pass: 409 `workbench.schedule_item.changed`. Call it with the `revision` of a new list answer and `at=<now plus 10 min>`. Pass: the item is `scheduled` at the new time.
10. Call `.done` with `place: "needs_you"` on an open item. Pass: the item is `ended`, and `result` holds `done`, the time and `needs_you`.
```

Replace the unit test line of the Workbench schedule module with:

```
Unit tests of the Workbench schedule module: the `at=` form, the `cron` form in UTC and the one-number minute field. Also: the 30-day refusal, a past `at=`, the 500-character limit and the keyword refusal.
```

Replace the unit test line of the local grammar of `apps` with:

```
Unit tests of the local grammar of `apps`: the next future instant, the refusals of `25:00` and `+0m`, the date form and the cron shortcuts. Also: the snooze instant and the conversion of a clock and a cron pattern to UTC. Also: the refusal "This pattern has no single UTC pattern. Split it into two items, or pick another hour." for `0 6 1 * *` at UTC+7 and for `0 1,23 * * 1` at UTC+2. Also: the form preview, "Runs <day> <time>." for a one-off and the next 3 runs with the UTC pattern for a repeat, and the refusal "Write the text of the reminder."
```

### E.3 `workbench-service.vocabulary.md`, entry Needs you

Replace the first line:

```
The list of each item that waits for a decision of one human. An approval of a chat session, a schedule proposal and an open schedule item are items of it.
```

### E.4 `HANDOFF.md`

In the item "Build the chat parts of `apps` …" (line 198), replace "the summary card after the Today card and the edit mode of `/schedule`." with "the status group and its components, the components of an agent answer, the schedule item form and the Needs you row of an open schedule item." This edit does not overlap the lens C.12 edit of the same item.
