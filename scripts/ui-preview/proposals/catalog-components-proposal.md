# Catalog components proposal (revision 1, 2026-12-06)

Author: Aelita (sub-agent, read-only), saved by Aelita. Source: the designer's report in the session. This file holds the decisions and the plan in short form. Board paths are relative to kd-ui/project/.

## 00. Revision 2 (2026-12-06): decisions after review/catalog-components-review.md

These override every conflicting line below. Every review item with action YES is accepted.

1. B1: no ActionCard. ItemCard gets `kind` enum blocked|merge|followup|linkupdate (the MissionChat cards loop). Action maps to ItemCard kind=merge.
2. S5 replaces decision 3: DailyDay 68-74 maps to ApprovalCard variant=node, header text "Your act" from data.
3. S6: no `mirror` prop on ItemCard. SenderLine gets a `tag` text prop for "also in Needs you". Owner rule: the board places SenderLine and StateFooter around a card; a card component never draws them.
4. B2: `is` is built from one list of all slot names, false for each other slot; each slot sc-if has hint-placeholder-val.
5. B3: builderb/static.js is dead (record it in HANDOFF notes of the preview, not in code). Each step adds its new component files to cl/static_changed.js.
6. B4: use by reference is part of this plan. Each component step pairs with its first board switch (parity snapshot per S13). Exit check (new, in h_gallery): the signature markup of each entry (for example `<section aria-label="Approval"`) occurs only in its component file.
7. B5 and S11: h_gallery renders with the h_status walk, attributes each expansion to its article, checks the mapped component name (S2), 41 items with 7/21/8/5 per scope, unique ids on scope all, no text sample when live, the signature exit check (as entries land), and a muted scan of component files and Components.dc.html for #5d6963, #3c4641, #b9c4bd and text opacity below 1. It prints lines that cov.js measure() reads; it joins COMMANDS in G1 with --record.
8. S3: CMa renders the gallery (scope all) through the expander and tests the rendered text.
9. S4: demo state is keyed by `sample`; a controlled instance keeps no local state.
10. S7: `uid` only on StatusGroup, StatusBlock, NeedsRow, ScheduleEditForm, AgentChip, ApprovalCard; nested imports get a derived uid.
11. S8: StatTile has no `tone`.
12. S9: Progress, Stat and Page link say "No view uses it yet" in Used in.
13. S10: G1 = the gallery restructure plus the Schedule item form entry on ScheduleEditForm plus h_gallery. ProgressCard moves to G2.
14. S12: lens D7-D9 run in the V steps of Team, Invite, Plan, PlanFresh, PlanResume, MissionChat. ChatHeader takes the back link href and text as props.
15. S13: the parity snapshot covers every builderb scenario and lens stateSets state, normalizes data-sc-host wrappers, includes onClick presence, button type and `for`, and lists the intended text diffs per step.
16. S14: add the 'all' header text, put the pages section in daily, and rename the gallery board title to "Shared components".
17. S15: G7 names its drop ids and reason.
18. S16: each new board w ≤ 760.
19. The merged StatusGroup (title h3 with counts, no scope line, no footer, no note) is live; samples follow it.
20. First board switches (G1-G2 review S7, S8): SenderLine and StateFooter first on AgentSession (V step). Receipt first on StatusBlock (done in G2b, no id) and, for the focused variant with `id` and `tabindex="-1"`, first on SchedulePage; the `id` prop is added in that step. Add the G5 signature or board literal as each switch lands.
21. Diary step (named, not done in G4): add Diary to `LIBRARY`, run the parity snapshot on its 13 importers, switch Diary.dc.html:22-28 to DiaryEntry with `entry` data only (no style strings), change the tag color #5d6963 to primary, and add the G5 literal for the Diary entry markup.
22. MissionChat header step (named, not done in G5): switch MissionChat.dc.html:24-47 to ChatHeader when ChatHeader nests AgentStrip with a derived uid. Run lens D7-D9 and the MissionChat parity snapshot.
23. MissionChat sender step (named, not done in G5): switch the sender line with the `tag` pill (MissionChat.dc.html:68) and the footer (:70) to SenderLine and StateFooter in the AgentSession follow-up of item 20.

## 0. Decisions by Aelita

1. R4: Status group purpose text becomes: "One card per status: a title with counts, then one block per component. Each block heading holds a button that expands or collapses it." P9 checks this text and the expanded StatusGroup h3 title.
2. R6: accepted. ChatHeader helmet may hold the one rule `.crumbs li+li::before{content:"›"}` (same as the parents).
3. Q6: DailyDay 68-74 (aria-label "Action", a Discard act inside KanthorD) maps to ItemCard with an act kind in its V step. It is not ActionCard.
4. Q1: delete DailyComponents, PlanningComponents, TeamComponents in G7 (also from canvas.json and builderb/static.js).
5. Q2, Q3, Q4, Q5, Q7, R1, R2, R3, R5, R7, R8, R9: designer recommendation accepted.
6. StateFooter stays: status groups carry no footer (merge M1), every other card built from KanthorD state keeps "From KanthorD state at <time>".

## 1. Facts from the code
- F1: `<dc-import name>` is read once at compile time; no dynamic name. Gallery uses one literal `sc-if` slot per component file inside the entry loop.
- F2: do not use `dc-props` (h_core does not spread it).
- F3: each new file joins h_core `LIBRARY` in the step that adds it.
- F4: h_edit_due K1 reads `new C({scope:'daily'}).renderVals().items`: keep `items` filtered by scope.
- F5: h_sender CMa scans raw Components.dc.html text: samples live in each component file; the gallery passes only enum strings.
- F6: P9 looks for scope-line text that only the plain-text sample holds; rewrite P9 in G3.
- F7: C1 exact headings in daily scope; C2 no "Progress" heading in daily, no "Stat" in shared. Entry names stay h2.
- F8: builderb/static.js lists the wrapper boards and DailyLens.
- F9: existing component samples show one state; add a `sample` enum and copy the ScheduleEditForm pattern (`this.props.form ?? this.sample()` with local demo state).

## 2. Mapping (41 entries: shared 7, daily 21, planning 8, team 5)
E existing, X extract (board lines), N new.
- Progress N ProgressCard. Action N ActionCard. Escalation X MissionChat 66-90, Invite 114-128 → ItemCard mirror=no. Mirrored action item X MissionChat 68 → ItemCard mirror=yes. Receipt X NeedsRow 75, MissionChat 83-85, DailyDay 77-80 → Receipt leaf variant inline|card. Evidence X Team 44-48 → EvidenceCard. Chat breadcrumb X Plan 26-29, PlanFresh 26-27, PlanResume 26-27, MissionChat 24-47, Team 28-36, Invite 49-50, AgentSession 27-41 → ChatHeader sample chat|session.
- Status group E StatusGroup sample=daily. Schedule, Needs you, Nodes, Node E StatusBlock sample sched|needs|states|node. Schedule item form E ScheduleEditForm. Fired schedule item, Needs you approval row, Inbox item E NeedsRow sample reminder|approval|inbox. Diary entry X Diary 22-28 → DiaryEntry. Day summary X DailyDay 31-38 → DaySummary. Page link N PageLink. Agent chip X DailyAgents 29-84 and strip chips → AgentStrip (imports AgentChip) sample yumi|multi. Agent popover X Main 32-56, DailyAgents 35-66, DailyHandoff 62-75, AgentSession 42-52 → AgentChip sample closed|open. Handoff X DailyHandoff 117-130, SlashPlan 102-118, DailyDay 57-61, PlanFresh 47-51 → HandoffCard target=chat. Handoff to an agent X DailyAgents 194-208, MissionChat 188-201 → HandoffCard target=agent. Agent result card X DailyHandoff 137-146, DailyAgents 212-218, MissionChat 210-214, AgentSession 96-104 → ResultCard state completed|stopped|failed|notstarted. Agent approval card X MissionChat 163-181, AgentSession 105-125, DailyAgents 222-235 → ApprovalCard variant=agent; Approval card (planning) X MissionChat 106-122 → variant=node. Agent schedule card X SlashSchedule 119-141, DailyAgents 175-190 → ScheduleCard (imports ScheduleEditForm). Sender rule → SenderLine + StateFooter. Empty agent picker row X DailyHandoff 162-178 → HandoffPicker sample full|empty.
- Question X Plan 34-37, SlashStatus 115-124, SlashSchedule 183-192 → QuestionCard mode text|choices. Plan draft X Plan 45-58, PlanFresh 72-82, PlanResume 86-96 → PlanDraft. Apply card X Plan 71-92, PlanFresh 86-100, PlanResume 111-127, MissionChat 129-144 → ApplyCard stage preview|applied|retire. Resource panel X PlanFresh 139-161, PlanResume 146-166 → ResourcePanel sample fresh|resume. Resource request X PlanFresh 60-68 → ResourceRequest. Session summary X PlanResume 49-59 → SessionSummary. Resume brief X PlanResume 64-80 → ResumeBrief.
- Stat N StatTile tone neutral|blocked|done. Capacity X Team 77-89 → CapacityTable. External thread X Team 55-65 → ExternalThread. Invite X Invite 67-82 → InviteCard. Members X Invite 135-145 → MemberList.
- Out of catalog scope: HumanBubble, Composer, DailyHeader, NeedsPanel (proposal L6, L7).

## 3. Common API rules
- One file per component, `$preview` set; object/callback props `editor:null`; variants `enum`; `uid` string prop (default the lowercase name) prefixes every sample id.
- Controlled when the parent passes the object; uncontrolled `this.sample()` from `this.state` otherwise.
- Inline styles; helmet only font link and body margin (R6 exception); primary #1d2421 or a state role color; ruled facts stay as primary text.
- Samples from the boards; catalog text only where no board draws the entry (Progress, Stat, Page link, Action). ProgressCard draws a segmented phase stepper and two meters with values as text: "prepare done, tasks 2/3 current, verify and release to do; turns 14 of 40; wall 18 of 60 min; Open the trace".
- Existing components gain `sample` (StatusGroup daily|fail; StatusBlock sched|needs|states|node|fail; NeedsRow blocked|reminder|approval|inbox) and `uid`. View-model shapes do not change.

## 4. Gallery (Components.dc.html)
- `scope` options all|shared|daily|planning|team, default all; C1, C2, P9, K1 pass their scope.
- renderVals: `items` (selected scope), `sections` [{heading, intro, items}], per item `is` {Name:true}, `variant`, `uid`, `live`.
- Markup: sc-for sections → section with h1 and intro → sc-for items → article in two columns minmax(0,760px) minmax(0,1fr). Left: wrapper div min-width 0 and one `sc-if` + literal `dc-import` per component, passing only strings/enums. Right: h2 name, built/planned tag, purpose, Reads/Acts/Posted by/Used in, all primary text. Interim `live:false` entries keep the text sample; G7 removes that branch.
- `$preview` width 1497; height measured after G7; x -57, y 6760 unchanged.

## 5. Canvas
New columns from x 3240, 840 apart, from y 6760, gaps ≥ 80; t4 maxW 7360.
- 3240: Receipt, StateFooter, SenderLine, ChatHeader, ProgressCard, ActionCard, ItemCard, EvidenceCard.
- 4080: HandoffCard, ResultCard, ApprovalCard, ScheduleCard, HandoffPicker, PageLink.
- 4920: AgentStrip, AgentChip (420×420), DaySummary, DiaryEntry (300 wide).
- 5760: QuestionCard, PlanDraft, ApplyCard, ResourceRequest, SessionSummary, ResumeBrief, ResourcePanel (340 wide).
- 6600: StatTile (240×120), CapacityTable, ExternalThread, InviteCard, MemberList.
Each w,h equals `$preview`; shift boards below when a measured h grows.

## 6. Build order
Pass condition each step: `node cov.js` cov ok, no IMPORT MISSING, builderb missing 0, no count drop without `--allow-drop` and a logged reason. Each new file: canvas entry (boards and order), h_core LIBRARY, lens D4.
- G0: the StatusGroup merge has landed; record the baseline.
- G1: ProgressCard + gallery restructure (scope all, sections, is, live, slot pattern) + new h_gallery.js in cov.js (each live item expands exactly once, no live item shows its text sample, ids unique).
- G2: Receipt, StateFooter, SenderLine, StatTile, ActionCard, PageLink, EvidenceCard.
- G3: `sample` and `uid` on the four existing components; wire 9 entries; new Status group purpose text; rewrite P9.
- G4: HandoffCard, ResultCard, ApprovalCard, ScheduleCard, HandoffPicker, AgentChip, AgentStrip, DaySummary, DiaryEntry.
- G5: QuestionCard, PlanDraft, ApplyCard, ResourcePanel, ResourceRequest, SessionSummary, ResumeBrief, ItemCard, ChatHeader (lens D7-D9).
- G6: CapacityTable, ExternalThread, InviteCard, MemberList. All 41 live.
- G7: remove the text branch; delete the wrapper boards; measure the gallery height; t4 maxW.
- V1…Vn (later): one board per step switches to the components with a render parity snapshot (tags, text, ids, aria, href, data-*, labels) before and after; order Team, Invite, Plan, PlanFresh, PlanResume, MissionChat, DailyHandoff, DailyAgents, SlashSchedule, SlashStatus, SlashPlan, DailyDay, AgentSession, Main strip, Diary, then Receipt inside NeedsRow, StatusBlock and the cards.
