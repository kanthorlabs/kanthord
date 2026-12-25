# To do

Problems that we found and did not fix right away. Read this list before you plan a layer. Delete an entry when it is fixed.

| Problem | Why not now | Review |
|---|---|---|
| macOS refuses a sandbox inside a sandbox, so a task cannot verify code that starts KanthorD's own sandbox | No task starts a sandbox yet | When we plan layer 3 |
| The agent can read the login of pi, because the whole pi process runs in the sandbox | The runner is temporary. The harness can run only `bash` in the sandbox. | When we plan layer 4 |
| A test file without a test passes `node --test` | Only a person who reads the tests can see it | When we plan layer 5 |
| The store and the logs are on one machine, without a backup. The evaluation needs them. | There is nothing to lose yet | When the first project is finished |
| Containers during verification, and testing on Linux | No task needs either yet | Before the first task that does |
| Who must approve before a merge, and whose feedback reaches the agent | The owner merges every pull request | When we plan layer 6 |
| A script that writes the help text of every command into the documents | The commands must exist first | When we plan layer 8 |
| A task that crashed must find where it stopped. Running `prepare` again on half-finished work would block it wrongly. | We removed `phase` from the state, because nothing used it yet | When we plan layer 3, and again for layer 7 |
| An agent that lacks information cannot ask. Its task ends with a limit error, which hides the real reason. | pi has no built-in way to ask | When we plan layer 4 |
| Node refuses to run TypeScript from an installed npm package, so the install needs a build step or a git checkout | One machine with a checkout is enough now | When we plan layer 8 |
