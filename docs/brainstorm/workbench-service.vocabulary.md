---
title: Workbench Service Vocabulary
---

# Workbench Service Vocabulary

This file holds the values and the examples of the terms that [workbench-service.md](workbench-service.md) owns.
This file is not a design document, and `workbench-service.md` stays the single source of truth.

## workbench session

An agent session that a human drives with one agent of the catalog, through the chat of the dashboard or through the API.
The term names no closed set.
Ulrich picks `swe@1` on the Agents page and starts a workbench session in the chat.
In that session, `swe@1` pulls "Add password reset", a dependency of "Account recovery", and reads the plan of "Billing".

## run

The work of the agent on one message of a workbench session.
The term names no closed set.
Ulrich writes "List the open dependencies of Account recovery". The run of `swe@1` on that message holds 3 turns of pi and ends with the list.

## chat

The view of a set of workbench sessions under one chat record: Daily, a project chat or a feature chat.
The kinds form a closed set: `daily`, `project` and `feature`.
Ulrich opens Daily and asks Yumi where Passkey sign-in stands. Later he opens Acme Platform › Plan · Passkey sign-in, and Jeremy answers there.

## call

The start of one new workbench session of a target agent with one request. The human calls with `@`. An agent calls through a chat tool, and the call waits for a human approval.
The term names no closed set.
In Daily, Ulrich picks RE, `re@1`, with `@` and asks it to judge the criterion of "Backfill credential ids". The result posts to Daily.

## call chain

A session, its caller, the caller of that caller, and so on, up to a session with no caller session.
The term names no closed set.
Yumi calls `re@1`. The `re@1` session asks to call `re@1` again, and KanthorD refuses it, because `re@1` is in its call chain.

## Needs you

The list of each item that waits for a decision of one human. An approval of a chat session, an open schedule item and a schedule proposal are items of it.
The term names no closed set.
Yumi asks to call `re@1`. The approval shows in Needs you of Ulrich, and a decision in one place closes it in each place.

## agent session page

The page of one called session: every message and tool step, and one composer. A human replies in it as in the session.
The term names no closed set.
Ulrich opens the agent session page of the `re@1` session that Yumi called, and reads each tool step.

## schedule grant

A permission that a human gives to an agent on its enablement. It stays until a human removes it. It lets each session of that agent create a schedule item with no approval for each call.
The term names no closed set.
Ulrich grants the schedule tool to Yumi once. Later, Yumi creates "Check Acme Mobile at 09:00" with no approval card, and Daily shows a card for it.

## schedule item

One entry of the schedule of one human: a reminder, a status, or a timed act.
The kinds per layer form a closed set: Reminder (L1), Status (L2), and the pause or the resume of a project or a node (L4).
Ulrich types `/schedule every weekday 08:30 status Acme Mobile` in Daily. Each weekday at 08:30, KanthorD posts the status group of Acme Mobile in Daily.

## status component

One part of a `/status` answer. It answers one question about one scope from engine reads.
The components form a closed set: Today's schedule, Needs you, Why work waits, Changes since, Running now, Projects, Node states and Node.
Ulrich types `/status Acme Mobile`. The card shows Needs you · 3, Why work waits, Running now and Node states · 13 nodes.

## daily status

The status group of all projects that KanthorD posts at the first open of Daily on each local day.
The term names no closed set.
Ulrich opens Daily at 08:05 on Saturday. The daily status shows his schedule of the day, 16 items in Needs you and 20 node ends since Friday 16:52.
