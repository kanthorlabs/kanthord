# Slice 2e: output of an agent

Status: planned, as an outline. Not started. Its session details this plan, and the human rules it, before the build. It starts after 2d is done. Slice 3 starts after it.

`2-agent.md` holds the trials and the rulings of slice 2. R16 rules that this layer is built.

## Result

A worker reads what an agent run produces by a program. The agent run prints one JSON line for each event, it ends with a reason, and the agent writes an output file with its claim. A contract defines the three parts.

## Why

Layer 2a gives the last text of the agent and an exit code. Plan ruling 59 asks for a contract of what an agent produces for its worker. The ruling is in pull request #34, which is not on `main` yet. Its document `docs/slices/5-dogfooding.md` holds the proposal of the form, under "Output of an agent". The reasons that it gives:

- **The limit of cost** (plan ruling 58). The worker stops an execution at its limit, so it must know the cost while the agent runs.
- **The pull request** (plan ruling 57). The worker makes it, so it needs what the agent did and each decision with its door.
- **The end.** The worker must know whether the agent says that it is done or that it cannot go on.

## Outline

The form below is the proposal of #34. It is ruled when this layer starts.

| Part | Form |
| ---- | ---- |
| Event | The standard output of `agent run`: one JSON line for each event. The start. The end of a turn with its usage. The start and the end of a tool call. The settle. The end with its reason. |
| End | The exit code, and the reason in the last event. |
| Output file | One Markdown file that the agent writes to its writable place before it settles. It has the form of a record file: `claim` in the frontmatter, and the sections `summary`, `decision`, `remaining`, `blocker` and `suggestion`. |

- The claim is `completed` or `blocked`. A claim is not an outcome: the verification decides (plan ruling 40).
- No output file is a valid output. An agent that was stopped wrote none.
- The agent still writes no record (plan ruling 49). The worker checks the output file by its schema and writes each record itself.
- The session file is not part of this contract. Its format belongs to pi.
- The event of a message that was taken is not in this layer. Layer 5a builds the message and adds that event.
- The schemas are a contract in `contracts/src/v1/`, in their own commit.
- The proof is new cases in `e2e/agent.test.ts`: the events of a scripted agent run, the usage that the fake sent, the end of a stopped agent run, an output file that follows its schema, one that breaks it, and none.

## What it changes in the layers before it

- **The contract of 2a.** With exit code 0, the standard output holds the last text of the agent today. This layer replaces it with the event lines. So the session runs the `dbc` skill on the contract of 2a before the build.
- **The tests of 2a.** Each case that reads the standard output changes its expectation. A change of an expectation in `e2e/` is a level 2 decision, and the pull request of this layer says so.
- **The guard of 2d.** An event must not hold what the secret guard took out. The worker writes the events to a file, and that file can be published (plan ruling 47).
- **The stop of 2a.** A stopped agent run prints its end with the reason `error.agent.prompt.stopped`. A killed container prints no end. The `run` process still reports `error.container.command.killed`.

## To prove by a trial when this layer starts

No trial of slice 2 ran for this layer. Read from the documents of pi 1.8.0 on 2026-12-08, and not run:

- A session gives its events through `subscribe`, and `agent_settled` says that pi will not continue (`docs/sdk.md`).
- An assistant message holds its usage, with the tokens and a cost (`docs/session-format.md`).
- `tool_execution_end` reports every tool call that ended (`docs/extensions.md`). Whether it holds the output before or after an extension changed it in `tool_result` is not known. The answer decides how an event stays behind the guard of 2d.

## To rule when this layer starts

Pull request #34 lists the first two as O1 and O2, and O3 for the worker.

- **The form of the output file.** A contract, one-way. If its definition holds an `entity` and a `schema`, it enters `contracts/src/v1/convention.test.ts`, and the lists of that test change with it.
- **How the agent comes to write the output file.** #34 proposes the prompt first, and a client tool when the numbers show that the agent forgets the file or breaks its form.
- **The list of events and the columns of each.** A contract, one-way. Every name is in snake_case and singular (plan rulings 26 and 32).
- **What the usage of a turn holds:** the tokens only, or a cost too. A cost needs a price for each model in the models file.
- **Whether an event holds the output of a tool call,** or only its name and how it ended.
- **Where the last text of the agent goes,** once the standard output holds events.
- **The option of `agent prompt` that names the path of the output file.**
