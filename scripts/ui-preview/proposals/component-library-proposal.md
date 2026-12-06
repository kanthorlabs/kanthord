# Component library proposal: KanthorD chat-first UI preview

Date: 2026-12-06 (revision 1). Author: Aelita (sub-agent, read-only). Saved by Aelita.

## 00. Revision 2 (2026-12-06): decisions after component-library-review.md

These override every conflicting line below.

1. Review B1: decision 1 is withdrawn. The footer line "From KanthorD state at <time>" stays, in the primary tone. Add a component StateFooter (prop `at`). L5 keeps the footer assertions as they are.
2. Review B2, B3, B4, S5: a ruled fact never goes. It stays as primary text. Keep the SchedulePage "7 days" caption and page footer, the ResultCard line "Yumi reads this text only when you ask about it.", and the When hint (still in aria-describedby). Merge the reject note into the receipt. The muted ban removes the grey tone, not the fact.
3. Review B5, B6, S3: L0 writes one shared expander in h_core.js. Use it in h_status, h_edit_due, h_sender renders, lens/h_nav expand(), and a text-level detector for h_run and builderb. Add a coverage gate: refs, lookups, clicks and renders counts stay equal or grow after each step. Add a 3-level nested fixture outside project/ (h_core takes the dir as a parameter). The expander reports an object prop that resolves to undefined.
4. Review B8: each step that adds a component file adds its canvas.json entry (board and order) in the same step, and runs lens D4.
5. Review B9, B10, S1: L1 is a decision gate. Read the runtime from the artifact files (artifact-type/dc-runtime.js). Publish the spike to a new private artifact, never to the live canvas. Spike content: ScheduleEditForm in SchedulePage, plus a throwaway 3-level chain. Check in Chrome: getElementById finds the child, the import box grows, focus and caret stay during typing, a hash link reaches a target inside a child. If the box does not grow, stop and report to Aelita.
6. Review B11: wrap the dc-import in a div with grid-column; drop the layout enum.
7. Review S2: no ScopeLine component; StatusGroup holds the scope line.
8. Review S4: widen lens D5 to `(?:[\w.]+\.)?form\.`; rewrite h_edit_due M3 and S13 as render checks. Components use their own prop names.
9. Review S6: the muted list also covers PlanResume rows dimmed by opacity (full tone, strike-through, "not in the draft"), the Invite caption #b9c4bd (primary), and each Composer gets a visible label and a short placeholder.
10. Review S8, S9: the gallery $preview width equals its canvas width (1497); measure the height after L9. The gallery shows all four scopes as sections; the `scope` prop stays for C1, C2, P9.
11. Review S10: L4 moves markup with `mode` props that keep each row as it is today. A separate step L4b fixes the drift (DailyDay and SlashStatus rows gain the form, Edit and receipt id).
12. Review S11: action NO. t1 maxW 8000 is Ulrich's edit; lens D4 no longer asserts it (fix pass).
13. Review S13: "Show components" is gated by the snapshot mode prop.
14. Review S12: the owning page is docs/brainstorm/workbench-service.md (Chats section holds the muted rule). Aelita records the library decision there.

## 0. Decisions by Aelita (2026-12-06)

1. **The state footer line goes.** Its fact moves into the sender line as primary text: "<agent> · <time> · <kind> · from KanthorD state". The StateFooter component is dropped. Harness checks on "From KanthorD state at <time>" check the sender line text "from KanthorD state" instead (section 5, step L5).
2. **"Revision counter" means the existing "Changed · hh:mm" receipt.** There is no new field.
3. **Delete the boards DailyComponents, PlanningComponents and TeamComponents.**
4. **Diary stays in the Daily row at (15200,0).**
5. **The Components gallery keeps x -57 and w 1497** (Ulrich's page edit). Only its height grows. The library columns start at x 2400.
6. **The L1 spike settles nesting, height growth, DOM isolation and harness child state.** The fallbacks stay as written.
7. **The muted-text rule (Ulrich, 2026-12-06) applies** to every per-component decision in section 1b. Ulrich's words: "ban the `muted` and secondary text until user ask for it. The primary text should express the design clearly without help of secondary text or muted text".

## Baseline (09:35)

h_status 83/0, lens/checks 20/0, h_edit_due 29/0, h_sender 16/0, builderb 0 missing; h_cron, h_da, h_tabs, h_scope, h_rev, h_page 0 fails each. All 21 templates parse.

## 0b. Blockers found

**A. No harness expands `<dc-import>`.** h_core.parse treats `dc-import` as an empty tag. render() in h_status.js and h_edit_due.js, dom() in lens/h_nav.js and tokenize() in builderb skip it. Markup that moves into a component disappears from every DOM-level check. Step L0 fixes this first.

**B. Three checks read board source text, not the rendered DOM.**
- h_edit_due M3: a regex on Main.dc.html for `<sc-for list="{{ r.acts }}">` with an `<a data-nav="chat">` inside it.
- h_edit_due S13: reads SlashSchedule.dc.html for `<form aria-label="{{`, `aria-live="polite"` and `aria-invalid="{{`, and checks that "Editing the" and "submitEdit" are absent.
- lens D5: each input in a `data-form="schedule-edit"` form must match `{{ <x>.form.(textId|targetId|whenId) }}`.
- Fix: keep the template paths `r.form.*` and `r.acts` inside components. Point M3 and S13 at the component file.

**Design rules that follow:**
- The model-level harnesses (h_scn, h_run, h_cron, h_rev, h_da, h_edit_due, h_tabs, h_scope) check renderVals() objects. Each parent keeps its view-model and passes the object as is (`group`, `comp`, `row`, `form`). Each component is a pure view of that object.
- Parent helmets hold CSS that components use: `a{color}`, `button{font:inherit}`, `code{}`, `input[aria-invalid="true"]{border-color}`, `.crumbs li+li::before{content:"›"}`. A component helmet holds only fonts and `body{margin:0}`. Components put all styles inline. The aria-invalid border comes from the view-model.

## 1. Inventory of repeated patterns

1. **Status group**: Main 69-286 (dailyStatus), 289-503 (yumiStatus); DailyDay 44-250 (dailyStatus), 255-461 (firedStatus); SlashStatus 101-308 (t.g). Identical except Needs rows. yumiStatus has no scope line (P7c).
2. **Status component block** (h3 disclosure; isSched, isNeeds, isPast, isStates, isNode, isFail): inside each group copy. Live Needs block has `h3 id="needs-you"`.
3. **Needs you row**: Main 111-161, 328-378; DailyDay ~84-120, ~295-331; SlashStatus ~142-178. DailyDay and SlashStatus lack the schedule-edit form, the `isToggle` Edit act, `receiptId` and tabindex. Main is the full version.
4. **Scope line**: Main 71-74; DailyDay 45-47, 256-258; SlashStatus 102-105; sample in Components 95.
5. **Schedule edit form** (`data-form="schedule-edit"`): Main 120, 337; SchedulePage 89; SlashSchedule 71, 138, 172; DailyAgents 181. SchedulePage adds `grid-column:1 / -1` and a preview fire button (`F.hasFire`, `F.onFire`). Receipt "Changed · hh:mm": Main 753, SchedulePage 493, SlashSchedule 1068, DailyAgents 1063.
6. **Sender line** (`<strong>` name · time · kind): ~60 copies on 15 boards; static or `t.sender`/`t.senderRest`; SlashSchedule and AgentSession add a badge. h_sender reads the `<strong>`.
7. **Human bubble** (`border-radius:12px 12px 2px 12px`): 11 boards; monospace command variant; max-width 70% or 72%.
8. **State footer**: ~45 copies on 15 boards. Removed by decision 1.
9. **Composer**: AgentSession 127, DailyAgents 253, DailyDay 513, DailyHandoff 160, Invite 152, Main 511, MissionChat 220, Plan 99, PlanFresh 118, PlanResume 136, SlashPlan 161, SlashSchedule 234, SlashStatus 363, Team 108. Variants: plain (Main, DailyDay, Plan, PlanResume, Team, Invite); commands (SlashPlan, SlashSchedule, SlashStatus, DailyAgents); handoff (DailyHandoff, DailyAgents, MissionChat); resources (PlanFresh); session (AgentSession). Input ids: ask, ask2, ask3, ask4, askd, askf, askm, askr, askday, asks.
10. **Chat header** (breadcrumb, back link): Plan 26-29, PlanFresh 26, PlanResume 26, MissionChat 24-47, Team 28, Invite 49, AgentSession 27-29. The `from=` check and back-label map repeat per script (Plan 113-116).
11. **Daily header** (strip chip, popover, Needs you pill): Main 25-62, DailyHandoff 24, SlashPlan 24, SlashSchedule 25, SlashStatus 24, DailyDay 24, SchedulePage 25, DailyAgents 26. Pill is `<a href="#needs-you">` on Main and DailyDay, `<button aria-expanded>` on Slash boards. SlashSchedule lacks aria-disabled and `startreason`. DailyAgents shows several chips. DailyHandoff adds `reChip`.
12. **Agent chips with popover**: MissionChat 26-45, DailyAgents, AgentSession.
13. **Needs you pointer panel**: DailyAgents 94, DailyHandoff 82, SlashSchedule 64, SlashStatus 64, SlashPlan 65.
14. **Approval card**: AgentSession 105, MissionChat 106, 163, DailyAgents. Variants: agent asker line; node diff with reason.
15. **Result card**: DailyHandoff 137, MissionChat 210, DailyAgents 221; AgentSession `data-entry="result"`.
16. **Handoff card**: DailyHandoff 117, MissionChat 188, DailyAgents 203, SlashPlan 102; PlanFresh "Handoff from Daily".
17. **Schedule card**: SlashSchedule 125-160; DailyAgents 231.
18. **Apply card**: Plan 71-92, PlanFresh, PlanResume, MissionChat.
19. **Plan draft**: Plan 45-58, PlanFresh, PlanResume.
20. **Schedule list rows**: SlashSchedule `t.isGroups`, Schedule block, SchedulePage groups (optional, later).
21. **Day divider**: Main, SlashStatus, SlashPlan, SlashSchedule, DailyAgents, DailyHandoff (optional, later).
22. **Planned badge**: ~28 copies; stays an inline style string, no component.
23. **Preview scenario bar** (`previewlabel`): design control, not product UI.
24. **Rail and Diary**: already components. Keep them.

## 1b. Muted and secondary text

Rule: one text tone, #1d2421, or the role color of a state (amber for planned and since, green for a receipt). Muted colors #5d6963 and #3c4641 per board today: DailyDay 68, Main 65, MissionChat 56, SlashStatus 42, DailyAgents 38, SlashSchedule 36, PlanFresh 31, PlanResume 31, DailyHandoff 29, Invite 28, SchedulePage 25, AgentSession 21, Team 17, SlashPlan 17, Plan 16, Diary 6, Rail 4.

- **StatusGroup**: scope line and "Not in this scope" keep the text, primary tone. Footer deleted (decision 1). Group note deleted.
- **StatusBlock**: band titles primary subheadings; emptyText primary; delete "To come back to a thread, use Snooze on its row."; filter label "Project" primary; delete "Each node · one cell, in plan order" (grid aria-label holds it); repository done count primary; node meta merges into the first body line; past rows primary with strike-through.
- **NeedsRow**: `r.sub` merges into one primary title ("Blocked · Add recovery codes · Acme Platform › Passkey sign-in"); since stays amber; "Skip for now" primary; reason line becomes "Reason: “…”" with an Edit button; delete `r.note`; suggestion primary with prefix "Suggestion:".
- **ScheduleEditForm**: fact lines merge into one primary heading line; labels primary; delete whenHint and remove it from aria-describedby; preview lines primary.
- **SenderLine**: primary tone; name in `<strong>`; ends with "· from KanthorD state" when the message carries state data; "(planned)" amber; scope crumb primary.
- **Composer**: placeholder one fact ("Message Daily"); delete menu and picker notes; "No agent or chat has that name." primary.
- **ChatHeader**: first crumb and "›" primary; agent meta "Jeremy · draft v1", planned amber.
- **DailyHeader**: "Sat 5 Dec".
- **AgentStrip popover**: merge to 2 primary lines ("gpt-5 · high · context 9% of 400k", "Compacts by itself near 96%"); "Size known after the next answer." primary.
- **NeedsPanel**: "17 items wait in Needs you. Open Main".
- **ResultCard**: delete "Yumi reads this text only when you ask about it."
- **ApprovalCard**: header meta merges into the title; reason primary; delete notes.
- **HandoffCard**: "Not attached" primary.
- **ApplyCard**: stat labels primary; retire paragraph becomes "No node retires. Problems 0."; delete the binding paragraph.
- **PlanDraft**: header meta merges into the title; row meta merges into the row text; delete the file name caption.
- **Rail**: delete "one chat · since 12 Mar"; "BLOCKS" heading primary; delete chat tags; empty text primary.
- **Diary**: delete "one summary per day"; meta keeps only "1 carried", merged into the summary; delete the footer note; "No day matches." primary; tag chip primary.
- **Components gallery**: purpose text primary. P9 needs "button that expands or collapses it".

Board captions:
- Main: day pill "Fri 4 Dec · 2 items carried · Open the day"; delete the fresh-context divider footer.
- SlashSchedule: delete the L5 MCP note; "No message yet…" primary.
- SlashStatus and SlashPlan: Needs pointer text moves to NeedsPanel.
- DailyHandoff: "Earlier today…" primary.
- SchedulePage: delete all three captions.
- PlanFresh: delete all three explanations.
- PlanResume: merge Loaded and Not loaded into "Loaded the summary, 4 decisions, draft v4 and 5 changes. 38 earlier messages are not loaded."; divider "Compacted Tue 1 Dec 18:00".
- Team: delete the key note.
- Invite: join line primary.
- Preview bar label: primary.

Harness effect: "Not in this scope" stays. "From KanthorD state at" changes to "from KanthorD state" (L5). "planned" and "Open the Schedule page" are not captions.

## 2. Component API

Common rules:
- Object and callback props declare `editor:null`. Read them as `this.props.x ?? SAMPLE`.
- Variant props use `enum` editors.
- Controlled when the parent passes the object; local demo state otherwise.
- No prop named `name`.
- Ids, aria strings and callbacks pass through from the parent view-model unchanged.

1. **ScheduleEditForm**: props `form` (null), `layout` enum stack|grid. Callbacks in `form`: onSubmit, onText, onTarget, onWhen, onBlur, onStop, onFire. Parent owns values, error, receipt, Esc. Hooks: `form[data-form="schedule-edit"][aria-label]`; input ids `{{ r.form.textId|targetId|whenId }}` with aria-invalid and aria-describedby; `aria-live="polite"` preview; error id; "Save"; "Stop editing". Inline invalid border.
2. **NeedsRow** (root `li`): props `row` (null), `mode` enum live|snapshot. Callbacks: focus, acts[].fn, skip, confirmYes, confirmNo, proposals[].approve/.reject. Imports ScheduleEditForm. Hooks: `li id=r.domId`; acts "Done", "Snooze to …", "Edit" (toggle with `btnId`, aria-expanded); `a[data-nav="chat"][data-board]` "Open the chat"; "Skip for now"; receipt `id=r.receiptId role="status" tabindex="-1"`.
3. **StatusBlock** (root `section id=c.domId`): props `comp` (null), `kind` enum schedule|needs|past|nodes|node|fail (demo). Callbacks: toggle, onProject, onShowAll, views[].pick, nClose. Hooks: h3 with exactly one button (`btnId`, aria-expanded, `aria-controls=bodyId`); body `id=bodyId`; heading text exactly "Name · n"; collapsed section text equals heading (F2a); live Needs block `h3 id="needs-you" tabindex="-1"` with anchor spans `h.domId`; `select id=filterId`; "Show all" with aria-label; `role="img"` grid.
4. **ScopeLine**: prop `group` (null). Hooks: "Scope: <label>", each part after `<span aria-hidden="true">·</span>`; links `#<domId>` with onClick `k.go`; "Not in this scope: …".
5. **StatusGroup**: props `group` (null), `show-scope` (`{{ false }}` for the Yumi answer). Imports ScopeLine, StatusBlock. Callbacks: toggle, statusNow. Hooks: `section[aria-label]`; `div id=compsId`; "Show components" with aria-controls; "Status now" aria-label starts "Status now". No footer.
6. **SenderLine**: props `sender`, `rest`, `state` enum no|yes (yes appends "· from KanthorD state"), `planned` enum no|yes, `crumb`, `badge` (null). Hook: name in `<strong>`.
7. **HumanBubble**: props `text`, `variant` enum text|command.
8. **Composer**: props `input-id`, `label`, `placeholder`, `value`, `variant` enum plain|commands|handoff|resources|session; `menu`, `completions`, `picker`, `chip`, `run` (null). Callbacks: onInput, onKeyDown, onSubmit, onPick, onChipRemove, onStop. Hooks: input id with `label for`; one form with one submit; aria-labels "Commands", "Completions", "Hand off to", "Call an agent", "Add a resource"; `sendreason`.
9. **ChatHeader**: props `crumbs` (null), `back`, `meta`, `chips` (null), `pill` (null). Hooks: `nav[aria-label="Breadcrumb"] > ol > li`; aria-current on last item only; no separator inside li (D7); exactly one "Back to …"; crumb links without `from=` and data-nav. Parent computes `back`.
10. **AgentStrip**: props `chips` (null), `variant` enum yumi|multi. Hooks: `stripchip`, `strippop`, `data-popup="true"`, `startreason`, aria-disabled, `popId`.
11. **DailyHeader**: props `title`, `sub`, `strip` (null), `pill` (mode enum anchor|toggle). Imports AgentStrip. Anchor keeps `href="#needs-you"`.
12. **NeedsPanel**: props `count`, `onClose`. Hooks: `needshead` (tabindex -1); `needsclose` aria-label "Close Needs you".
13. **ApprovalCard**: props `card` (null), `variant` enum agent|node. Callbacks onApprove, onReject. Hooks: `section[aria-label="Approval"]`; buttons leave after decision; "Approved · hh:mm" in a leaf element.
14. **ResultCard**: props `card` (null), `state` enum completed|stopped|failed|notstarted. Hooks: `section[aria-label="Result"]`; links with data-nav and data-board; `data-board="none"` for `#`.
15. **HandoffCard**: props `card` (null), `step` enum sent|works|result. Hook `section[aria-label="Handoff"]`.
16. **ScheduleCard**: prop `card` (null). Imports ScheduleEditForm. Hooks `section[aria-label=t.cardAria]`; toggle id with aria-expanded; `t.receiptId`.
17. **ApplyCard**: props `card` (null), `stage` enum preview|applied. Hook `section[aria-label="Apply card"]`.
18. **PlanDraft**: prop `draft` (null), callback pick. Hook `section[aria-label="Plan draft"]`, rows aria-pressed.
19. **Rail, Diary**: unchanged.

## 3. Composition

- StatusGroup → ScopeLine, StatusBlock → NeedsRow → ScheduleEditForm. ScheduleCard → ScheduleEditForm. DailyHeader, ChatHeader → AgentStrip.
- Nesting is unverified; the L1 spike settles it.
- Fallback: flatten. The view imports StatusBlock in its own loop and renders the scope line. Row markup goes inline in StatusBlock. NeedsRow and ScheduleEditForm are used at top level only.
- No slot mechanism. A view composes a message as SenderLine, text, card.

## 4. Canvas

- Delete DailyComponents, PlanningComponents, TeamComponents (files, boards, order; lens D4).
- Components.dc.html becomes the real gallery: keeps the `scope` prop and the h2 names that C1, C2, P9 check; each entry shows a live dc-import above the spec text.
- Diary stays at (15200,0). Set t4 maxW to 6160 or more.

| Board | x | y | w | h |
|---|---|---|---|---|
| Components (gallery) | -57 | 6760 | 1497 | 2400 |
| Rail | 1520 | 6760 | 280 | 900 |
| note s1 | 1880 | 6760 | 440 | — |
| StatusGroup | 2400 | 6760 | 760 | 720 |
| StatusBlock | 2400 | 7560 | 760 | 480 |
| NeedsRow | 2400 | 8120 | 760 | 360 |
| ScheduleEditForm | 2400 | 8560 | 760 | 420 |
| ScopeLine | 2400 | 9060 | 760 | 80 |
| SenderLine | 3240 | 6760 | 760 | 60 |
| HumanBubble | 3240 | 6900 | 760 | 80 |
| ApprovalCard | 3240 | 7060 | 760 | 300 |
| ResultCard | 3240 | 7440 | 760 | 280 |
| HandoffCard | 3240 | 7800 | 760 | 260 |
| ScheduleCard | 3240 | 8140 | 760 | 460 |
| ChatHeader | 4080 | 6760 | 1160 | 72 |
| DailyHeader | 4080 | 6912 | 1160 | 420 |
| Composer | 4080 | 7412 | 1160 | 360 |
| NeedsPanel | 4080 | 7852 | 1160 | 120 |
| AgentStrip | 4080 | 8052 | 420 | 360 |
| ApplyCard | 5320 | 6760 | 760 | 420 |
| PlanDraft | 5320 | 7260 | 760 | 520 |

Each w and h equals the `$preview` of its file. D4 anchors hold.

## 5. Migration order

Pass condition for every step: run all harnesses; pass counts unchanged, 0 fails, builderb 0 missing.

- **L0. Harness only.** Add h_import.js: load the child, build props (kebab to camel; `{{ }}` raw value; literal string), call `new C(props).renderVals()`, walk the child tree with the child scope. Wire into h_core, h_status render(), h_edit_due render(), lens/h_nav expand(), builderb. Allow-list of library names; leave out Rail and Diary. Pass: 09:35 baseline unchanged.
- **L1. Spike.** ScheduleEditForm in SchedulePage only (`layout=grid`). Check in the runtime: typing reaches the parent; Save shows "Changed · hh:mm"; Esc closes; getElementById focus works; the import box grows when the form opens; NeedsRow can import ScheduleEditForm. Run h_tabs, h_cron, h_scope, h_edit_due, lens, builderb.
- **L2.** ScheduleEditForm in Main ×2, SlashSchedule ×3, DailyAgents. h_edit_due S13 reads the component source. Run h_edit_due, h_scn, h_run, h_cron, h_rev, h_da, h_more, h_last, h_gram, lens D5.
- **L3.** NeedsRow in Main ×2. h_edit_due M3 reads NeedsRow.dc.html. Run h_status (M3, M4, M5, N1-N3), h_edit_due.
- **L4.** StatusBlock, ScopeLine, StatusGroup: Main, then DailyDay, then SlashStatus (fixes item 3 drift). Run h_status, lens.
- **L5.** SenderLine (with "· from KanthorD state") and HumanBubble; remove footer lines on all 15 boards, one board per change. Update: h_status M2a (sender line before Nodes · 28 holds "09:14" and "from KanthorD state"); h_sender hasSenderAndFooter (line 56), PFd (94), ASd (98) and other users → sender line matches `/· \d\d:\d\d · .* · from KanthorD state$/`, name in `<strong>`; h_cron line 93 `at.footer` → `at.senderRest` ends "· from KanthorD state"; h_rev line 23 S5 same; h_da line 9 senderRest holds "16:09" and ends "from KanthorD state". Then grep harnesses for "From KanthorD state" and "footer": 0 hits. Run h_sender, h_status, h_cron, h_rev, h_da, lens.
- **L6.** ChatHeader on 7 boards (lens D7-D9, h_page). DailyHeader, AgentStrip, NeedsPanel on 8 Daily boards (h_status M5a, lens, h_ui).
- **L7.** Composer, one variant at a time (h_scn, h_run, lens send/type, h_ui).
- **L8.** Cards (lens D12-D20, h_da, h_cron, h_rev, h_page).
- **L9.** Gallery rebuild (C1, C2, P9); delete the 3 wrapper boards and apply the canvas table (lens D4); add Rail and Diary to the allow-list and re-baseline.
- Muted-text rule: apply inside each component as it lands.

## 6. Risks

1. Settled by L1: nesting (fallback flatten); import box height growth (fallback: keep StatusGroup inline, make only leaves components); DOM isolation (hash links, focus); fresh stateless child per harness render (Rail, Diary off the allow-list until L9).
2. Standalone artboards lose the parent helmet CSS. Put all styles inline. Keep `.crumbs` in parent helmets; the ChatHeader artboard shows no "›", or use a separator span plus a D7 change.
3. The "from KanthorD state" suffix lengthens sender lines. Check wrapping on narrow boards; do not truncate.
