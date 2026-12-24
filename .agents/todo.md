# To do

Problems that we found and did not fix right away. Read this list before you plan a layer. Delete an entry when it is fixed.

| Problem | Why not now | Review |
|---|---|---|
| macOS refuses a sandbox inside a sandbox, so a task cannot verify code that starts KanthorD's own sandbox | No task starts a sandbox yet | Before the first task that does |
| The agent can read the login of pi, because the whole pi process runs in the sandbox | The runner is temporary. The harness can run only `bash` in the sandbox. | When we plan the harness |
| A test file without a test passes `node --test` | Only a person who reads the tests can see it | When we plan the evaluation |
| The store and the logs are on one machine, without a backup. The evaluation needs them. | There is nothing to lose yet | When the first project is finished |
| Containers during verification, and testing on Linux | No task needs either yet | Before the first task that does |
| Who must approve before a merge, and whose feedback reaches the agent | The owner merges every pull request | When we plan GitHub |
| A script that writes the help text of every command into the documents | The commands must exist first | When every command is finished |
