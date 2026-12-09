# Slice 2f: message to an agent run

Status: planned, as an outline. Not started. R24 adds this layer. D31 proposes that it needs 2a and starts after 2e, in wave 4. Slice 3 starts after it. Its session details this plan, and the human rules it, before the build.

`2-agent.md` holds the trials and the rulings of slice 2. The design of a message is in `5-dogfooding.md`, under "Message", with plan ruling 55 and R4 of slice 5.

## Result

`agent run` passes its standard input to the agent, and `agent prompt` reads a message from it while the agent works or after it settled. The worker of slice 3 can then send the errors of an output file back to the agent (R21, R24).

## Why

R21: when the output file breaks its schema, the worker sends the errors back, so that the agent knows what to fix. R24: they go as a message of plan ruling 55. An agent run of 2a reads no input and ends when the agent settles, so no message can reach it. Layer 5a planned this option for the orchestrator. R24 moves the part of the agent here, and 5a keeps the message record and the worker.

## What T8 showed

Trial T8 of `5-dogfooding.md`, on 2026-12-08, with `podman run -i` and one JSON line on the standard input for each message:

- A message during a tool call waits until the call ends, and enters the next request.
- Two messages during one call enter in order, and the agent settles once after both.
- A message after the settle starts a new turn in the same session. The request holds every earlier message.
- At the end of the input, the process exits with 0, and one session file holds every message.

## Outline

- `agent run` gains an option that passes its standard input to the container, as `podman run -i` does.
- `agent prompt` reads one message from each line of its standard input. A message during a turn enters after the current tool call. A message after the settle starts a new turn.
- `agent prompt` ends when its standard input is closed and the agent has settled. The worker closes the input at the end of its hold time (R4 of slice 5). Without the option, `agent prompt` ends at the settle, as in 2a.
- Under R22, a message needs no new event: pi gives `message_start` and `message_end` with the role `user`, and `queue_update` while it waits.
- The form of a line is a contract, in `contracts/src/v1/agent.ts`.
- The proof is `e2e/agent-message.test.ts`: a message during a scripted tool call is in the next request that the fake receives, a message after the settle starts a new turn, and the end of the input ends the agent run.

## To rule when this layer starts

- **The name of the option of `agent run`,** and whether a message can reach an agent run that was started without it.
- **The form of a message line.** One JSON object with the text, or the text alone on one line. A JSON object can carry a kind later. R4 of slice 5 rules one kind for now.
- **What ends `agent prompt`** when the input stays open and no message comes: the worker closes it, or a limit of time of `agent prompt`. The hold time belongs to the worker (R4 of slice 5), so the first is the proposal.
- **The DbC run** on the contracts of 2a, 2b and 2e first, because this layer changes the contract of 2a.
