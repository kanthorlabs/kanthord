# Slice 2b: mount rules

Status: planned, as an outline. Not started. Its session details this plan, and the human rules it, before the build. It starts after 2a is done.

`2-agent.md` holds the trials and the rulings of slice 2.

## Result

The run command refuses a mount that would show the container the home directory, the root directory or a directory that contains them. Code enforces plan ruling 22.

## Outline

- Before the build, the session runs the `dbc` skill on the contract of 2a, because this layer changes it.
- `run` resolves the source of every mount to its real path first, so a symbolic link cannot hide a refused directory.
- It refuses the home directory, the root directory and any directory that contains the home directory. A directory inside the home directory is accepted.
- It refuses a target that is `/`, and two mounts with the same target.
- Each refusal has its own error code under `error.container.mount`. The codes join `contracts/src/v1/agent.ts`, so this layer changes a contract.
- The proof is new cases in `e2e/agent.test.ts`: each refused source, a symbolic link to a refused source, and an accepted directory inside the home directory.

## To rule when this layer starts

- Whether a known credential directory inside the home directory is refused too, for example `~/.ssh`, `~/.aws` and `~/.pi`. Plan ruling 22 does not name them.
- How the authentication file of pi stays a mount that is accepted. Plan ruling 56, in pull request #34, mounts that one file for the option `--credential` of layer 4a. So a rule that refuses `~/.pi` as a directory must still accept the file. Trial T9 of #34 shows that the file alone on a read-only mount works for a key that does not change.
