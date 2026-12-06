# Muted text sweep · proposal · revision 2

Scope: 14 boards in `kd-ui/project/`. Main, Rail, Diary and all component files are out of scope.
Status: proposal only. No board, harness, gate or record is changed.
Revision 2 applies the Opus review (B1, B2, S1–S20, the MissionChat 267 cursor rule) and the Aelita decisions on Q2 and Q3.

## 1. The rule as applied

Owner ruling, 2026-12-06: no muted text and no secondary text until the user asks for it. The primary text carries the design alone.

Applied rules:

- Every text color is `#1d2421`, white on a dark or green fill, or a state role color.
- State role colors stay: amber `#7a470c` / `#9a5b12` (planned, since, stopped, warning), green `#1f6f5c` / `#164f42` (receipt, done), blue `#2d5878` (open, link chip), purple `#5b3f78` (link update).
- Muted text means: `#5d6963`, `#3c4641`, `#b9c4bd`, `#8a948e`, any other gray outside the text palette, an alpha color on `color:`, `opacity` below 1, or a dimming `filter:`.
- PRIMARY: the text is a fact (time, count, state, name, control label). The words stay. The color becomes `#1d2421` or a state role color.
- DELETE: the text only explains or repeats. The row names the primary text that now carries the meaning.
- REWRITE: the meaning stays, folded into primary text. The row gives the exact new words.
- Sender lines match the `SenderLine` component: wrapper `#1d2421`, agent name in `<strong>`.
- "From KanthorD state at …" lines match the `StateFooter` component: `#1d2421`, 12px.
- A size or weight stays unless the row says otherwise. The smaller size keeps the hierarchy after the color change.
- A disabled control carries `aria-disabled="true"`, a gray fill (`#eef1ee`, or `#f6f7f5` where the row uses it today) and a `#1d2421` label. The board `<style>` holds `button[aria-disabled="true"]{cursor:not-allowed}`, as DailyAgents line 16 does. A visible amber line states the reason. Opacity is not used.
- A background chip (`#eef1ee`, `#f6f7f5`) behind text stays. Only the text color changes.
- "(planned)" inside a primary line is a state. It takes `<span style="color:#9a5b12">`, as the sender lines do today.
- `aria-label` values stay. They are not visible text.
- Preview walkthrough notes are deleted. They do not move to canvas notes (Aelita decision, Q3).
- MissionChat done rows can differ from Main until the teammate sweeps Main (Aelita decision, Q2).

Counts on the 181 muted text lines: 161 PRIMARY, 14 DELETE, 6 REWRITE.
Two more REWRITE rows follow from a DELETE: PlanResume 38 and the AgentSession result note. Total REWRITE rows: 8.
Related edits that are not muted lines (B2 plumbing, S3, S8, S9, S13, S14, the cursor rules) sit in a "Related edits" table under each board.

| Board | PRIMARY | DELETE | REWRITE | Consequent REWRITE |
|---|---|---|---|---|
| SchedulePage | 19 | 2 | 2 | — |
| MissionChat | 18 | 2 | — | — |
| DailyDay | 17 | 1 | — | — |
| SlashSchedule | 15 | 2 | — | — |
| SlashStatus | 10 | 2 | — | — |
| SlashPlan | 12 | 1 | — | — |
| DailyAgents | 16 | 2 | — | — |
| DailyHandoff | 11 | — | 1 | — |
| Invite | 13 | — | 2 | — |
| Team | 9 | — | — | — |
| PlanResume | 8 | — | — | 1 |
| PlanFresh | 5 | 1 | 1 | — |
| AgentSession | 4 | 1 | — | 1 |
| Plan | 4 | — | — | — |
| Total | 161 | 14 | 6 | 2 |

## 2. Decisions per board

Line numbers are the line numbers of today. "—" in the harness column means that no harness asserts the string.

### SchedulePage.dc.html (23 · P19 D2 R2)

| Line | Current text | Color | Decision | New text or style | Harness |
|---|---|---|---|---|---|
| 26 | `Daily ›` breadcrumb | #5d6963 | PRIMARY | `color:#1d2421`, weight 400 stays | — |
| 27 | `{{ clockLabel }}` "now Sat 5 Dec 09:12" | #5d6963 | REWRITE | `#1d2421`. Script line 810: `'now ' + this.longOf(s.clock) + ' · local zone'` → "now Sat 5 Dec 09:12 · local zone" | `h_edit_due.js:309`: change `'now Sat 5 Dec 18:00'` to `'now Sat 5 Dec 18:00 · local zone'` |
| 31 | "Preview state" (group label) | #5d6963 | PRIMARY | `#1d2421` | — |
| 41 | "Pre-built page · {{ zoneLabel }}" eyebrow | #5d6963 | DELETE | Delete the div. The clock label (line 27) carries date and zone. Remove orphan `zoneLabel` (script line 812) | `harness.js:13`: remove `'zoneLabel'` from the field list (see Related edits) |
| 43 | "Every schedule item of yours. A project or feature chat lists its own items. Daily lists all of them." | #3c4641 | DELETE | Delete the `<p>`. The `Chat` select with its `All` option and the h1 "Schedule · N" carry the scope | — |
| 46 | `<label>` "Chat" of the select | #5d6963 | PRIMARY | `#1d2421` | — |
| 59 | `{{ ongoingEmptyText }}` | #3c4641 | PRIMARY | `color:#1d2421`; dashed border stays | — |
| 64 | "· {{ g.count }}" after group title | #5d6963 | PRIMARY | `#1d2421`, weight 400 stays against title 600 | — |
| 69 | `{{ r.whenSub }}` | #5d6963 | PRIMARY | `#1d2421`, 12.5px stays | — |
| 71 | `{{ r.kind }}` mono uppercase | #5d6963 | PRIMARY | `#1d2421` | — |
| 72 | context · from link · state chip (wrapper) | #5d6963 | PRIMARY | `#1d2421` | — |
| 80 | `{{ r.next }}` "Next: …" | #5d6963 | PRIMARY | `#1d2421` | — |
| 100 | `{{ completedEmptyText }}` | #3c4641 | PRIMARY | `#1d2421` | — |
| 106 | `{{ e.whenMain }}` (completed row) | #5d6963 | PRIMARY | `#1d2421`. Line 108 carries the weight change (Related edits) | — |
| 108 | `{{ e.kind }}` (completed row) | #5d6963 | PRIMARY | `#1d2421` | — |
| 109 | context · state · result · link (wrapper) | #5d6963 | PRIMARY | `#1d2421` | — |
| 114 | `{{ e.reason }}` | #5d6963 | PRIMARY | `#1d2421` | — |
| 120 | "Completed items stay here for 7 days." | #5d6963 | PRIMARY | `#1d2421`. Ruled retention fact | `h_tabs.js:49` asserts the words; no change |
| 123 | footer "{{ footerState }} Text that a model wrote shows as plain text." | #5d6963 | REWRITE | New text: "{{ footerState }}" only → "From KanthorD state at 09:12." Style `font-size:12px;color:#1d2421`, as `StateFooter`; border-top stays | — |
| 658 | chip `off` fg ("Turned off") | #3c4641 | PRIMARY | `chip('#eef1ee', '#1d2421', '#d9ded9')` | — |
| 661 | chip `end` fg (ended states) | #3c4641 | PRIMARY | `chip('#eef1ee', '#1d2421', '#d9ded9')` | — |
| 700 | `lineStyle` of confirm lines | #5d6963 | PRIMARY | `const lineStyle = 'color:#1d2421'`. First line keeps `strongLine` (500) | — |
| 801 | `tabStyle` inactive tab color | #5d6963 | PRIMARY | Replace `';color:' + (on ? '#1d2421' : '#5d6963')` with `';color:#1d2421'`. The selected tab keeps weight 600 and the green underline | — |

Related edits:

| Line | Change | Why | Harness |
|---|---|---|---|
| 108 | `<span style="overflow-wrap:anywhere">{{ e.what }}</span>` → add `font-weight:500`, as ongoing line 71 | `e.whenMain` (106) and `e.what` now share one color; the weight keeps the item name first | — |
| `harness.js:13` | Remove `'zoneLabel'` from the `chk(v, [...])` list | `harness.js` is the manual SchedulePage field check (`node harness.js kd-ui/project/SchedulePage.dc.html`, named in `review/schedule-edit-due-review.md:17`). It is not stale; it stays | itself |

### MissionChat.dc.html (20 lines, 22 uses · P18 D2)

| Line | Current text | Color | Decision | New text or style | Harness |
|---|---|---|---|---|---|
| 24 | phase chip "Plan · Tue 1 Dec" and arrow "→" | #3c4641, #5d6963 | PRIMARY | chip `color:#1d2421` on `#eef1ee`; arrow `color:#1d2421` | — |
| 25 | phase chip "Applied · Wed 2 Dec · 28 nodes" and arrow | #3c4641, #5d6963 | PRIMARY | same as 24 | — |
| 33 | earlier plan messages (wrapper) | #5d6963 | PRIMARY | `#1d2421`; left border stays | — |
| 39 | marker "28 nodes added to Acme Platform · Wed 11:05" | #5d6963 | PRIMARY | `#1d2421` on `#eef1ee` | — |
| 54 | `{{ d.repo }}` | #5d6963 | PRIMARY | `#1d2421` | — |
| 76 | "Reviewer · re@1" above the human bubble | #5d6963 | PRIMARY | `#1d2421` | — |
| 101 | `{{ agStoppedText }}` "Stopped · 16:13. Reviewer · re@1 ended." | #5d6963 | PRIMARY | state role `color:#7a470c;font-weight:500`, as DailyAgents `stopText` | — |
| 115 | picker header "Agents" | #3c4641 | PRIMARY | `#1d2421`, weight 600 stays | — |
| 119 | `{{ r.desc }}` | #5d6963 | PRIMARY | `#1d2421`, 12.5px stays | — |
| 123 | "No agent has that name." | #5d6963 | PRIMARY | `#1d2421` | — |
| 126 | "Preview" label | #5d6963 | PRIMARY | `#1d2421` | — |
| 140 | "The same items as in Needs you on Main. Decide in either place; both update. Items of other features are hidden here. The Link update card is no item." | #5d6963 | DELETE | Heading "Needs you · N in Passkey sign-in" carries the scope. Each item receipt shows the decision | — |
| 145 | `{{ d.time }} · {{ d.meta }}` | #5d6963 | PRIMARY | `#1d2421` | — |
| 156 | footer "One item, two places. …" | #5d6963 | DELETE | Delete the div. Heading and receipts carry the meaning | — |
| 227 | `kindColor['Follow-up']` text | #3c4641 | PRIMARY | `'background:#eef1ee;color:#1d2421'` | — |
| 244 | done kind chip | #5d6963 | PRIMARY | state role `'background:#e2efe9;color:#164f42'` | — |
| 245 | done title | #5d6963 | PRIMARY | `'text-decoration:line-through'` only; no color | — |
| 267 | `pickRow` disabled row | #5d6963 | PRIMARY | `'background:#f6f7f5;color:#1d2421'`. `aria-disabled` stays; the amber note carries the reason | — |
| 273 | asked → done kind chip | #5d6963 | PRIMARY | same as 244 | — |
| 274 | asked → done title | #5d6963 | PRIMARY | same as 245 | — |

Related edits:

| Line | Change | Why | Harness |
|---|---|---|---|
| `<style>` (after line 16) | Add `button[aria-disabled="true"]{cursor:not-allowed}` | Disabled picker row (267) shows the disabled cursor | — |

### DailyDay.dc.html (18 lines, 19 uses · P17 D1)

| Line | Current text | Color | Decision | New text or style | Harness |
|---|---|---|---|---|---|
| 25 | "Daily › Diary ›" and "closed at 23:59 · read only" | #5d6963 ×2 | PRIMARY | both `#1d2421` | — |
| 33 | divider caption "Each message of the day" | #5d6963 | DELETE | Delete the caption and the two-rule flex row. Keep one plain rule: `<div style="height:1px;background:#d9ded9"></div>`. The header "Fri 4 Dec" names the day | — |
| 36, 41 | sender "Yumi · 07:05", "Yumi · 08:30" | #5d6963 | PRIMARY | `#1d2421` | — |
| 45 | "To Plan · Passkey sign-in" | #5d6963 | PRIMARY | `#1d2421` | — |
| 47, 53, 60, 65, 72, 77 | sender lines | #5d6963 | PRIMARY | `#1d2421`; amber "(planned)" stays | — |
| 49, 55, 62, 67, 79 | "From KanthorD state at …" | #5d6963 | PRIMARY | `#1d2421` | — |
| 66 | receipt detail | #5d6963 | PRIMARY | `#1d2421` | — |
| 84 | marker "23:59 · Yumi wrote the summary of the day … The day closed." | #5d6963 | PRIMARY | `#1d2421` on `#eef1ee` | — |

### SlashSchedule.dc.html (17 · P15 D2)

| Line | Current text | Color | Decision | New text or style | Harness |
|---|---|---|---|---|---|
| 26 | `{{ chatSub }}` | #5d6963 | PRIMARY | `#1d2421` | — |
| 53 | `{{ needsOther }}` | #5d6963 | PRIMARY | `#1d2421` | `h_rev.js:19` asserts the words; no change |
| 59 | "Preview scenario" | #5d6963 | PRIMARY | `#1d2421` | — |
| 65 | "Run in" | #5d6963 | PRIMARY | `#1d2421` | — |
| 70 | "Outside requests through MCP are postponed (L5). This board shows none." | #5d6963 | DELETE | Delete the div. The scenario list holds no MCP scenario | — |
| 77 | "No message yet. Type /schedule in the composer." | #5d6963 | PRIMARY | `#1d2421`. The words stay: the empty state names the next action | — |
| 83 | sender line | #5d6963 | PRIMARY | `#1d2421` | — |
| 123 | group title | #3c4641 | PRIMARY | `#1d2421`, weight 600 stays | — |
| 139 | `{{ g.moreText }}` | #5d6963 | PRIMARY | `#1d2421` | — |
| 157 | `{{ t.footer }}` | #5d6963 | PRIMARY | `#1d2421` | — |
| 164 | "Preview time" | #5d6963 | PRIMARY | `#1d2421` | — |
| 176 | "Commands" | #5d6963 | PRIMARY | `#1d2421`, weight 600 stays | — |
| 180 | `{{ m.args }}` | #5d6963 | PRIMARY | `#1d2421` | — |
| 184 | `{{ menuFoot }}` | #5d6963 | DELETE | Delete the div and orphan `menuFoot` (script 1756). The `@` picker and the Needs you pill carry it | — |
| 189 | `{{ rowsHead }}` | #5d6963 | PRIMARY | `#1d2421`, weight 600 stays | — |
| 1433 | `lineStyle` card lines | #5d6963 | PRIMARY | `'font-size:13px;color:#1d2421;overflow-wrap:anywhere'` | — |
| 1583 | disabled Schedule: `opacity:0.5;cursor:not-allowed` | opacity | PRIMARY | `{ ...btn('Schedule', noop, 'Schedule: ' + first + '. Add a reason first.'), disabled: 'true', style: second + ';background:#eef1ee;color:#1d2421' }`. The amber line 97 "Add a reason. KanthorD sends it with the act." carries the reason | — |

Related edits:

| Line | Change | Why | Harness |
|---|---|---|---|
| 1437 | `btnBase` gets `disabled: 'false'` | B2: every plain button carries a defined `aria-disabled` | — |
| 47, 106, 132 | Add `aria-disabled="{{ b.disabled }}"` to the three `b.isPlain` button templates | B2 | plain parity: each plain button gains `aria-disabled` (section 5) |
| `<style>` (after line 17) | Add `button[aria-disabled="true"]{cursor:not-allowed}` | B2, as DailyAgents line 16 | — |
| 1643 | `chevronStyle` borders `#5d6963` → `#1d2421` | S13: the chevron is an icon that states the fold state | — |

### SlashStatus.dc.html (12 · P10 D2)

| Line | Current text | Color | Decision | New text or style | Harness |
|---|---|---|---|---|---|
| 25 | `{{ chatSub }}` | #5d6963 | PRIMARY | `#1d2421` | — |
| 39 | "The items and their actions are in Needs you on the Main board." | #5d6963 | PRIMARY | `#1d2421` | — |
| 45 | "Preview scenario" | #5d6963 | PRIMARY | `#1d2421` | — |
| 51 | "Run in" | #5d6963 | PRIMARY | `#1d2421` | — |
| 66 | sender line | #5d6963 | PRIMARY | `#1d2421` | — |
| 76 | scope chip `{{ t.scopeLabel }}` | #3c4641 | PRIMARY | `#1d2421` on `#eef1ee` | — |
| 110 | `{{ t.footer }}` | #5d6963 | PRIMARY | `#1d2421` | — |
| 121 | "Commands" | #5d6963 | PRIMARY | `#1d2421` | — |
| 125 | `{{ m.args }}` | #5d6963 | PRIMARY | `#1d2421` | — |
| 129 | `{{ menuFoot }}` | #5d6963 | DELETE | Delete the div and orphan `menuFoot` (script 1073) | — |
| 135 | `→ {{ r.desc }}` | #5d6963 | PRIMARY | `#1d2421` | — |
| 137 | `{{ completionNote }}` "from= goes last in the command." | #5d6963 | DELETE | Delete the `sc-if` and orphans `hasCompletionNote`, `completionNote` (script 1076–1077). The refusal "Put from= last: …" (script 970) carries the rule | — |

### SlashPlan.dc.html (13 · P12 D1)

| Line | Current text | Color | Decision | New text or style | Harness |
|---|---|---|---|---|---|
| 25 | `{{ chatSub }}` | #5d6963 | PRIMARY | `#1d2421` | — |
| 40 | "The items and their actions are in Needs you on the Main board." | #5d6963 | PRIMARY | `#1d2421` | — |
| 46 | "Preview scenario" | #5d6963 | PRIMARY | `#1d2421` | — |
| 52 | "Run in" | #5d6963 | PRIMARY | `#1d2421` | — |
| 67 | sender line | #5d6963 | PRIMARY | `#1d2421` | — |
| 74 | field label "Request" | #5d6963 | PRIMARY | `color:#1d2421;font-weight:500` (weight keeps the label apart from the value) | — |
| 75 | field label "Daily attached" | #5d6963 | PRIMARY | `color:#1d2421;font-weight:500` | — |
| 123 | `{{ t.footer }}` | #5d6963 | PRIMARY | `#1d2421` | — |
| 134 | "Commands" | #5d6963 | PRIMARY | `#1d2421` | — |
| 138 | `{{ m.args }}` | #5d6963 | PRIMARY | `#1d2421` | — |
| 142 | "@ sends work to a chat or an agent · Needs you is in the header" | #5d6963 | DELETE | Delete the div | — |
| 148 | `· {{ r.desc }}` | #5d6963 | PRIMARY | `#1d2421` | — |
| 154 | `{{ hintText }}` | #5d6963 | PRIMARY | `#1d2421`. It is the only content of the popup and states what Enter does | — |

### DailyAgents.dc.html (18 · P16 D2)

| Line | Current text | Color | Decision | New text or style | Harness |
|---|---|---|---|---|---|
| 27 | "Sat 5 Dec · the orchestrator" | #5d6963 | PRIMARY | `#1d2421` | — |
| 40 | "Holds work" | #3c4641 | PRIMARY | `#1d2421`, weight 600 stays | — |
| 44 | `{{ r.sub }}` | #5d6963 | PRIMARY | `#1d2421` | — |
| 45 | `{{ r.holds }}` | #5d6963 | PRIMARY | `#1d2421` | — |
| 51 | `{{ needsOther }}` + "Open Main" | #5d6963 | PRIMARY | `#1d2421` | — |
| 57 | "Preview scenario" | #5d6963 | PRIMARY | `#1d2421` | — |
| 64 | "Yumi popover state" | #5d6963 | PRIMARY | `#1d2421` | — |
| 70 | `<span>{{ note }}</span>` preview walkthrough | #5d6963 | DELETE | Delete the span and the wrapper color. Remove orphans `note` (script 1371), `this.notes` (246–257), `this.engineerNote` (245). The control buttons stay. The L4 fact moves to the scenario names (Related edits) | — |
| 85 | `{{ t.chipLabel }}` | #5d6963 | PRIMARY | `#1d2421` | — |
| 91 | sender line | #5d6963 | PRIMARY | `#1d2421` | — |
| 97 | "Diary: {{ t.linkText }}" | #5d6963 | PRIMARY | `#1d2421` | — |
| 98 | `{{ t.liveText }}` (role=status) | #5d6963 | PRIMARY | `#1d2421` | — |
| 104 | marker `{{ t.text }}` | #5d6963 | PRIMARY | `#1d2421` on `#eef1ee` | — |
| 131 | `{{ t.footer }}` | #5d6963 | PRIMARY | `#1d2421` | — |
| 141 | "Commands" | #5d6963 | PRIMARY | `#1d2421` | — |
| 145 | `{{ m.args }}` | #5d6963 | PRIMARY | `#1d2421` | — |
| 149 | `{{ menuFoot }}` | #5d6963 | DELETE | Delete the div and orphan `menuFoot` (script 1376) | — |
| 1393 | `sendStyle` disabled Send label | #8a948e | PRIMARY | `'border:1px solid #d9ded9;background:#eef1ee;color:#1d2421'`. `#sendreason` (amber), `aria-disabled` and the line 16 cursor rule carry the state | — |

Related edits:

| Line | Change | Why | Harness |
|---|---|---|---|
| 228 | name "Three agents at once, Stop one (L4)" | S3: `engineerNote` ("Engineer · swe@1 shows L4 …") goes with line 70 | — |
| 229 | name "Approval and a schedule by Yumi (L4)" | S3 | — |
| 231 | name "Start refused and run failed (L4)" | S3 | — |

### DailyHandoff.dc.html (12 lines, 13 uses · P11 R1)

| Line | Current text | Color | Decision | New text or style | Harness |
|---|---|---|---|---|---|
| 25 | "Today · Sat 5 Dec" | #5d6963 | PRIMARY | `#1d2421` | — |
| 34 | "The 17 items are in Needs you on the Main board. Open Main" | #5d6963 | PRIMARY | `#1d2421` | — |
| 40 | "Earlier today: standup, 1 escalation, 1 schedule item. Show" | #5d6963 | PRIMARY | `#1d2421` on `#eef1ee` | — |
| 43 | "Type `@` to hand off to a chat or an agent. Yumi keeps only the result. Or try one:" | #5d6963 | REWRITE | New text: "Hand off with `@`. Yumi keeps only the result. Try one:" `#1d2421` | — |
| 54 | `{{ m.chipLabel }}` | #5d6963 | PRIMARY | `#1d2421` | — |
| 59, 63, 70 | sender lines | #5d6963 | PRIMARY | `#1d2421`; amber "planned" chip stays | — |
| 65, 72, 79 | "From KanthorD state at {{ m.time }}" | #5d6963 | PRIMARY | `#1d2421` | — |
| 76 | refusal sender line and its footer | #5d6963 ×2 | PRIMARY | both `#1d2421` | — |

### Invite.dc.html (15 · P13 R2)

| Line | Current text | Color | Decision | New text or style | Harness |
|---|---|---|---|---|---|
| 25 | "Roles and guests are planned. Today every authenticated human has the same authority. Team mode later changes a role, not the mechanism." (dark bar) | #b9c4bd | REWRITE | New text: "Roles are planned. Today every authenticated human has the same authority." `color:#fff` on the `#1d2421` bar | — |
| 36 | "Acme Platform · guest (planned)" | #5d6963 | PRIMARY | `#1d2421`; "(planned)" in `<span style="color:#9a5b12">` | — |
| 39 | "Your threads" | #5d6963 | PRIMARY | `#1d2421` | — |
| 42 | "Planned. A guest has no Daily and no blocks. You see only the threads that an admin invites you to. Access ends on 19 Dec." | #5d6963 | REWRITE | New text: "You see only the threads that an admin invites you to. Access ends on 19 Dec." `#1d2421`. "(planned)" sits at line 36; the rail shows no Daily and no blocks | — |
| 52 | sender "Ulrich · admin (planned) · Sat 5 Dec 09:10" | #5d6963 | PRIMARY | `#1d2421`; "(planned)" in `<span style="color:#9a5b12">` | — |
| 57, 67, 89, 96 | sender lines | #5d6963 | PRIMARY | `#1d2421`; amber "(planned)" stays | — |
| 59, 85, 91, 98 | "From KanthorD state at …" | #5d6963 | PRIMARY | `#1d2421` | — |
| 63 | marker "Hoa joined as guest (planned) · 09:24" | #5d6963 | PRIMARY | `#1d2421` on `#eef1ee`; "(planned)" in `<span style="color:#9a5b12">` | — |
| 79 | "Waiting for Hoa (planned)." | #5d6963 | PRIMARY | `#1d2421`; "(planned)" in `<span style="color:#9a5b12">` | — |

The S8 spans at 36, 52, 63 and 79 split one text node into several. Section 5 lists the plain parity rows that this changes.

### Team.dc.html (9 · P9)

| Line | Current text | Color | Decision | New text or style | Harness |
|---|---|---|---|---|---|
| 28 | marker "Minh joined machine `minh-mbp` · …" | #5d6963 | PRIMARY | `#1d2421` on `#eef1ee` | — |
| 31, 38, 44, 49 | sender lines | #5d6963 | PRIMARY | `#1d2421` | — |
| 33, 40, 65 | "From KanthorD state at …" | #5d6963 | PRIMARY | `#1d2421` | — |
| 62 | "The instance key and the machine key stay on your computer. Your model sign-in stays on your machine too." | #5d6963 | PRIMARY | Remove `color` and `font-size:12.5px`; the line takes the 13.5px of the three steps. Ruled credential fact | — |

### PlanResume.dc.html (8 · P8, 1 consequent REWRITE)

| Line | Current text | Color | Decision | New text or style | Harness |
|---|---|---|---|---|---|
| 24 | banner "Opened from **Daily** · LEGAL-88 got its answer Sat 5 Dec 11:30. Plan · Data export can continue." | #3c4641 | PRIMARY | `#1d2421` on `#eef1ee` | — |
| 33 | earlier messages block (wrapper) | #5d6963 | PRIMARY | `#1d2421`; left border stays | — |
| 38 | "… 34 more messages. Each message stays in the UI. Jeremy does not load them." (inherits 33) | — | REWRITE (consequent) | New text: "… 34 more messages stay in this chat. Jeremy does not load them." | — |
| 41 | marker "Context compacted Tue 1 Dec 18:00 · the session summary below replaces the transcript in Jeremy context" | #5d6963 | PRIMARY | `#1d2421` on `#eef1ee` | — |
| 46, 53, 59 | sender lines | #5d6963 | PRIMARY | `#1d2421` | — |
| 49 | "From KanthorD state at Sat 5 Dec 16:10" | #5d6963 | PRIMARY | `#1d2421` | — |
| 73 | marker `{{ sentText }}` | #5d6963 | PRIMARY | `#1d2421` on `#eef1ee` | — |

### PlanFresh.dc.html (7 lines, 8 uses · P5 D1 R1)

| Line | Current text | Color | Decision | New text or style | Harness |
|---|---|---|---|---|---|
| 25 | banner "**Daily** is the orchestrator. This chat does one job: the plan of Data export. It reports back to Daily." | #3c4641 | REWRITE | New text: "This chat reports back to **Daily**." `#1d2421` on `#eef1ee`. The chat header names the job; the back link stays | — |
| 38 | system marker `{{ m.text }}` | #5d6963 | PRIMARY | `#1d2421` on `#eef1ee` | — |
| 47 | sender line | #5d6963 | PRIMARY | `#1d2421` | — |
| 62 | "From KanthorD state at {{ m.time }}" | #5d6963 | PRIMARY | `#1d2421` | — |
| 81 | "Add a resource to this chat. Type `@repo`, `#slack`, a Jira key or a URL in the message to do the same." | #5d6963 | DELETE | Delete the div. The "+ Resource" button and each menu row name carry it | — |
| 83 | `{{ o.note }}` and `{{ o.kind }}` | #5d6963 ×2 | PRIMARY | both `#1d2421`; name keeps weight 500 | — |
| 85 | "Each sample resource is in this chat." | #5d6963 | PRIMARY | `#1d2421` | — |

### AgentSession.dc.html (5 · P4 D1, 1 consequent REWRITE)

| Line | Current text | Color | Decision | New text or style | Harness |
|---|---|---|---|---|---|
| 28 | "Preview scenario" | #5d6963 | PRIMARY | `#1d2421` | — |
| 33 | `{{ scenarioNote }}` preview walkthrough | #5d6963 | DELETE | Delete the div. Remove orphans `this.notes` (script 136–144) and `scenarioNote` (262). Sender lines and breadcrumbs carry "who called". The "new run" fact moves to the next row | — |
| 66 (new) | result block, line 65, after `<div style="font-weight:600">{{ e.text }}</div>` | — | REWRITE (consequent) | The result line stays `<Result> · <time>` ("Stopped · 16:10", "Failed · 16:11. The run ended with an error."). Add `<sc-if value="{{ e.hasReplyNote }}" hint-placeholder-val="{{ false }}"><div style="color:#1d2421">A reply starts a new run.</div></sc-if>`. Script 227: `hasReplyNote: x.kind === 'result' && (s.key === 'stopped' \|\| s.key === 'failed')` | — |
| 36 | "Preview" label | #5d6963 | PRIMARY | `#1d2421` | — |
| 52 | tool step `{{ e.text }}` | #5d6963 | PRIMARY | `#1d2421` on `#eef1ee` | — |
| 78 | approval note `{{ n.text }}` | #5d6963 | PRIMARY | `#1d2421` | — |

The builder confirms the state key that names the scenario in `renderVals` (today `s.key`, script 262).

### Plan.dc.html (4 · P4)

| Line | Current text | Color | Decision | New text or style | Harness |
|---|---|---|---|---|---|
| 30, 37, 51 | sender lines | #5d6963 | PRIMARY | `#1d2421` | — |
| 53 | "From KanthorD state at Tue 09:48" | #5d6963 | PRIMARY | `#1d2421` | — |

### Composer placeholders (all 14 boards) · Q1 open for Ulrich

No composer has a visible label. Each `<label>` sits at `left:-9999px`. The browser draws the placeholder in gray. The placeholder edits form step 5 alone, so steps 1–4 do not wait for Q1.

Placeholder sources:

| Board · line | Current placeholder |
|---|---|
| MissionChat 130 | "Ask about a node, change a node, or plan more work · @ to call an agent" |
| DailyDay 91 | "Ask about Fri 4 Dec. The answer posts in today and links this day." |
| SlashSchedule 1749 | "Message Daily · / for commands · @ to hand off to a chat or an agent" / "Message X · / for commands" |
| SlashStatus 202–204, 1054 | "Message Daily · / for commands · …", "Message Passkey sign-in · / for commands", "Message Team · capacity · / for commands" |
| SlashPlan 417 | "Message X · / for commands" / "Message Daily · / for commands · …" |
| DailyAgents 1386 | "Write the request for X" / "Message Daily · / for commands · …" |
| DailyHandoff 349 | same as DailyAgents |
| Invite 163 | "Message the thread, or type @kanthord" / "Reply to Ulrich and KanthorD" |
| Team 73 | "Message the team, or type @kanthord" |
| PlanResume 82 | "Ask about an earlier decision, or change the plan" |
| PlanFresh 91 | "Change the plan, or name a repository, a Jira key or a Slack channel" |
| AgentSession 99 | "Reply to {{ agentName }}" |
| Plan 62 | "Change the plan, for example: split node 2 by repository" |

Outcome (a) · delete every placeholder:

- Remove each `placeholder="…"` attribute from the 14 composer inputs.
- Remove the orphan `placeholder` view-model keys: SlashSchedule 1749, SlashStatus 202–204 and 1054, SlashPlan 417, DailyAgents 1386, DailyHandoff 349, Invite 163.
- Each hidden `<label>` stays. It is the accessible name.
- G6b check 5 bans a non-empty placeholder: `/\splaceholder\s*=\s*"[^"]+"/` in the template, and `/\bplaceholder\s*:\s*(?!''|"")/` in the script.
- Harness: `h_page.js:7` asserts `v.placeholder === 'Message ' + name + ' · / for commands'`. Change it to `!('placeholder' in v) && v.composerLabel === 'Message ' + name`. `h_ui.js:20` prints `nv.placeholder`; remove that field from the log.

Outcome (b) · name-only placeholder as an owner exception:

| Board · line | New placeholder |
|---|---|
| MissionChat 130 | "Message this chat" |
| DailyDay 91 | "Ask about Fri 4 Dec" |
| SlashSchedule 1749 | `composerLabel` ("Message Daily" / "Message X") |
| SlashStatus 202–204 | "Message Daily", "Message Passkey sign-in", "Message Team · capacity" |
| SlashPlan 417 | "Message X" / "Message Daily" |
| DailyAgents 1386, DailyHandoff 349 | "Write the request for X" (names the target; stays) / "Message Daily" |
| Invite 163 | "Message this thread" / "Reply to Ulrich and KanthorD" (names the target; stays) |
| Team 73 | "Message the team and KanthorD" |
| PlanResume 82, PlanFresh 91, Plan 62 | "Message Jeremy" |
| AgentSession 99 | "Reply to {{ agentName }}" (stays) |

- G6b check 5 bans a hint mark in a placeholder: no `·`, no `/`, no ` or ` and no `@` inside a placeholder value.
- Harness: `h_page.js:7` changes to `v.placeholder === 'Message ' + name && v.composerLabel === 'Message ' + name`.
- The exception goes on the owning page with the rule (section 6).

## 3. Border and background uses left as they are

These are not text. The sweep leaves them. G6b exempts them.

- Invite 128: `off` "Preview as" tab, `border:1px solid #5d6963` on the dark bar. The label is `#fff`.
- SchedulePage 59, 100: empty sections, `border:1px dashed #b9c2bc`.
- SlashSchedule 163 and DailyHandoff 42: `border-top` / `border` `1px dashed #c9d0ca`.
- MissionChat 126: try button `border:1px dashed #9fb3c4`.
- DailyDay 137: state bar fill `Pending: '#d3d8d3'`.
- SlashStatus 206: state bar and cell fills `#6fa596`, `#8fb3cf`, `#d3d8d3`, `#d6a24a`, `#b7700f`, `#9aa29c`.
- SchedulePage 657–661: chip fills and borders `#e2efe9`, `#b9d6ca`, `#e4edf5`, `#b8cfe2`, `#fbefd9`, `#e3c9a4`, `#eef1ee`, `#d9ded9`.
- Popup shadows `box-shadow:0 6px 24px rgba(29,36,33,0.10)`: MissionChat 114; SlashSchedule 175, 188; SlashPlan 133, 146, 153; DailyAgents 140, 153; SlashStatus 120, 133.
- All `#d9ded9` / `#eef1ee` borders and dividers. All `#eef1ee` / `#f6f7f5` chip fills behind text.

The SlashSchedule 1643 chevron left this list (S13). It becomes `#1d2421`.

## 4. The gate

Keep G6 as it is. G6 scans the components with a whole-file ban, and the components pass it. Add G6b0 and G6b to `h_gallery.js`. Both run on every run of `node h_gallery.js`.

G6b scans the 14 boards with five checks:

1. Text palette. Every literal `color:` value is in `TEXT_COLORS`.
2. Closed hex palette. After the strip of each border, background, box-shadow and outline declaration, every hex value is in `TEXT_COLORS` or `FILL_COLORS`. This catches helper arguments such as `chip('#eef1ee', '#3c4641', …)` and `'color:' + (on ? … : '#5d6963')`.
3. Alpha text. No `color:` with an `rgba`/`hsla` alpha below 1 or an 8-digit hex.
4. Dimming. No `opacity` below 1, and no `filter:` with `opacity()`, `grayscale()` or `brightness()`.
5. Placeholder. Added in step 5 only, in the form of the Q1 outcome (section 2).

G6b0 is the probe. It proves on each run that `mutedIn` flags each must-flag sample and passes each must-pass sample. G6b also asserts that each board has at least one `color:` match, so that an empty or moved file cannot pass.

```js
const BOARDS = ['SchedulePage', 'MissionChat', 'DailyDay', 'SlashSchedule', 'DailyAgents', 'Invite', 'SlashPlan', 'DailyHandoff', 'SlashStatus', 'Team', 'PlanResume', 'PlanFresh', 'AgentSession', 'Plan'];
const TEXT_COLORS = new Set(['#1d2421', '#fff', '#ffffff', 'inherit', '#1f6f5c', '#164f42', '#7a470c', '#9a5b12', '#7a5a0c', '#2d5878', '#244b66', '#5b3f78', '#4a3a63', '#8a2d1f']);
const FILL_COLORS = new Set(['#6fa596', '#8fb3cf', '#9aa29c', '#b7700f', '#b8cfe2', '#b9d6ca', '#d3d8d3', '#d6a24a', '#d9ded9', '#e2efe9', '#e3c9a4', '#e4edf5', '#eef1ee', '#fbefd9']);
const NOT_TEXT = /(?:border(?:-[a-z]+)*|background(?:-color)?|box-shadow|outline(?:-color)?)\s*:[^;"'}]*/gi;
const COLOR_DECL = /(?<![-\w])color\s*:\s*(#[0-9a-f]{3,8}\b|[a-z]+)/gi;
const HEX = /(?<![\w&])#[0-9a-f]{3,8}\b/gi;
const ALPHA_TEXT = /(?<![-\w])color\s*:\s*(?:(?:rgba|hsla)\([^)]*,\s*0?\.\d+\s*\)|#[0-9a-f]{8}\b)/i;
const LOW_OPACITY = /opacity\s*:\s*(?:0?\.\d+|0|\d{1,2}%)\s*[;"'}]/i;
const DIM_FILTER = /filter\s*:[^;"'}]*(?:opacity|grayscale|brightness)\s*\(/i;
const mutedIn = (src) => {
  const r = [];
  for (const m of src.matchAll(COLOR_DECL)) { const c = m[1].toLowerCase(); if (!TEXT_COLORS.has(c)) r.push('color ' + c); }
  for (const m of src.replace(NOT_TEXT, '').matchAll(HEX)) { const h = m[0].toLowerCase(); if (!TEXT_COLORS.has(h) && !FILL_COLORS.has(h)) r.push('hex ' + h); }
  if (ALPHA_TEXT.test(src)) r.push('alpha');
  if (LOW_OPACITY.test(src)) r.push('opacity');
  if (DIM_FILTER.test(src)) r.push('filter');
  return [...new Set(r)];
};
const MUST_FLAG = ['<div style="color:#5d6963">x</div>', '<span style="color:#3c4641">x</span>', '<span style="color:#b9c4bd">x</span>', "'border:0;background:#eef1ee;color:#8a948e'", "chip('#eef1ee', '#3c4641', '#d9ded9')", "';color:' + (on ? '#1d2421' : '#5d6963')", '<b style="color:#777">x</b>', '<b style="color:gray">x</b>', "style: second + ';opacity:0.5;cursor:not-allowed'", '<i style="opacity:.4">x</i>', '<i style="opacity:60%;">x</i>', '<i style="color:rgba(29,36,33,0.6)">x</i>', '<i style="color:hsla(150,8%,20%,.5)">x</i>', '<i style="color:#1d242199">x</i>', '<i style="filter:opacity(0.5)">x</i>', '<i style="filter:grayscale(1)">x</i>', '<i style="filter:brightness(1.4)">x</i>'];
const MUST_PASS = ['<button style="border:1px solid #5d6963;background:transparent;color:#fff">x</button>', "'flex:none;border-right:2px solid #1d2421;border-bottom:2px solid #1d2421'", '<div style="box-shadow:0 6px 24px rgba(29,36,33,0.10)"></div>', '<span style="background:#eef1ee;color:#1d2421">x</span>', "['Discarded', '#9aa29c']", '<section style="border:1px dashed #b9c2bc"></section>', 'a{color:#1f6f5c}a:hover{color:#164f42}', '<span style="color:inherit">x</span>', '<span style="opacity:1;">x</span>', '<span style="background:#e2efe9;color:#164f42">done</span>', 'Slack thread #release-2-4 · Pull request #42'];
safe('G6b0', () => {
  const bad = MUST_FLAG.filter((s) => !mutedIn(s).length).map((s) => 'not flagged: ' + s)
    .concat(MUST_PASS.filter((s) => mutedIn(s).length).map((s) => 'flagged: ' + s + ' ' + mutedIn(s)));
  check('G6b0', bad.length === 0, bad.join(' | '));
});
safe('G6b', () => {
  const bad = [];
  BOARDS.forEach((n) => {
    const src = fs.readFileSync(dir + n + '.dc.html', 'utf8');
    if (![...src.matchAll(COLOR_DECL)].length) { bad.push(n + ' [no color: match]'); return; }
    const r = mutedIn(src);
    if (r.length) bad.push(n + ' [' + r.join(', ') + ']');
  });
  check('G6b', bad.length === 0, 'muted text in: ' + bad.join('; '));
});
```

Treatment of borders and backgrounds:

- Check 1 matches only a bare `color:`. The lookbehind skips `border-color`, `background-color` and `box-shadow`.
- Check 2 strips each border, background, box-shadow and outline declaration first. Invite 128 passes.
- A bar fill in a JS array (`['Discarded', '#9aa29c']`) passes because `FILL_COLORS` names it. A new fill needs a gate change on purpose.
- `HEX` skips `#` after a word character or `&`. Text such as "#release-2-4" and "#42" does not match.

Dry run on the files of today, with these exact regexes and lists:

- G6b0 passes: each of the 17 must-flag samples is flagged, and none of the 11 must-pass samples is flagged.
- Each board has at least one `color:` match (14 to 53).
- All 14 boards fail. Each board reports only the muted values of section 2 (and SlashSchedule `opacity`).
- A temp copy with the four muted hex values mapped to `#1d2421` and `;opacity:0.5` removed passes G6b. No other value of today breaks the closed palette.

Acceptance checks for the gate:

- `node h_gallery.js` prints `PASS G6b0` on every run. After step 4 it prints `PASS G6b` and exits 0.
- Negative check: copy `kd-ui/project/` to a temp folder. Add `color:#5d6963` to one board, then run `KD_DIR=<copy>/ node h_gallery.js`. The output holds `FAIL G6b - muted text in: <board> [color #5d6963, hex #5d6963]` and exit code 1.
- Main, Rail and Diary stay outside `BOARDS` until the teammate sweeps them.

## 5. Build order

Each step adds its boards to `BOARDS` together with the sweep. G6b0 lands in step 1. `main` passes after each step.

Harness set for every step: `node h_gallery.js`, `node lens/checks.js`, `node h_sender.js`, and the board harnesses in the table. Pass: 0 fails.

| Step | Boards | Muted lines | P / D / R (+ consequent) | Parity scripts | Board harnesses |
|---|---|---|---|---|---|
| 1 | Plan, Team, PlanResume, PlanFresh, AgentSession · add G6b0, G6b | 33 | 30 / 2 / 1 (+2) | `snap_g5.js <out> Plan,Team,PlanResume,PlanFresh`; `snap_as.js` | — |
| 2 | DailyDay, DailyHandoff, Invite, MissionChat | 65 | 59 / 3 / 3 | `snap_boards.js` (DailyDay, DailyHandoff); `snap_g5.js <out> MissionChat,Invite`; `snap_status.js` (mounts DailyDay) | — |
| 3 | DailyAgents, SlashPlan | 31 | 28 / 3 / 0 | `snap_boards.js` (DailyAgents); `snap_one.js <out> SlashPlan.dc.html` | `h_ui.js` |
| 4 | SlashStatus, SlashSchedule, SchedulePage · `BOARDS` holds all 14 | 52 | 44 / 6 / 2 | `snap_sm.js`; `snap_status.js` | `h_tabs.js`, `h_rev.js`, `h_edit_due.js` (change line 309), `h_cron.js`, `h_page.js`, `h_status.js`, `node harness.js kd-ui/project/SchedulePage.dc.html` (change line 13), `builderb/harness.js` on SlashSchedule |
| 5 | Composer placeholders, 14 boards, after Q1 · add G6b check 5 | — | — | all six snapshot scripts (the `placeholder` attribute is in the snapshot) | `h_page.js` (change line 7), `h_ui.js` (line 20, outcome a) |

Totals: 161 / 14 / 6 (+2) on 181 lines.

### Parity runs

Plain run (text and structure):

1. Copy `kd-ui/project/` to `parity/before-mt<N>/` before the step.
2. Run the step scripts once with `KD_DIR=$PWD/parity/before-mt<N>/` and once without, as `parity/run_pair.sh` does.
3. `diff` the outputs. The scripts drop `style`. A PRIMARY-only board gives an empty diff. Accept only the rows below.

Style-keeping run (S19):

- Add `KEEP_STYLE=1` to the six snapshot scripts. With it set, the `style` attribute stays in the output.
- Add `MAP_MUTED=1`. With it set, each style value has `#5d6963`, `#3c4641`, `#b9c4bd` and `#8a948e` replaced by `#1d2421`, and `;opacity:0.5` removed, before the write.
- Run the before-snapshot with `KEEP_STYLE=1 MAP_MUTED=1` and the after-snapshot with `KEEP_STYLE=1`. Then `diff`.
- A pure color swap gives no diff. The `<style>` cursor rules are not in a snapshot; a grep proves them (below).

Expected style diff rows (beyond the removed nodes of DELETE rows):

| Board · line | Expected style change |
|---|---|
| SchedulePage 108 | `e.what` span gains `font-weight:500` |
| SchedulePage 123 | footer `font-size:12.5px` → `12px` |
| MissionChat 101 | `color:#7a470c;font-weight:500` |
| MissionChat 244, 273 | done chip `background:#e2efe9;color:#164f42` |
| MissionChat 245, 274 | done title loses `color` |
| SlashPlan 74, 75 | labels gain `font-weight:500` |
| SlashSchedule 1583 | Schedule (no reason) `background:#eef1ee;color:#1d2421` appended; no opacity, no cursor in style |
| Invite 25 | `color:#fff` |
| Invite 36, 52, 63, 79 | new `<span style="color:#9a5b12">` nodes |
| Team 62 | `color` and `font-size:12.5px` removed |
| DailyDay 33 | the flex row and two rules become one `height:1px;background:#d9ded9` rule |
| AgentSession 66 (new) | new node `color:#1d2421` in stopped and failed |

Expected plain diff rows that are not a deleted string:

- SlashSchedule: each plain button node gains `aria-disabled=false`. The Schedule button with no reason gains `aria-disabled=true`.
- DailyAgents: scenario buttons "… (L4)" for three, approvals and refused.
- Invite 36, 52, 63, 79: each line splits into text nodes around the "(planned)" span.
- SchedulePage 27: clock text ends " · local zone".
- AgentSession stopped and failed: one new text node "A reply starts a new run."

Setups added to the parity scripts (S18):

| Script | New setup | Shows |
|---|---|---|
| `snap_sm.js` | `SlashSchedule slash daily`, `SlashSchedule slash feature`: seed, then `c.renderVals().onInput({ target: { value: '/' } })` | command menu without `menuFoot` |
| `snap_sm.js` | `SlashSchedule empty`: `c.setState({ ...c.seed(<first scenario key>, 'daily'), turns: [] })` | line 77 empty state as PRIMARY |
| `snap_sm.js`, `snap_status.js` | `SlashStatus slash`: `onInput('/')`; `SlashStatus from`: `onInput('/status from=')` | menu without `menuFoot`; completions without `completionNote` |
| `snap_boards.js` | `DailyAgents slash`: `onInput('/')` | menu without `menuFoot` |

Proof for each DELETE and REWRITE row. Each grep runs on the board file. Pass: `grep -cF '<string>' <board>` prints 0, or 1 for the new words.

| Board · line | Snapshot setup that renders it | Grep acceptance check |
|---|---|---|
| SchedulePage 27 | `snap_sm` SchedulePage busy | "' · local zone'" → 1 |
| SchedulePage 41 | `snap_sm` SchedulePage busy | "Pre-built page" → 0; "zoneLabel" → 0 |
| SchedulePage 43 | `snap_sm` SchedulePage busy | "Every schedule item of yours" → 0 |
| SchedulePage 123 | `snap_sm` SchedulePage busy | "Text that a model wrote" → 0 |
| MissionChat 140 | `snap_g5` MissionChat plain | "Decide in either place" → 0 |
| MissionChat 156 | `snap_g5` MissionChat plain | "One item, two places" → 0 |
| DailyDay 33 | `snap_boards` DailyDay | "Each message of the day" → 0 |
| SlashSchedule 70 | `snap_sm` every SlashSchedule setup | "Outside requests through MCP" → 0 |
| SlashSchedule 184 | `snap_sm` SlashSchedule slash daily / feature (new) | "menuFoot" → 0 |
| SlashStatus 129 | `snap_sm` SlashStatus slash (new) | "menuFoot" → 0 |
| SlashStatus 137 | `snap_sm` SlashStatus from (new) | "completionNote" → 0 |
| SlashPlan 142 | none: `snap_one.js` mounts the default only | "sends work to a chat" → 0 |
| DailyAgents 70 | `snap_boards` every DailyAgents scenario | "engineerNote" → 0; "Click Yumi in the strip" → 0 |
| DailyAgents 149 | `snap_boards` DailyAgents slash (new) | "menuFoot" → 0 |
| DailyHandoff 43 | `snap_boards` DailyHandoff plain | "Or try one" → 0 |
| Invite 25 | `snap_g5` Invite admin | "Team mode later" → 0 |
| Invite 42 | `snap_g5` Invite guest | "A guest has no Daily" → 0 |
| PlanResume 38 | `snap_g5` PlanResume earlier | "Each message stays in the UI" → 0 |
| PlanFresh 25 | `snap_g5` PlanFresh plain | "does one job" → 0 |
| PlanFresh 81 | `snap_g5` PlanFresh menu | "Add a resource to this chat" → 0 |
| AgentSession 33 | `snap_as` every scenario | "scenarioNote" → 0; "Preview approximation" → 0 |
| AgentSession 66 (new) | `snap_as` stopped, failed | "A reply starts a new run." → 1 |

Cursor rules: `grep -cF 'button[aria-disabled="true"]{cursor:not-allowed}'` prints 1 in MissionChat, SlashSchedule and DailyAgents.

## 6. Records

- Owning page: `docs/brainstorm/workbench-service.md`, section "Chats". In the worktree `.dev/handoff-ui-preview-2/`, line 91 holds the ruling of 2026-12-06. Record there, under that line: the G6b0/G6b gate as the acceptance check (`node h_gallery.js` prints `PASS G6b0` and `PASS G6b`), the four state role colors, and the disabled-control form. If Ulrich takes outcome (b) of Q1, record the placeholder exception there too.
- Canvas: `kd-ui/project/canvas.json`, `notes.s1` ("Rule of the preview", rules 1–17). Append one numbered rule at the end of the text: `\n18. The UI shows no muted text and no secondary text until the user asks for it. The primary text states each fact alone.` The rest of the s1 text stays byte-equal. Check: the new text minus that one appended line is byte-equal to the text of today.

## Open question

- Q1 · Placeholders, for Ulrich. No composer has a visible label, so the rule as stated removes every placeholder. Outcome (a): delete every placeholder, keep the hidden labels, and add G6b check 5 that bans a non-empty placeholder. Outcome (b): keep a name-only placeholder as an owner exception, with G6b check 5 that bans a hint mark. Step 5 holds either outcome. Steps 1–4 do not wait.
