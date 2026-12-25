# To do

Problems that we found and did not fix right away. Read this list before you plan an epic. Delete an entry when it is fixed.

| Problem | Why not now | Review |
|---|---|---|
| macOS refuses a sandbox inside a sandbox, so a task cannot verify code that starts KanthorD's own sandbox | No task starts a sandbox yet | When we plan epic 3 |
| The agent can read the login of pi, because the whole pi process runs in the sandbox | The runner is temporary. The harness can run only `bash` in the sandbox. | When we plan epic 4 |
| A test file without a test passes `node --test` | Only a person who reads the tests can see it | When we plan epic 5 |
| The store and the logs are on one machine, without a backup. The evaluation needs them. | There is nothing to lose yet | When the first project is finished |
| Containers during verification, and testing on Linux | No task needs either yet | Before the first task that does |
| Who must approve before a merge, and whose feedback reaches the agent | The owner merges every pull request | When we plan epic 6 |
| A script that writes the help text of every command into the documents | The commands must exist first | When we plan epic 8 |
| A task that crashed must find where it stopped. Running `prepare` again on half-finished work would block it wrongly. | We removed `phase` from the state, because nothing used it yet | When we plan epic 3, and again for epic 7 |
| An agent that lacks information cannot ask. Its task ends with a limit error, which hides the real reason. | pi has no built-in way to ask | When we plan epic 4 |
| Node refuses to run TypeScript from an installed npm package, so the install needs a build step or a git checkout | One machine with a checkout is enough now | When we plan epic 8 |
| The runners of the two skill evaluations are copies that differ in a few lines | A shared runner needs a place outside both skills | When a third skill gets an evaluation |
| The shards of CI are split by the number of test files, not by their time | All tests take seconds | When a shard comes near its limit of 5 minutes |
| `planning-story` let eight mistakes into the plan of epic 0. It needs five rules: run the gaps again after stories are merged or added; the "today" of a later story is stated in the Build of an earlier one; a command in a Requirement is tried on a case where right and wrong differ; after a decision, search the documents for sentences that it makes wrong; a worker reads the definition of a rule that is reused from an earlier version. The planning skills also need a last step: `anthropic/claude-opus-5-6:high` reviews the outcome and sorts its findings into one-way and two-way decisions, and the owner sees the outcome and the findings. | Four stories of epic 0 change the `eval/` folders, and a change of a skill needs a new primary run | After `code-functions` is merged and before we plan epic 1. The primary run that is planned there is the measurement before the change. Measure each changed skill again after it. |
| `planning-story` let a story test a package that no story installs: `code-reach` checks the import of pi, and pi was planned for epic 4. `code-names` had the same gap with `zod`, and a sentence in its Requirement worked around it. Evaluate whether the skill finds such a gap, then give it the rule: a package is installed by the first story whose code or test needs it. | The same as the entry above: a change of a skill needs a new primary run | With the entry above, after `code-functions` is merged |
| The repository on GitHub enforces none of the rules for `main`. Set them together: only squash merges are allowed, with the title of the pull request as the subject; the branch is deleted after the merge; no wiki; `main` needs a pull request, a passed `check` and a branch that is up to date, also from the owner. | The job `check` does not exist before the `ci` story, and a rule that needs it would stop every merge | After `ci` is merged |
| Node 26 ships without Corepack, so `corepack enable` in the workflow uses the Corepack of the GitHub runner image, whose version we do not pin | The `ci` story names `corepack enable`, and another way to get pnpm is a new dependency | When the workflow fails at the install, or when we raise Node or the runner image |
