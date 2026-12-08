# Slice 2d: secret guard on command output

Status: planned, as an outline. Not started. Its session details this plan, and the human rules it, before the build. It starts after 2c is done.

`2-agent.md` holds the trials and the rulings of slice 2. R12 rules that this layer is built.

## Result

The output of a `bash` call that holds a secret reaches neither the model nor the session file.

## Why

In trial T5 a scripted `bash` call printed the file that `read` had refused. A guard on `read` alone does not hold. The session file of an agent run becomes an evidence in slice 3, and an evidence is published (plan ruling 47). A secret in the session file would be published with it.

## Outline

- The scanner of 2c reads the output of every `bash` call in `tool_result`. When it finds a secret, the reason replaces the whole output. The Claude adapter of dotagents does the same (`claude-bash.sh`). Its pi adapter has no such guard.
- When the scan fails, the reason replaces the output too.
- The proof asserts on two places: the request that the fake receives after the call, and the session file.

## Known limit

A command that encodes its output passes, for example with `base64`. The guard lowers the chance that a secret leaks by accident. It is not a boundary. The boundary is the mount list.
