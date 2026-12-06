B1 - FIXED - HANDOFF.md (item deleted), workbench-service.impl.md:143 - deleted the cooling item; added agent.cooldown.list and worker.instance.get to the /status reads
B2 - FIXED - HANDOFF.md:195 - diary line for @ call and agent call; no record keeps the retirement reason
B3 - FIXED - workbench-service.md:160 - wrote the override text; line 162 unchanged and consistent
B4 - FIXED - HANDOFF.md:183 - added the Yumi wait to the L1 chats item
B5 - FIXED - workbench-service.impl.md:98 - added workbench.daily.open rule and new workbench.chat.open { project_id } rule; fixtures name the calls
B6 - FIXED - workbench-service.impl.md:163 - zone rule rewritten; message body { text, zone? } added
B7 - FIXED - workbench-service.md:64 - added the no-tool rule for chat, daily and schedule_item operations
B8 - FIXED - workbench-service.md:114 - chat agent holds workbench.session.list only; result-read sentence updated
B9 - FIXED - workbench-service.md:204 - proposal waits in Needs you; human approval creates the item; no-decision line updated
B10 - FIXED - workbench-service.impl.md:106 - context_usage null rule corrected
S1 - FIXED - workbench-service.md:29 and :50 - @ call and agent call wording
S2 - FIXED - workbench-service.md:71, workbench-service.vocabulary.md:19 - removed human message
S3 - FIXED - workbench-service.md:202 - session rule waits for L5
S4 - FIXED - workbench-service.md:145 - dashboard sends no command during a run
S5 - FIXED - workbench-service.md:91 - visible text rule limited to card and receipt text
S6 - FIXED - HANDOFF.md:189, agent.md:40, HANDOFF.md:196 - attribution fixed
S7 - FIXED - HANDOFF.md:185 - line cites corrected
S8 - FIXED - workbench-service.impl.md:116 - identity sentence names the field
S9 - FIXED - workbench-service.impl.md:142 - command.list answers the factory command table
S10 - FIXED - workbench-service.vocabulary.md:31, :33 - call definition and example name
S11 - FIXED - workbench-service.vocabulary.md:41 - added entries Needs you and lens
S12 - FIXED - workbench-service.md:129 - link retargeted
S13 - FIXED - mission-service.md:1145 - split into four lines
S14 - FIXED - HANDOFF.md:190 - dependency added
S15 - FIXED - HANDOFF.md:178 - rebase item moved under Workbench Service as sub-item of the rebase item
S16 - FIXED - HANDOFF.md (four instructions split, Changed to Update)
S17 - FIXED - HANDOFF.md:174 - workbench.chat.handoff named
S18 - FIXED - workbench-service.impl.md:101 - added pi no-file rule
S19 - FIXED - workbench-service.impl.md:156 - added Readers line and table workbench_human_zone
S20 - SKIPPED - n/a - action:NO
S21 - SKIPPED - n/a - action:NO
S22 - SKIPPED - n/a - action:NO
S23 - SKIPPED - n/a - action:NO
S24 - SKIPPED - n/a - action:NO
S25 - SKIPPED - n/a - action:NO
S26 - SKIPPED - n/a - action:NO
S27 - SKIPPED - n/a - action:NO
S28 - SKIPPED - n/a - action:NO

## Pass 2
B1 - FIXED - HANDOFF.md:183, :190, workbench-service.impl.md:121 - chats L1 builds daily.open and chat.open; schedule L1 adds the zone; chats fixture drops the zone
B2 - FIXED - workbench-service.impl.md:163 - zone rule no longer overrides the Tools rule
S1 - FIXED - workbench-service.md:114 - chat agent tool set lists the chat tools and the schedule tool
S2 - FIXED - workbench-service.impl.md:117 - request line limited to agent calls
S3 - FIXED - workbench-service.md:164 - creation rule adds the L5 path
S4 - FIXED - workbench-service.impl.md:98-100 - default_configuration added to daily.open, chat.open and the fresh context
S5 - FIXED - workbench-service.md:83, workbench-service.impl.md:99 - one project chat per project; 404 refusal and unit test listed
S6 - FIXED - workbench-service.impl.md:76 - pi file rule aligned
S7 - FIXED - workbench-service.impl.md:101 - first-session post stays in memory; daily.open posts the card again after a restart
S8 - FIXED - workbench-service.impl.md:162 - Readers clause for workbench_human_zone
S9 - FIXED - workbench-service.md:197, :199 - three placements added
S10 - FIXED - workbench-service.impl.md:121, HANDOFF.md:184 - sentences split
S11 - SKIPPED - n/a - action:NO
S12 - SKIPPED - n/a - action:NO
S13 - SKIPPED - n/a - action:NO

## Pass 3 (working tree on top of 8d3ec32b)
R1 - FIXED - workbench-service.md:15,64,65,114,164-168; workbench-service.impl.md (L3 agent tool bullet, new "Acceptance checks of L3"); workbench-service.vocabulary.md (new "schedule grant"); HANDOFF.md (L3 schedule item, new Agent-component grant item) - schedule grant replaces the per-call approval of the agent tool; L5 propose-only unchanged; grant covers the agent tool only (design page, HANDOFF L4 item); agent-to-agent handoff approval unchanged
R2 - FIXED - workbench-service.md:152,171-178,186; workbench-service.impl.md (daily.open day_start, parser, snooze due_at, fixtures, check 1 and 4, unit test lists); HANDOFF.md (schedule L1 item, diary UTC day) - workbench_human_zone and every zone input and reader deleted; UTC only
R3 - FIXED - HANDOFF.md (SG-Q7 Added item, now [x]) - ruling recorded; SG-Q14 untouched
R4 - FIXED - workbench-service.impl.md:99 - one sentence on workbench.chat.open
R5 - FIXED - workbench-service.md (Today card, two new bullets); workbench-service.impl.md:96,160 and new L1 check 6; HANDOFF.md (diary item) - day_start kept as a field of the Daily chat record; day end is day_start plus 24 h; Later today and the diary use it; the daylight saving shift stated in one sentence; the earlier "UTC day" diary wording replaced

## Pass 4
B1 - FIXED - workbench-service.md:193 - day end rule attributed to Aelita
B2 - FIXED - workbench-service.impl.md (L3 tool bullet, L3 check 2) - each call reads schedule_grant again; grant refusal text; check 2 tests the open session
B3 - FIXED - workbench-service.md (new Decided by Aelita bullet in Schedule), workbench-service.impl.md (apps unit tests) - one UTC pattern per item; refusal text; both cases; both example inputs in the apps unit tests
S16 - FIXED - workbench-service.md:165-166, HANDOFF.md:163 - Ulrich: standing permission grant; Aelita: field schedule_grant on the global enablement, applies to the runs of each human
S17 - FIXED - agent.md (Agent configuration), HANDOFF.md:163, :193 - field in the owning page; L3 item points to the Agent item; agent.enablement.put named
S18 - FIXED - workbench-service.impl.md (L3 tool bullet) - due_at in UTC, day_start in the system prompt, Daily card shows local time
S19 - FIXED - workbench-service.md:15, HANDOFF.md:191,196,355, workbench-service.impl.md (Readers, snooze, unit test lists), workbench-service.vocabulary.md (schedule grant) - long sentences split, "standing" removed from the vocabulary
S20 - SKIPPED - n/a - action:NO

## Pass 5
L1 - FIXED - workbench-service.md (Chats: strip popover, agent session page, breadcrumb and back link bullet; Agent calls result line), workbench-service.vocabulary.md (lens entry replaced by agent session page), HANDOFF.md (workbench item 170; shared apps item) - lens removal as in C.12; rulings-addendum.md lies outside the repo and is skipped
S1 - FIXED - workbench-service.md (Tools, Agent calls tool set, Commands /status bullets, new Status and Daily status sections, Today card lines) - status components; Decided marks of Aelita kept
S2 - FIXED - workbench-service.impl.md (Chats record daily_from, restart line, Commands reads replaced by the status module list, daily.open, check 4, new Acceptance checks of the status) - G.2
S3 - FIXED - workbench-service.vocabulary.md - entries status component and daily status
S4 - FIXED - HANDOFF.md (status item, agent status tool item, Cost since item under Workbench; Mission Service read item; lines 190, 191, 198 edited; line 198 shared sentence written once) - G.4

## Pass 6
B1 - FIXED - workbench-service.impl.md:214,218 - fixture pauses node 2 before the block; check 3 window after the pause and before the block
B2 - FIXED - workbench-service.md (Projects rule; "Today's schedule shows from L1 of the schedule." after the matrix) - both rules on the design page
S24 - FIXED - workbench-service.vocabulary.md (schedule item example), workbench-service.md (held Status waits for the daily status)
S25 - FIXED - workbench-service.impl.md (status card details render as plain text)
S26 - FIXED - workbench-service.md (agent session page bullets, call chain breadcrumb)
S27 - FIXED - workbench-service.impl.md (project.binding.list, project.agentConfiguration.list)
S28 - FIXED - workbench-service.md (old choice card sentence deleted)
S29 - FIXED - workbench-service.vocabulary.md (Needs you lists the open schedule item)
S30 - FIXED - workbench-service.impl.md (status checks moved to the end of Commands), HANDOFF.md (link to the checks anchor)
S31 - FIXED - workbench-service.md (scope and no approval rule of workbench--status--get)
S32 - FIXED - workbench-service.md, workbench-service.impl.md, HANDOFF.md (long sentences split, "nodes that run now")
S33 - SKIPPED - n/a - action:NO

## Pass 7
E1 - FIXED - workbench-service.md (Schedule: Aelita edit bullet; new "Edit" and "Due item" subsections; Schedule page row bullet) - Decided marks of Aelita kept (edit form, one open run, Daily Reminder has no project and an act shows under its target); the Ulrich Needs you ruling, the Today card and status lines, and the live list rule are not repeated because the Status section and the Due item already hold them
E2 - FIXED - workbench-service.impl.md (L1 and L2 record, readers, result codes with snoozed, revision and .update contract, three error codes, acceptance checks 7-10, both unit test lines)
E3 - SKIPPED - workbench-service.vocabulary.md:43 - the Needs you entry already lists the open schedule item (pass 6)
E4 - SKIPPED - HANDOFF.md - line 198 already holds the shared sentence (pass 5)

## Pass 8
B1 - FIXED - workbench-service.md:164, HANDOFF.md:200-201 - every Ulrich status ruling dated 2026-12-05; Aelita decisions keep 2026-12-06
S35 - FIXED - workbench-service.md (Due item) - the Needs you row offers no Edit
S36 - FIXED - workbench-service.impl.md (.snooze signature) - place added
S37 - FIXED - workbench-service.impl.md - the three schedule codes moved from the general Error codes table into the Schedule section under the .update bullets
S38 - FIXED - workbench-service.impl.md (checks 7, 9, 10) - commands, UTC marks, item of check 2
S39 - FIXED - workbench-service.md (Edit) - long sentence split
S40 - SKIPPED - n/a - action:NO
