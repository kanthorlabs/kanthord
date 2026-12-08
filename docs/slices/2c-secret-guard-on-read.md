# Slice 2c: secret guard on `read`

Status: planned, as an outline. Not started. Its session details this plan, and the human rules it, before the build. It starts after 2b is done.

`2-agent.md` holds the trials and the rulings of slice 2. R5 and R11 rule this layer.

## Result

The agent refuses to read a file that holds a secret, and reads a clean file. The model receives the reason, never the value.

## Source

The secret guard is an extension of the agent (R5), in `agent/src/extension/secret-guard.ts`. The working example is `dotagents/hooks/secret-guard` at commit `8f4da4e`. Its pi adapter (`pi.ts`) blocks a `read` call in `tool_call` when its scanner (`scan.sh`) finds a secret in the file. T2 proves the same mechanism through the SDK. The scanner is ported to TypeScript with the same behaviour (R11).

## What the port keeps

- **13 kinds of secret:** an AWS access key id, an AWS secret access key, an AWS session token, a URL or DSN with a password, a Go MySQL DSN with a password, a private key, a GitHub token, a Slack token, a Stripe live key, a Google API key, an Anthropic or OpenAI key, a password or secret literal in code, a password or secret in an env file.
- **The exemptions:** a path under `e2e/`, `test/`, `tests/`, `testdata/` or `__tests__/`, and a file named `*.test.*`, `*.spec.*` or `*_test.go`. A variable whose name starts with `E2E_`, `TEST_` or `DEBUG_`. A value that starts with `debug_` or `test_`. A DSN on `localhost`, `127.0.0.1` or `192.168.x.x`. A placeholder such as `${NAME}` or `<password>`. A JSON Web Token.
- **The reason** names the kind and the line numbers, at most five lines for each kind. It never holds the value.
- **It fails closed.** When the scan fails, the read is refused.

## What the port changes

- The scanner is TypeScript next to the extension, not `bash` with `grep` and `sed`. It runs inside the agent process, so the image needs no extra program.
- The 17 regular expressions of `scan.sh` stay regular expressions, by the grant of the human (R11). They sit under the marker comment `// allow-regex: <reason>` of plan ruling 45.
- The code follows the other lints: linear branches, no comment.

## Proof

- The case list of `dotagents/hooks/secret-guard/test.sh`, about 110 cases, ported to `e2e/`.
- The fake scripts one `read` for each file, so one agent run covers one group of cases.

## Known cost

The two copies of the scanner can drift apart after the port.

## A second use, not in this layer

Plan ruling 47 says that code checks a file before it is published. In slice 3 a worker publishes the session file and other files as evidence. The scanner of this layer can serve that check, so it is written as a function that takes a text and needs no agent. Slice 3 decides whether it uses it. The plan of slice 5, in pull request #34, names the same use: a session file and a record of dogfooding pass this scanner before they leave the machine.
