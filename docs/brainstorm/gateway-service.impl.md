---
title: Gateway Service Implementation
---

# Gateway Service Implementation

This file holds the implementation rulings for the mechanisms that realize [gateway-service.md](gateway-service.md).
This file is not a design document, and `gateway-service.md` stays the single source of truth, so a mechanism here never overrides a rule there.
A ruling that names a package, a product or a version is deliberate.
A change to it changes the API surface, human authentication or the forwarding contract.

The implementation adds no package.
Node.js 24.15.0 and the installed set satisfy every requirement.
The installed set provides `node:sqlite` `DatabaseSync`, `node:crypto` `hkdfSync`, `hono/jwt`, and `hono/testing` `testClient`.
It also provides `zod` `toJSONSchema` and the `hono` middleware `cors`, `body-limit`, `request-id`, `timeout` and `http-exception`.

## Transport

`@hono/node-server` at 2.1.1 serves one Hono application from `hono` at 4.13.3.
The server binds the address and the port that `convict` at 6.2.5 resolves.
It uses no TLS.
Every service is a module of one process.
The Hono router dispatches each request to the handler of the service that owns the requested operation.
The handler is a module-level function, and each service registers its routes on the Hono application at startup.
The Gateway registers the routes in specificity order: at the first segment where two paths differ in kind, the static segment comes before the parameter segment. So `GET /api/agent/prompt` matches before `GET /api/agent/:agent_name`, whatever order the services declare.

## Configuration

[architecture.impl.md](architecture.impl.md) holds the configuration file, its field index, and the rule that the file is the only source of a value.
The Gateway Service owns the section `gateway`, and it declares the fields below.

- `gateway.bind` holds the bind address, as a string, it defaults to `127.0.0.1`, and the format accepts any IP address.
- `kanthord config init --gateway-bind <address>` writes that address to `gateway.bind`. The container image holds no configuration file and sets no bind address. A container binds `::`, which accepts IPv4 and IPv6, only after the operator runs `kanthord config init --gateway-bind ::` once, before the first start.
- `gateway.port` holds the port, in the `port` format of `convict`, and it defaults to `31415`.
- `gateway.allowed_hosts` holds the host allowlist, as an array of strings, and it defaults to `127.0.0.1:31415` and `localhost:31415`.
- `kanthord config init --gateway-allowed-host <host>` appends a host to that default. `tailscale serve` and a reverse proxy forward the original `Host` header. On port 443 that header carries no port, for example `mac.tailnet.ts.net`.
- `gateway.allowed_origins` holds the origin allowlist, as an array of strings, and it defaults to `http://127.0.0.1:27182` and `http://localhost:27182`, the origins of the dashboard.
- `gateway.base_path` holds the path prefix of the whole HTTP surface, as a string, and it defaults to `/`. The format accepts `/` or one or more segments of `[A-Za-z0-9._~-]`, each after a `/`, with no trailing slash, for example `/s/kanthord`.
- `kanthord config init --gateway-base-path <path>` writes that path to `gateway.base_path`. A proxy forwards the full path unchanged, so the proxy needs no rewrite and no custom header.
- `gateway.auth.token_lifetime` holds the lifetime of a token in seconds, in the `nat` format of `convict`, and it defaults to 31536000, which is one year.
- `gateway.auth.version` holds the version of the signing key, as a positive integer in the `nat` format of `convict`, and it defaults to `1`. Every authentication field lives under `gateway.auth`.
- `gateway.idempotency_ttl` holds the record duration in seconds, as a positive safe integer, and it defaults to `86400`.

## The start record

After the listener opens, the Gateway Service writes one log record at level `info`. For a bind that is not loopback, the message is `Gateway Service started`.

- The field `bind` holds the value of `gateway.bind`.
- The field `port` holds the port of the open listener.
- For a loopback bind, the message is `Gateway Service started. A loopback bind accepts connections from this host only.` A loopback bind is an address in `127.0.0.0/8`, `::1`, or the IPv4-mapped form of a `127.0.0.0/8` address.
- The level stays `info` for every bind, because a loopback bind is the default and no failure.
- A container with a loopback bind answers no connection that arrives through its published port. The record names the bind, so the operator finds that cause in the log.
- The record goes to the operational log: standard error by default, which `podman logs` shows, or `kanthord.log` of the state directory with `log.destination: file`. A `log.level` above `info` hides the record.

## Access policy

Every registered operation declares one access policy value: `human`, `client`, `worker`, `guest`, `human_or_worker`, `human_or_service`, `public`, `delivery` or `service`.
A `worker` operation accepts only a [worker token](gateway-service.vocabulary.md#worker-token).
A `guest` operation accepts only a guest JWT. The policy check accepts a `GuestIdentity` for `guest` only. Every `human` route refuses it with 401, and a `guest` route refuses a human identity with 401. A `human_or_worker` operation accepts a human JWT or a worker token, and its handler reads the kind of the caller identity.
A `human_or_service` operation declares `services`, a non-empty list of service names. Every other policy declares no `services`, and registration throws otherwise.
The route of a `human_or_service` operation accepts a human JWT. The direct adapter accepts a human identity or the [service identity](project-service.vocabulary.md#service-identity) of a listed service.
The direct adapter refuses every other service identity with 403 `gateway.access.service_refused`. The handler reads the kind of the caller identity.
The emitted contract gives a `human_or_service` route the `bearerAuth` scheme, as for `human`. A `human_or_service` operation is a workbench tool, because the policy accepts a human.
Registration throws at startup when an operation declares none.
A request that matches no route returns 404.
A `service` operation and a `direct: true` operation have no route, so a request for either returns 404.
The policy value lives in the operation registry, so one declaration drives the authentication middleware and the emitted contract.

## Identity on the wire

One `Authorization` header carries one scheme.
`Bearer` carries the JWT of a human and the JWT of a machine. The `kind` claim of the token states which one: `human`, `client`, `worker` or `guest`.
A machine presents its JWT on every request, including the registration route, and no request presents another credential.

## Human authentication

A human presents a JWT as a bearer token. The default username is `KANTHORD_AUTH_USERNAME = "kanthorlabs"`.
The Gateway Service verifies the signature using its key derived from `master_key`, then checks the token claims.
The server creates no human account row and generates, hashes and stores no human password. It exposes no password-login route.
The local `kanthord auth jwt generate` command is the only issuance entry point of a human token and of the token of an external harness. For a human it accepts an optional username argument and defaults to the constant when it is omitted.
The [instance exchange](worker-service.impl.md#the-instance-exchange) mints the machine JWTs of the `worker` placement.
Server startup issues and displays no human token. The CLI exposes no human login or logout command.
A request that carries a missing or an invalid credential on a route that requires one returns 401 before request validation and before the handler runs.
`GET /api/auth/verify` declares the human access policy and returns the verified JWT's business properties as `{"kind":"human","sub":"<username>","name":"<display name>"}` with HTTP 200. Property names and values are preserved from the JWT; the response adds no aliases.
It uses the same verification chain as every human-only operation, including signature, expiry and username checks. A machine token fails this route with HTTP 401.
The response contains no raw JWT, signing key or token metadata (`iat`, `exp`, `jti`) and writes no record.

## Worker registration

Every worker instance that registers presents its machine JWT as a bearer token on `POST /api/worker/register`, and the request holds an empty body.
An instance at the `server` or the `container` placement presents it through the port transport.
The port side mints it in memory for each call under [the machine identity of a server instance](worker-service.impl.md#the-machine-identity-of-a-server-instance).
An instance at the `worker` placement presents the `client` JWT that the connection answer of the [instance exchange](worker-service.impl.md#the-instance-exchange) holds for that binding.
The operation ID is `worker.register`, and the Worker Service owns its operation declaration and scoped OpenAPI file.
This operation creates a live [registration](worker-service.vocabulary.md#registration), not a human account, client identity or worker definition.
That route declares the client access policy, and the verification of the JWT section authenticates it.
The request nominates no project, no resource identity, no subject and no kind, and the server takes all four from the verified JWT.
The Worker Service creates the registration and checks the instance count of the binding inside one transaction, so two concurrent requests oversubscribe no binding.
The instance count of a binding of a hosted worker is the length of `worker_instances`, and the count of an external harness is its `instance_count`, under [Validation](project-service.impl.md#validation).
A client identity holds at most one live registration, and a registration of a client identity that holds one answers that registration, so a restarted program keeps its runtime identity.
The route answers with the runtime identity of the registration, the resource identity of the machine identity and the worker name of the binding, and no token.

- A repeat of the idempotency key under the same client identity replays the recorded answer within one process and the TTL.
- The registration must remain live for that replay.
- Within the TTL, a repeat after the registration ends answers 409 with the stale-registration code.
- The caller registers with a new key.

## The JWT

`hono/jwt` signs and verifies with HS256, and verification pins the algorithm explicitly.

- The header is exactly `alg` `HS256` and `typ` `JWT`.
- Any other `alg`, any other `typ` and any `crit` header reject the token.
- `gateway.auth.token_lifetime` gives the lifetime of a human token and of the token of an external harness, and it defaults to one year.
- A worker token and each `client` JWT of a connection answer live `WORKER_TOKEN_LIFETIME`, 3600 s. No configuration key changes it.
- A `guest` JWT has no configured lifetime. Its `exp` is the `expires_at` of its invite in seconds.
- Each issuance generates a fresh ULID `jti`.
- A restart or another issuance revokes no earlier JWT.
- It remains valid until expiry, an increment of `gateway.auth.version` or replacement of `master_key`.
- For a `client` JWT, a removal of its worker binding, or `instance_count: 0` of an external-harness binding also ends that validity.
- For a worker token and a `client` JWT that names an instance, the end of that instance revision also ends that validity.
- An expired token returns 401.
- A human obtains a fresh token from `kanthord auth jwt generate`.
- An external harness receives a fresh token with a fresh client identity and registers again.
- A worker instance at the `worker` placement renews its tokens through the [instance exchange](worker-service.impl.md#the-instance-exchange).

The claim set is closed, and the matrix below holds for the four kinds `human`, `client`, `worker` and `guest`.

- Every kind requires `sub`, a string of 1 to 64 nonblank characters.
- For `human`, `sub` is the username. For `client`, it is a client identity: `client_identity_<ulid>` from local issuance, or the derived client identity of an instance for one binding. For `worker`, it is the id `worker_instance_<ulid>` of one instance revision. For `guest`, it is `guest_id`, 64 hex characters.
- For `human`, issuance and verification use the same username validation and preserve its exact value.
- Reissuance preserves that subject.
- The process-local caller identity stores it as `accountId`; this internal field is not a JWT claim or verification-response property.
- The response retains `sub`.
- The signing key authenticates the username in the token.
- Verification requires no account row or username allowlist.
- Every kind requires `name`, a string of 1 to 64 nonblank characters.
- It is a display name that groups nothing and authorizes nothing.
- Issuance defaults it to the username of a human and to the client identity of a `client` JWT. A worker token holds the instance name.
- Every kind requires `kind`, with the value `human`, `client`, `worker` or `guest`.
- Every kind requires `iat` and `exp`, integers of JWT Unix seconds inside the safe NumericDate range.
- `iat` is not after the verification time, and `exp` is after it, with no clock-skew tolerance.
- Every kind requires `jti`, a canonical ULID.
- `client` requires `project_id`, a `project_<ulid>` identity, and `resource_identity`, the resource identity `worker:kanthord:<binding name>` of a worker binding of that project; `human`, `worker` and `guest` forbid both.
- `client` takes the optional claims `instance_id`, the instance revision id, and `connection_id`, a `connection_<ulid>` identity. A binding of a hosted worker requires `instance_id`. An instance at the `worker` placement also requires `connection_id`. An instance at the `server` or the `container` placement and a binding of an external harness answer 401 `gateway.jwt.forbidden_claim` for `connection_id`. A binding of an external harness answers the same code for `instance_id`. `human`, `worker` and `guest` forbid both.
- `guest` requires `invite_id`, a `workbench_invite_<ulid>` identity. `human`, `client` and `worker` forbid it. A `guest` token without it answers 401 `gateway.jwt.missing_claim`.
- `reg` is no claim of any kind, so a token that holds it answers 401 `gateway.jwt.unknown_claim`.
- The two claims name a binding group, not a revision. A token supplies no configuration.
- Every kind forbids `iss`, `aud` and `nbf`.
- A claim outside this set, a claim of another type, a missing required claim and a present forbidden claim each reject the token with 401.
- Each cause has one error code under `gateway.jwt.<cause>`.
- The codes include `gateway.jwt.unknown_claim`, `gateway.jwt.missing_claim`, `gateway.jwt.forbidden_claim`, `gateway.jwt.invalid_type`, `gateway.jwt.expired` and `gateway.jwt.not_yet_issued`.
- The cause `invite_ended` gives `gateway.jwt.invite_ended`.
- Verification accepts the absence of a claim that a later version adds as optional, so an earlier token stays valid.

Verification runs in this order.

- Signature.
- Header.
- The closed claim set.
- `exp` and `iat`.
- `kind`.
- The per-kind rules.
- For `guest`, the verification calls `resolveInvite(invite_id)` of the Workbench Service. A deleted invite, or one whose `expires_at` is not after the verification time, answers 401 `gateway.jwt.invite_ended` (`JwtCause.InviteEnded`). The row gives `session_id` and `invited_by` to the guest identity.
- For `worker`, the Worker Service answers whether `sub` names a live instance revision. An ended or archived revision answers 401 `gateway.jwt.instance_ended`.
- For `client`, the Project Service answers three checks. The group `(project_id, resource_identity)` exists. Its latest row is no tombstone. An external-harness row holds an instance count of 1 or more. A native row with `worker_instances: []` passes only for a client identity that holds a live registration of the group. `iat` × 1000 is not before the `created_at` of the latest tombstone of the group.
- A group whose latest row is a tombstone, whose external-harness row holds `instance_count: 0`, or that has a tombstone newer than `iat` is an ended group. A native row with `worker_instances: []` ends no group, because each removed instance drains. An operation that declares an ended group answer replaces the 401 with that answer. Only `worker.registration.deregister` declares one.
- For a `client` JWT of a binding of a hosted worker, the Worker Service then checks in this order:
  1. `instance_id` is present, else 401 `gateway.jwt.instance_required`.
  2. `instance_id` names a live instance revision, else 401 `gateway.jwt.instance_ended`.
  3. For an instance at the `worker` placement, `connection_id` is present, else 401 `gateway.jwt.instance_required`. It is the current connection of that instance, else 401 `gateway.jwt.connection_superseded`. When the instance holds no current connection, the id becomes current, under [the connection](worker-service.impl.md#the-instance-exchange).
  4. The binding lists the instance name, or the client identity holds a live registration of that binding, else 401 `gateway.jwt.instance_not_listed`.
- A `resource_identity` of another binding kind answers 401 `gateway.jwt.invalid_type`.
- The tombstone rule refuses every token that a removal preceded, so a binding that a human removes and binds again under the same name accepts no earlier token.
- Verification reads no list of client identities because the signed token states the membership.
- A machine identity names the runtime identity of the live registration of its client identity when one exists.
- The work pull and every execution operation refuse a machine identity that names no live registration.

`iss` and `aud` are absent because the signing key derives from the `master_key` of one server under one label.
The key therefore binds a token to that server.
A `master_key` that two servers share is an unsupported configuration, which [architecture.impl.md](architecture.impl.md#one-source-for-a-secret) states.

## The signing key

The signing key is `HKDF(master_key, info = "gateway/jwt-hs256/v<auth_version>")`, where `<auth_version>` is the decimal value of `gateway.auth.version`, derived with `crypto.hkdfSync` and SHA-256 over an empty salt.
[architecture.impl.md](architecture.impl.md) holds the field `master_key` of the configuration file and the rule that a service derives its keys from it.
The Gateway Service derives the key at startup and persists neither the signing key nor the generated human JWT in its database.
[architecture.impl.md](architecture.impl.md) rules the mode of the configuration file, of its directory, of the data directory and of every database file.
A copy of the configuration file carries the signing key, so that copy permits the forgery of a token.
An increment of `gateway.auth.version` and a restart of the server invalidate every issued JWT of every kind. Every client secret changes with them. Every other key that derives from `master_key` stays unchanged, so the credential store records and the webhook secrets stay readable.
A human then runs `kanthord auth jwt generate` again for each human token and each token of an external harness.
A worker instance at the `worker` placement takes a new worker token and connects again with no human act, under [the instance exchange](worker-service.impl.md#the-instance-exchange).

## Local JWT issuance

`kanthord auth jwt generate [username] [--name <display>] [--project <project id> --binding <binding name>] [--output [path]] [--endpoint <url>] [--config <path>]` reads the validated server configuration and generates a JWT locally.
[architecture.impl.md](architecture.impl.md) declares this top-level command and its configuration path resolution.
It uses the signing-key derivation and token contract above, with the configured lifetime.
Without `--project` and `--binding` it generates a human JWT with the selected username as `sub`.
With `--project` and `--binding` it generates a `client` JWT for an external harness, and it rejects a `username` argument. The JWT holds a fresh client identity as `sub`, the project as `project_id` and `worker:kanthord:<binding name>` as `resource_identity`.
The token holds no `instance_id`, so the Gateway Service refuses it on a binding of a hosted worker.
The command derives the resource identity from the binding name, so a human never enters it. `--binding` without `--project` fails with `cli.auth.jwt.binding_without_project`. `--project` without `--binding` fails with `cli.auth.jwt.project_without_binding`. A `--project` value that is not a canonical `project_<ulid>` identity fails with `gateway.authentication.invalid_project`.
Mint one machine token for each concurrent external harness program. A program reuses its token across restarts while the token is valid.
It opens no database, so it does not check that the worker binding exists. A token that names an absent or unavailable worker binding fails its verification.
It prints only when standard output is a terminal. A failed terminal check stops issuance with `cli.output.terminal_required` and displays no token.
For a human it prints the row `token: <jwt>`.
For a machine it prints the row `token: <jwt>` and no client secret, because an external harness takes no handover.
With `--verbose` it prints the claim list after that output.
It prompts for nothing, requires no terminal on standard input and calls no route. Without `--output` it saves no client configuration.
A human who loses a token runs this command again. Starting or restarting the server issues no token and requires no terminal.

With `--output`, a JWT goes into a new private client configuration file instead of standard output.

- `--output` without a value selects the default path of the client configuration file. `--output <path>` selects that path.
- The file holds `token`, and it holds `endpoint` only when `--endpoint` is given. The command validates the document against the client configuration schema before it writes.
- The command publishes the file as `kanthord config init` publishes its file: directory `0700` when absent, temporary file `0600`, link without replacement. An existing destination fails with `system.files.publish_failed` and stays unchanged. No force option exists.
- Standard output holds only `created: <absolute path>`, so no terminal check applies. A failed publication prints no token.
- A file at another path is an export. Every reader reads the default path only.
- `--endpoint` without `--output` fails with `cli.auth.jwt.endpoint_without_output`. An invalid endpoint fails with `cli.config.invalid_endpoint`.

`kanthord auth jwt inspect [token]` decodes a JWT locally and prints its claim list.
It resolves the token from the argument, then `KANTHORD_TOKEN`, then `token` of the client configuration file.
It verifies no signature, checks no expiry, reads no server configuration, opens no database and calls no route.
It prints the claim list without the token and requires no terminal.
A token that is not three base64url segments with a JSON header and a JSON object payload fails with `cli.auth.jwt.inspect.malformed_token`. No resolved token fails with `cli.auth.jwt.inspect.token_required`.

The claim list is one `<claim>: <value>` line per claim, in signed order, between two `---` lines.
`iat` and `exp` print their Unix seconds with the UTC time as a YAML comment, for example `exp: 1822040100 # 2027-09-28T10:15:00Z`.

The daemon signs one more kind, `guest`, with the same signing key. It signs it at `workbench.invite.join`, never through `kanthord auth jwt generate`.

- The claims are `{ sub: guest_id, name, kind: "guest", invite_id }`, with `iat` and a fresh `jti`.
- `exp` is `floor(expires_at / 1000)` of the invite, so the token ends with its invite.
- The daemon stores no guest JWT. `workbench.invite.join` is no mutation, so no idempotency record holds the token.

## The client secret

Each machine JWT has one client secret, and a human JWT has none.
The client secret is `HKDF-SHA256(master_key, info = "worker/client-secret/v<auth_version>/" + sub)`, 32 bytes encoded in base64, with an empty salt.
`sub` is the client identity of the machine JWT, so each machine JWT has its own client secret.
The server stores no client secret. It derives the secret again from the verified `sub` of each request that needs it.
At the `worker` placement, the connection answer of the [instance exchange](worker-service.impl.md#the-instance-exchange) carries the client secret of each listing binding, sealed to the instance public key. `master_key` never leaves the server.
The pool host derives the client secret of a server instance for each listing binding, under [the machine identity of a server instance](worker-service.impl.md#the-machine-identity-of-a-server-instance). An external harness receives no client secret.
From a client secret, no party derives `master_key`, the signing key, the Custody key or another client secret.

- The Gateway Service owns no human account table and no client identity table.
- It owns no table of the operational database.
- The invocation chain holds idempotency records in memory.

## Request validation

One `zod` schema at 4.4.3 covers the path parameters, the query and the body of each route.
A `validate()` middleware parses each part before the handler runs and returns 400 with the issue list.
An unrecognized key gives one issue with the key at the end of `path`.
A route with a body requires the `application/json` content type.

## Delivery bytes and body limits

The `/hooks/*` handler reads `arrayBuffer()`.
It passes the exact bytes and headers to the Intake Service.
A re-serialized body breaks the signature of the platform.
It parses no JSON and validates no schema.
The `hono/body-limit` middleware permits 32 MiB on every operation.
No operation has a body limit of its own. Every route keeps `REQUEST_BODY_MAX_BYTES`.
A field bound sits in the `zod` schema of the operation. The schema of `text` of `workbench.guest.message` refines at most 16384 UTF-8 bytes.
A longer `text` answers 400 `gateway.request.validation_failed` with `details` path `body.text`.

## The forwarding contract

- The factories in `src/kernel/caller-mint.ts` create frozen human and machine identity values.
- Only the Gateway imports that file.
- `src/kernel/service-mint.ts` creates a frozen service identity value, and only the composition root of the `server` application imports it.
- `src/kernel/caller.ts` holds the identity types and the predicates `isHumanIdentity`, `isMachineIdentity` and `isServiceIdentity`.
- It records each identity value in the corresponding module-private `WeakSet`.
- A downstream service calls `isHumanIdentity` and rejects a value that it does not recognize.

The machine identity names the client identity, its project and its resource identity, which the verification confirmed, and the runtime identity of its live registration when one exists.
A direct call that supplies a machine identity passes the worker-binding check and the live-registration check again before the handler runs, so a removal reaches the direct adapter as it reaches the HTTP adapter.
The route handler passes the identity to the service function as an explicit caller argument, so a service module imports no Hono symbol.
The JWT never leaves the Gateway Service module.

### The read-only identity

- `mintReadOnlyIdentity(accountId, { inviteId, projectIds, guestName })` of `src/kernel/caller-mint.ts` mints the read-only identity. It is a frozen human identity with `jti` `reader:<invite id>`. It asserts a `guestName` that is not blank.
- `callerProvenance.reader` records the value as a human identity. It also stores the mark `{ inviteId, guestName, projects }` in a module-private `WeakMap`.
- `isReadOnlyIdentity(value)` is true for a marked value. `projectScopeOf(identity)` answers the set of projects, or `null` for an unmarked identity.
- `readOnlyInviteOf(identity)` answers the invite identity of the mark, or `null`. `readOnlyGuestNameOf(identity)` answers the guest name of the mark, or `null`.
- A guest identity holds `reader`, the read-only identity of its invite. `mintGuestIdentity` asserts it. `resolveGuest` builds it from the live invite row: `invited_by` and `project_ids`.
- A scoped identity is an identity for which `projectScopeOf` answers a set. The read-only identity and the [delegate identity](#the-delegate-identity) are scoped.
- The `recheck` rule for a marked human identity:
  - `recheckHuman` keeps the mark. It reads `readOnlyInviteOf` and `readOnlyGuestNameOf` and resolves the invite again.
  - It mints a new read-only identity with the live `project_ids` and the guest name of the mark.
  - A deleted or expired invite answers 401 `gateway.jwt.invite_ended`.
- An unmarked human identity mints again as before.
- The mutation refusal: `refuseReadOnlyMutation` answers 401 `gateway.authentication.unauthorized` for a mutation under a read-only identity.
- The refusal runs after admission and before the input parse. It therefore runs before the idempotency reservation and the handler.
- An invocation that carries a `grant` skips this refusal. The [grant claim](#the-delegate-identity) then decides the call.

### The delegate identity

- `ClientOptions.grant` of `src/kernel/operation.ts` is `{ sessionId, toolCallId }`, and `InvocationOptions.grant` has the same shape.
- Only the in-process client sets `grant`. The Workbench operation tool passes it for a call that holds a grant ticket. The HTTP route never sets it, so no request from the network carries a grant.
- `Invocation.granted` claims the grant in `execute` after the input parse. It claims with the parsed input, before the scope check and before the idempotency reservation. It runs after `refuseReadOnlyMutation` and before `refuseCancelled`.
- A mutation that carries a `grant` skips `refuseReadOnlyMutation`, so the claim decides the call.
- A call with no `grant` keeps the identity that admission gave.
- `Authentication.delegateOf(reader, grant, call)` reads `readOnlyInviteOf` and `readOnlyGuestNameOf` of the reader. It calls `claimGrant` of the Workbench Service with `{ inviteId, sessionId, toolCallId, operationId, input }`.
- `claimGrant` answers `{ invitedBy, projectIds }` or `null`. The [Workbench Service](workbench-service.impl.md#invite-grant) rules its null cases.
- A refused claim answers 401 `gateway.grant.refused`. The message is "The grant does not cover this call." The answer holds no details. These cases answer it:
  - The operation is no mutation.
  - The identity is no human identity, or it is no read-only identity.
  - The read-only identity holds no invite or no guest name.
  - The Workbench lookup is not wired, or `claimGrant` answers `null`.
  - `invitedBy` of the claim differs from the `accountId` of the read-only identity.
- `mintDelegateIdentity(accountId, { guestName, toolCallId, projectIds })` of `src/kernel/caller-mint.ts` mints the delegate identity. It is a frozen human identity.
- Its `accountId` is the inviter, `invitedBy` of the claim. Its `jti` is `grant:<tool_call_id>`.
- Its name is `<guest name> (guest)`. `cutAtCodePoint` cuts the guest name at a code point boundary, so that the name stays within `MAX_DISPLAY_NAME_LENGTH`, 64 characters, with the suffix " (guest)".
- `callerProvenance.delegate` records the value as a human identity. It stores the project scope in a module-private `WeakMap`.
- Its project scope is `projectIds` of the claim, the projects of the invite row at the claim. `projectScopeOf` answers that set, so the scope check applies to a granted call.
- `isDelegateIdentity(value)` is true for a marked value. `isReadOnlyIdentity` is false for it.
- A delegate identity lives for one invocation. No token carries it.
- `recheck` refuses a delegate identity. `recheckHuman` answers 401 `gateway.authentication.unauthorized` for it.

### The project scope

- `Operation.projectScope` is optional. Its values are the `ProjectScopeRule` constants `target`, `target_json` and `list`.
- An operation with no `projectScope` is refused for a scoped identity.
- Rule `target`: every project-bound identity in the params, the query and the body must belong to a project of the scope.
- Rule `target_json`: the same as `target`, and the body must hold `format` `json`. Any other body is refused.
- Rule `list`: the check allows the call. `narrow` limits the query `id` to the scope. `project.list` is the only operation with this rule.
- `ProjectScope` of `src/kernel/project-scope.ts` is the resolver. It takes a lookup `projectOf(prefix, id)` that answers the project of a record, or `null`.
- The composition root wires the lookup: a prefix of the Project Service goes to `project.projectOf`, and every other prefix goes to `mission.projectOf`.
- `PROJECT_BOUND_PREFIXES` holds `project`, `binding`, `mission`, `node`, `proposal`, `assessment`, `evidence` and `evidence_asset`.
- `SCOPE_IDENTITY_LIMIT` is 256.
- `check(operation, { input, scope })` answers `allowed`, `not_found` or `refused`:
  - It collects every identity of a project-bound prefix from each string leaf of the params, the query and the body.
  - It answers `refused` when no identity is found, or when more than `SCOPE_IDENTITY_LIMIT` are found.
  - It answers `not_found` when one identity has no project, or has a project outside the scope. Otherwise it answers `allowed`.
- The task id rule: the resolver does not look up a `task_` id. The mission import searches only the mission of the request. A foreign task id answers `mission.import.unknown_id`.
- `narrow(input, scope)` keeps the query ids that the scope holds. Without a query `id`, it takes every id of the scope. It answers `null` when no id remains.
- A `null` from `narrow` ends the call. The Gateway answers the status of the operation with `{ items: [], next_cursor: null }` and runs no handler.
- A cursor of a scoped list operation is a keyset value. Its decode never reads a row.
- `admitsAnswer(operation, answer, request)` is the answer check. A `Response` passes.
- The answer check fails when a `project_id` of the answer is outside the scope. For rule `list`, it also fails when an `items[].id` is outside the scope.
- The order in `execute`: input parse, grant claim, scope check, idempotency reservation, handler, answer check.
- `scopeGate` runs the scope check. The scope check runs under a scoped identity only. An invocation with no `projectScope` wiring refuses a scoped call.
- A `refused` verdict answers 403 `gateway.scope.refused`. The message is "This operation is not available in a run that a guest started."
- A `not_found` verdict answers 404 `gateway.scope.not_found`. The message is "The record is not found." The answer holds no details.
- A foreign record and an absent record give the same 404.
- `refuseForeignAnswer` runs the answer check after the handler. A failed check logs `gateway.scope.answer_refused` at level error with `operation` and `request_id`.
- The failed answer check answers 404 `gateway.scope.not_found`. The log line holds no record.

## Errors and logging

One `respondError()` function produces every failure body, in the shape `{"error":{"code","message","details"},"request_id"}`.
`app.onError`, `app.notFound`, the authentication middleware, the host check, the body limit, the validation middleware and the timeout return through it.
`app.onError` covers no middleware that returns its own response.
`hono/request-id` assigns `X-Request-Id`, accepting only `request_<ulid>` in the form that [architecture.impl.md](architecture.impl.md#the-identity-and-the-time) rules and generating a fresh identity with the `request_` prefix and `ulid()` when a request supplies no accepted identity.
The route used by request logging comes from `matchedRoutes(context)` of `hono/route`.
`pino` binds a child logger to the request identity, the method and the route.
It logs one record at entry and one at exit with the status and the latency.
A failure that is no `OperationError` answers 500 `gateway.invocation.unknown`. The Gateway logs it once at level 50 as `Request failed`, with `err`, `request_id` and the operation identity. The HTTP routes, the port adapter and `app.onError` log it.
A cancellation error of the request context answers 503 `gateway.invocation.cancelled` and logs no failure. This also applies when the error comes from the authentication of the request.
`pino` redacts an enumerated list of paths, and a test asserts each path.

- A deleted or expired invite answers 401 `gateway.jwt.invite_ended` (`JwtCause.InviteEnded`) at authentication, at recheck and in each guest operation.
- A refused grant claim answers 401 `gateway.grant.refused`. See [The delegate identity](#the-delegate-identity).
- kanthord logs the route pattern only, for example `/api/workbench/invite/join`. No log line holds an invite token.

## The operation registry

- The registry class lives in `src/kernel/operation.ts` and performs structural validation.
- The owning service declares its operations in its `contract.ts`.
- The Gateway emitter validates the OpenAPI scope of every entry when it projects the registry.

Each route registers its method, path, access policy, timeout, parameter locations, request content type and whether it is a mutation.
It registers response status codes and schemas, error responses and its security scheme.
The three operations of the MCP endpoint declare `application/json` and `text/event-stream` bodies whose schema is the MCP specification; the emitter includes them with the specification revision in their description and no JSON schema.
The tool schemas live in MCP `tools/list`.
The server emits an OpenAPI 3.1 document from the registry with `z.toJSONSchema()` of `zod` at 4.4.3.
A test validates the document with `@apidevtools/swagger-parser` at 12.1.0.
It asserts a real response against its declared schema.
A test asserts that every stored file equals the emitted file byte for byte.
A fragment has a soft limit of 500 lines. The test reports a larger fragment as a diagnostic, never fails on its size and holds no named fragment exception.
A fragment above 500 lines passes on size, because the emitter already groups every operation of one URL path into one fragment. No hard limit applies.
The test keeps its general structure checks and holds no check that exists only for one fragment.
The review unit of an OpenAPI change is the changed operation contract with its schemas. A change of the emitter or of the shared file also needs a review of the affected published output.

- An `Operation` declares the error statuses beyond the fixed set in `errors` (`src/kernel/operation.ts`). `operationResponses` of `src/gateway/openapi.ts` writes the shared `Error` response for each status of `errors`. It also writes that response for each status of `ERROR_STATUSES`: 400, 401, 403, 404, 409, 413, 415, 500, 503 and 504. The emitter writes no other error status.
- An operation whose answer can carry a 502 declares `HttpStatus.BadGateway`. The operations are `intake.action.check`, `intake.link.read`, `intake.storage.check`, `intake.storage.delete`, `intake.execution.gate_files.read`, `mission.evidence.delete`, `mission.evidence.asset.delete`, `mission.evidence.asset.complete`, `mission.evidence.asset.content.download`, `mission.node.check`, `mission.delivery.admit`, `mission.assessment.submit`, `worker.execution.change_request.get`, `worker.execution.failed_check.get` and `workbench.session.fork`.
- An operation whose answer can carry a 422 declares `HttpStatus.UnprocessableEntity` (`UnprocessableEntity: 422` of `src/kernel/http.ts`). The operations are `intake.inbound.create`, `intake.action.perform`, `project.bindingSet.write`, `project.binding.environment.get`, `project.binding.environment.set`, `worker.execution.setup.get` and `worker.handover`.
- The test of `src/gateway/openapi.test.ts` asserts that an operation with `errors: [502]` answers a 502 `Error` response next to the fixed statuses. It also asserts that an operation with no `errors` answers none.
- `kanthord gateway openapi` emits one OpenAPI 3.1 document from the `contract.ts` of each service into `static/` of the `engine` repository.
- The index `static/openapi.yaml` references one fragment for each URL path and declares no operation of its own.
- A fragment `static/openapi/<service>/<operation>.yaml` holds the path item of one URL path with every method at that path, and the full input and output schemas of each of those operations.
- `<operation>` is the alphabetically first operation identity at that path without its service prefix. A new operation that sorts first renames the fragment.
- `static/openapi/shared/components.yaml` holds only `bearerAuth`, the `IdempotencyKey` parameter and the `Error` response.
- A fragment shares no domain schema with another fragment. A shared domain schema needs a proven consumer need or a measured maintenance problem.
- The index carries the `version` of `package.json` in its `info.version`.
- It prints the absolute path of the index.

`yaml` at 2.9.0 serializes the document, and [architecture.impl.md](architecture.impl.md) already names that package for the configuration file, so this command adds none.
It starts no server, and it reaches none.
A human runs that command after a change of a route, and the repository holds the emitted directory.
The server emits no document at its start, so the start of [architecture.impl.md](architecture.impl.md) holds no emission step.
The server serves `static/openapi.yaml` and `static/openapi/` of its own package with `hono/serve-static`.
It uses the public access policy and the `application/yaml` content type.
The index answers at `GET /api/openapi.yaml`, and a fragment answers at `GET /api/openapi/<service>/<file>`. Every relative reference resolves the same on disk and over HTTP.
A client generates its own client code from that directory.
A build of a client copies the directory instead of calling a running server.

## Host and origin

A middleware rejects a request whose `Host` header sits outside the configured allowlist before authentication. The middleware also rejects a request with no `Host` header.
It does so because a browser page resolves a hostname to the loopback address.
The middleware reads the matched route first, and it skips the check for a route of the policy `client`, `worker` or `public`.
For a route of the policy `human_or_worker`, it skips the check only when the bearer verifies as kind `worker`. A human bearer keeps the check.
A request that matches no route keeps the check, so a mistyped path still receives the configuration hint.
A browser page holds no machine token, and a `public` route answers no secret, so the skip opens no rebinding path.
A worker instance on a container network therefore reaches the server under any `Host` name with no edit of `gateway.allowed_hosts`.
The rejection answers 403 `gateway.http.host_not_allowed` with the message "Host is not allowed. Add it to gateway.allowed_hosts."

- `details.host` holds the `Host` header in lower case, cut to 255 characters. It is `null` when the `Host` header is absent or empty.
- `details.field` holds `gateway.allowed_hosts`, the configuration field that the operator extends.
- The answer never lists the allowlist, so a caller outside the allowlist learns no allowed host.

The Gateway passes the accepted `Host` header to the handler as `host` of the caller context. A direct invocation carries no `host`.
`hono/cors` permits the configured origins as `cors({ origin: allowed_origins })`, and it uses no credentialed mode. The route-first skip leaves this origin rule unchanged.
The server adds no CSRF middleware, because no cookie authenticates a request.

## The embedded dashboard

The single binary serves the dashboard of the `apps` repository from the origin of the API.

- The Gateway answers a `GET` or `HEAD` request outside `/api` with the embedded dashboard asset at that path, and it requires no authentication.
- A path with no embedded asset answers `index.html`, because the dashboard routes with `BrowserRouter`.
- The Gateway adds the header `Referrer-Policy: no-referrer` to the answer for a path under `/join/`. The invite link never leaves in a `Referer` header.
- `index.html` carries `Cache-Control: no-cache`, so a new binary replaces the hashed asset names at once.
- An unknown path under `/api` keeps the 404 `gateway.routing.not_found`.
- The `Host` check and the readiness check run before the dashboard answers.
- The Gateway inserts `<base href>` after `<head>` of `index.html`. The value is `/` for the default `gateway.base_path`, else `gateway.base_path` with a trailing `/`. An embedded `index.html` with no `<head>` is a defect, and the request fails.

### The base path

- When `gateway.base_path` is not `/`, the Gateway removes that prefix once, before routing. The API routes, the preflight check and the dashboard see the path after the prefix.
- A request at the exact base path answers 301 to the base path with a trailing `/`.
- A request outside the base path answers 404 `gateway.routing.not_found`, also for a `GET` that the dashboard answers under the prefix.
- The daemon answers only under its base path. Each client endpoint carries the prefix, for example `http://127.0.0.1:31415/s/kanthord`.
- The `Host` check and the readiness check run before the base path check.
- Outside the single binary, the Gateway embeds no dashboard and every path outside `/api` answers 404 `gateway.routing.not_found`. The Vite server of `apps` serves the dashboard in development.

## Cancellation

[architecture.impl.md](architecture.impl.md#the-operation-and-its-two-entry-adapters) defines the lifetime of an operation.

- `unary` carries one request and one answer.
- `wait` ends on cancellation without ending an accepted obligation.
- `stream` carries one-way server-sent events in one open HTTP response, with every client message in a separate request.
- The Gateway owns the connection.
- The owning service owns the session under a stream.
- A close of the connection is no domain cancellation.
- The first `stream` operation is guest-facing: `workbench.guest.stream`.
- The route timeout bounds the time to the response head only. It never bounds the open stream.
- The owning service closes a stream when it revokes its grant. The Workbench Service closes the streams of an invite at its revoke and at its expiry.

The Gateway Service builds one `CancellationContext` for each request under its shutdown context, following [architecture.impl.md](architecture.impl.md#the-service-lifecycle-and-context).
It cancels that context on a client disconnect or process shutdown and releases it when the response ends.
It passes the `Context` interface in the caller context and through direct clients, authentication and component collaborators. A transport takes `context.signal` directly.
Every route takes a timeout, and the value differs by route.
The operation registry holds the timeout of a route beside its access policy, so one declaration drives both.
The default timeout is 30 s. Human verification and worker registration each take 10 s.
`GET /api/healthcheck` takes 120 s.
The work pull route takes 120 s, and its wait window is 90 s, so the handler answers before the timeout.
A route of the MCP prefix takes 900 s, because a call of the MCP server runs a tool of the Worker Service.
`worker.action.request` takes 900 s, because it runs the action performer.
`hono/timeout` returns 504 and cancels no work, so a mutation route is idempotent or it completes.
[architecture.impl.md](architecture.impl.md#the-start-and-the-stop) holds the four shutdown phases.

- The Gateway closes the listener and cancels waiting work pulls and MCP streams during quiescence.
- Each response after quiescence carries `Connection: close`. A busy keep-alive connection thus closes after its next response.
- After the drain, the stop closes every idle connection again. A keep-alive response that left after quiescence thus holds no connection open.
- Its handlers and dependencies stay available during the drain.
- The invocation chain then joins handlers and streams before rejecting every new call.
- The Gateway releases resources in the release phase.

## Component healthchecks

`GET /api/liveness` carries the [liveness answer](gateway-service.md#health-report-and-liveness-answer).
The [entry paths](gateway-service.impl.md#entry-paths) declare its access policy.

`kanthord gateway liveness` reads that route from the CLI.

- It resolves the endpoint in the order of [the client configuration](architecture.impl.md#the-client-configuration), and it sends no token.
- It checks the optional client configuration file before the request, also when `--endpoint` or `KANTHORD_ENDPOINT` supplies the endpoint. An invalid file fails the command with a local diagnostic, for example `cli.config.invalid`, while the server is healthy.
- On HTTP 200 with an answer that passes the output schema, it prints the answer as one JSON line and exits 0.
- A 200 answer that fails the schema prints `gateway.client.answer_invalid` and exits 1. Every other result also exits 1.
- A declared failure, for example 503 `gateway.liveness.unhealthy`, prints `<code>: gateway liveness: request failed` to stderr, then the rows `status` and `details`.
- A result with no usable HTTP answer fails with `cli.gateway.liveness.indeterminate`. Examples are a refused connection, a deadline and an answer with no error envelope.
- The route timeout is 30 s, and the client deadline is 31 s. The command does no retry.
- The [container healthcheck](architecture.impl.md#container-image) runs this command, because a supervisor holds no token.

The server owns the shared `HealthRegistry` and passes it to the Gateway Service.
Each service and shared component registers one map under its name: `server`, `gateway`, `custody`, `scheduler`, `worker`, `repository`, `project`, `mission`, `intake` and `tracking`.

- The `server` map contains `gateway`, `store` and `log`.
- The `store` probe checks the SQLite database with `SELECT 1`.
- The `log` probe checks the operational log descriptor.
- The Gateway Service supplies `gateway` through `Service.healthcheck()`.
- Its map contains `listener`, `authentication`, `idempotency`, `registry` and `invocation`.
- The `gateway` component of `server` summarizes that map.
- The `idempotency` probe checks the in-memory component of the invocation chain, not a database table.
- A domain map reads local state only: `custody` holds `credential`, `scheduler` holds `queue`, `worker` holds `registrations`, `project` holds `bindings`, `mission` holds `operations`, `intake` holds `events` and `tracking` holds `store`. The `events` probe reports the dispatcher of the running Intake Service.
- The `repository` map holds `toolchain`, which runs the version commands of the required tools without blocking the event loop.

The success body is `{"status":"ok","services":{"server":{"gateway":200,"store":200,"log":200},"gateway":{"listener":200,"authentication":200,"idempotency":200,"registry":200,"invocation":200},"custody":{"credential":200},"scheduler":{"queue":200},"worker":{"registrations":200},"repository":{"toolchain":200},"project":{"bindings":200},"mission":{"operations":200},"intake":{"events":200},"tracking":{"store":200}}}`.
A component code of `200` means healthy, and `503` means unavailable.
HTTP 200 requires a nonempty, entirely healthy map from each owner.
An unavailable component produces HTTP 503 with code `gateway.liveness.unhealthy` through the shared error envelope.
`error.details` holds every complete map, including healthy components, with the same structure as `services` on success.
A probe that throws, rejects, returns an empty or malformed map, or exceeds its deadline contributes `{"healthcheck":503}` under its name.
This marker reports probe failure, not a state of its individual components.
The public response includes no exception text or credentials.

Each request snapshots the registry and starts the probes concurrently.
Each probe reads the current component state.
The registry rejects an unknown name, a duplicate name and a probe that is not a function.
Each probe receives a child `Context` with a deadline of 5 s, or the earlier caller deadline.
The registry releases its timer and cancellation subscription on completion, failure or cancellation.
Each owner cancels the work that its probe starts when the caller cancels.
Caller cancellation cancels the collection and produces no success answer.
The readiness middleware returns 503 `gateway.lifecycle.not_ready` before the handler when the Gateway Service is not ready.
The health registry owns no service lifetime and starts or stops no service.

## The resource healthcheck report

`GET /api/healthcheck` carries the [health report](gateway-service.md#health-report-and-liveness-answer).
The [entry paths](gateway-service.impl.md#entry-paths) declare its access policy.
HTTP 200 implements success, and HTTP 503 implements unavailable under that rule.

- The 200 body holds only `services` and `shared`.
- `services` holds exactly `project`, `intake` and `worker`, one for each owner in the [inventory](architecture.md#resource-healthcheck).
- `shared` holds exactly `llm`, `repository`, `storage` and `agent`, the [shared components](architecture.md#shared-components) that own a resource of the inventory.
- Each owner under `services` or `shared` holds `global` and `projects`, including empty maps.
- `global` maps a resource name to an entry.
- `projects` maps a project name to a resource map.
- Each resource map maps a resource name to an entry.
- Each entry holds exactly `status`, `capability` and `failure_reason`.
- `status` takes a [resource status](architecture.vocabulary.md#resource-status): `healthy`, `unhealthy` or `unknown`.
- `capability` is a nonempty string that names the capability of the check, not a claim about other capabilities.
- `failure_reason` is null or a value of the closed enum `ResourceFailureReason` in `src/kernel/health.ts`. No remote text reaches the client.
- `failure_reason` is null if and only if `status` is `healthy`. An entry that is not healthy and has no reported value carries `unclassified`.
- The git values of `ResourceFailureReason` are `host_key_unknown`, `host_key_changed`, `key_refused`, `repository_not_found`, `host_unreachable`, `address_invalid` and `identity_unavailable`. [The failure reason of a git operation](repository.impl.md#the-failure-reason-of-a-git-operation) maps each git failure to a value.
- The HTTP values of `ResourceFailureReason` are `unauthorized`, `forbidden`, `rate_limited`, `unreachable` and `invalid_response`. The credential checks of the LLM, Repository and Storage components report them. The [failure reason of an HTTP check](#the-failure-reason-of-an-http-check) maps each failure to a value.
- The value `held_by_instance` marks a credential copy that a worker instance holds. The server holds no secret of that copy, so the check reports `unknown` with no release. [The health of an instance copy](llm.impl.md#the-health-of-an-instance-copy) states the rule.
- `unclassified` belongs to every check. It names a failure with no reported cause. A cancel by the caller is not a deadline, so it carries `unclassified`.
- `deadline_exceeded` belongs to every check. It names a check that exceeds its deadline.
- A repository binding entry carries a git value. A credential entry and an agent provider entry carry the value of the credential check. The value is an HTTP value, `deadline_exceeded` or `unclassified`, or `identity_unavailable` for an `ssh` record. An Intake Service entry and a Worker Service entry that is not healthy carry `deadline_exceeded` or `unclassified`.
- The value of a failure is the same in every component. The check of each component maps it to a status. For example, `rate_limited` is `unknown` for an LLM credential and `unhealthy` for a `github` credential. `forbidden` is `unhealthy` for an LLM credential and `unknown` for a `github` or `s3` credential.
- A resource name of the LLM, Repository or Storage component is its credential name.
- A project-scoped resource name of the Project Service is its binding name.
- An Intake Service resource name is its inbound identity.
- A global resource name of the Agent component is `<agent name>/<provider name>` for an agent provider.
- A project-scoped resource name of the Worker Service is `<worker binding name>/<runtime identity>` for a registration. Its target is `registration:<runtime identity>`. The Worker Service takes the project name and the binding name from the Project Service through the binding read of the registration. It reads no Project table.
- Each name segment uses percent encoding, including any literal `/` or `%`, so distinct names remain distinct.
- No entry name, capability or error detail holds secret material or a private endpoint URL with credentials.

The body therefore places entries at `<group>.<owner>.global.<resource>` or `<group>.<owner>.projects.<project>.<resource>`, where `<group>` is `services` or `shared`.
HTTP 503 uses the shared error envelope with code `gateway.healthcheck.inventory_failed`.
Its `error.details` holds `{"missing_inventories":["<owner>"]}`, with each owner that cannot supply its inventory.

- The Gateway Service collects the inventories before it starts the checks.
- The composition root hands the Gateway Service `collectInventories()`. It reads the inventories of the Project Service, the Intake Service, the Worker Service and the LLM, Repository, Storage and Agent components in one transaction and answers `{ entries, missing_inventories }`, so the Gateway Service holds no transaction capability.
- The composition root supplies the Intake inventory callback. In the collection transaction, the callback resolves the `project_id` of each Intake entry to the project name through `projectNameOf(tx, projectId)` of the Project Service. A failed resolution throws inside the callback, so the collection reports `intake` in `missing_inventories`.
- An owner failure adds that owner to `missing_inventories`. A failure of the transaction itself is an ordinary invocation failure.
- It deduplicates checks by target under the [resource healthcheck rule](architecture.md#resource-healthcheck), not by entry name.
- The request runs at most 32 checks concurrently across all owners.
- Each check receives a child `Context` with a deadline of 10 s from its start.
- A check that exceeds its deadline reports `unknown` with `deadline_exceeded`. The Gateway Service sets the value when the deadline ends, over every value that the check observed.
- The [route timeout](gateway-service.impl.md#cancellation) bounds the whole request.
- The report deadline is the handler start plus the route timeout minus a margin of 5 s (`REPORT_MARGIN_MS`), because the route deadline does not reach the caller context.
- At the report deadline, the report includes `unknown` with `failure_reason: deadline_exceeded` for every entry whose check has no result, a check without a start included.
- The handler calls `caller.commit` once, at the end, with the report.
- The Gateway Service cancels the checks that have no result before it answers.
- Caller cancellation cancels all checks and produces no success answer.
- Each check releases its timer and cancellation subscription on completion, failure or cancellation.

The [Project Service](project-service.impl.md#the-resource-healthcheck), the [LLM](llm.impl.md#the-resource-healthcheck), [Repository](repository.impl.md#platform-validators) and [Storage](storage.impl.md#platform-validators) components, [Intake Service](intake-service.impl.md#the-resource-healthcheck) and the [Agent component](agent.impl.md#agent-provider-healthcheck) own their check methods.
[Registration heartbeat](worker-service.impl.md#registration-heartbeat) defines the registered-instance check.

### The failure reason of an HTTP check

`failureReasonOfStatus` and `thrownFailureReason` of `src/kernel/probe.ts` map an HTTP status and a thrown failure to a value. `thrownFailureReason` gives `unclassified` for a cancel by the caller. `src/llm/probes.ts` sets the rows of the token inside the refresh window, the model list and the model call. The table applies to every LLM provider check, the `github` check and the `s3` `HeadBucket` check. The first row that matches decides.

| Condition                                                                                                                          | Value               |
| ---------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| The check exceeds its deadline                                                                                                     | `deadline_exceeded` |
| The access token of an `openai-codex` or `anthropic-subscription` record expires within 5 minutes, and the check cannot refresh it | `unauthorized`      |
| The remote answers HTTP 401                                                                                                        | `unauthorized`      |
| The remote answers HTTP 403                                                                                                        | `forbidden`         |
| The remote answers HTTP 429                                                                                                        | `rate_limited`      |
| The remote answers a status other than success, a redirect or an S3 `404` included                                                 | `invalid_response`  |
| The body of a model list does not parse                                                                                            | `invalid_response`  |
| The request fails before an HTTP answer, or a failed model call carries no HTTP status                                             | `unreachable`       |
| Any other failure, for example a check model that pi does not list                                                                 | `unclassified`      |

- `unauthorized` means that the remote refused the secret, that the OAuth refresh failed, or that the check cannot refresh an access token that expires within 5 minutes.
- An LLM check refreshes an OAuth record by [the OAuth refresh of a check](llm.impl.md#the-oauth-refresh-of-a-check). A token that the check cannot refresh answers `unauthorized` without a remote call.
- A `github-copilot` check sends the stored GitHub token and ignores the stored expiry. The remote decides.
- `forbidden` means that the remote answered HTTP 403. An LLM provider answers 403 for a secret that it accepts. GitHub and S3 can also answer 403 for a rate limit or a wrong key, so their checks report `unknown`.
- `rate_limited` means that the remote refused the request for its rate limit.
- `invalid_response` means an HTTP answer that the check cannot use. An LLM HTTP check accepts every 2xx status. The `github` and `s3` checks accept only 200.
- `unreachable` means no HTTP answer. A model call that fails with "Failed to extract accountId from token" carries no status and answers `unreachable`.
- A model call check reads the status from the response, or from the first 3 digits of the error message of pi.
- The health report logs the record `resource.health.check`. The record verify logs `credential verify failed`, and the pre-save check logs `credential check failed`. Each record keeps the redacted remote text in its field `reason`. The text holds at most 300 characters.

## Idempotency of a mutation

- Every mutation route requires the `Idempotency-Key` header, which holds a key that the client generates.
- The key has the form `idempotency_key_<ulid>`, like every other identity. The Gateway refuses any other form, a bare ULID included, with `gateway.idempotency.invalid_key`.
- `createIdempotencyKey` of `src/kernel/identity.ts` generates that value.
- The key is no identity that the server generates for an entity of its own.
- The operation registry declares a route as a mutation.
- The idempotency component runs on mutation routes alone.
- The three operations `worker.mcp.message`, `worker.mcp.listen` and `worker.mcp.close` are exempt: they declare `mutation: false`, because an MCP client carries no `Idempotency-Key`.
- A tool call that writes carries its idempotency in the request key of the Intake outbound request, which the action performer derives under [worker-service.impl.md](worker-service.impl.md#action-performer).
- Both entry adapters enter the same invocation chain, as [architecture.impl.md](architecture.impl.md#the-operation-and-its-two-entry-adapters) describes.
- Both adapters reserve the same key, meet the same 409 and replay the same recorded answer.
- The idempotency component runs in memory inside the invocation chain.
- Each record carries a TTL from `gateway.idempotency_ttl`.
- An expired record disappears.
- The component owns no table, no migration and no sweep at the start.
- A replay holds inside one process and inside the TTL.
- A restart empties the component.
- A retry after a restart runs the handler again.
- Every mutation handler is idempotent by a natural key of its own, for example a registration by its client identity, except an evidence submission of the Mission Service and an inbound create of the Intake Service, whose repeat after a restart creates a second record.
- The `caller` field holds the account of a human or the client identity of a machine. For a guest, it holds the key `guest:<guest_id>`.
- The component compares the verified caller with that field before it replays.
- A repeat under another caller reserves its own record and runs the handler.
- The registration route replays a recorded answer only while its registration is live.
- [gateway-service.impl.md](gateway-service.impl.md#worker-registration) holds that restriction.
- The fingerprint is the digest of the canonical JSON of one envelope.
- [architecture.impl.md](architecture.impl.md#the-canonical-form-and-the-digest) defines that form and digest.
- The envelope names the registry operation, path parameters, query and body after validation.
- It states the treatment of an absent field, a default and a repeated query value.
- It holds exactly the validated data that determines the operation.
- Every input that changes the effect sits inside the envelope.
- The component inserts the key with the state in progress before the handler runs.
- A repeat of a key that holds the state in progress returns 409.
- A repeat of a completed key returns the recorded status and body without running the handler.
- A repeat of a key with another route or another fingerprint returns 409.
- `caller.commit` opens its transaction on the store that the operation declares.
- The component completes the record in memory after the commit and handler completion.
- It records the status and body.
- A route that returns a secret records a redacted body.
- A repeat of that key returns 409 and no secret within the TTL.
- A timeout leaves the key in progress.
- A retry receives 409 until the operation completes or the record expires.

## Tests

`testClient` of `hono/testing` covers the logic of each handler.
A real ephemeral loopback listener covers the `Host` and `Origin` checks with the preflight.
It covers the body limit and a streaming body.
It covers a timeout against a mutation that completes and a client disconnect.
It covers the shutdown drain and the exact bytes of a delivery.
It checks the liveness response for both `server` and `gateway`, including SQLite and log health, through HTTP and direct clients.
It covers unhealthy components, a closed SQLite database, failed log health, and probes that throw or reject.
It covers empty or malformed maps, deadlines, cancellation, current component state, registry snapshots, duplicate names and unknown names.
An unavailable probe retains every healthy component in the complete 503 details map.
It asserts the failed-probe marker and the public access policy of the liveness route.
It asserts that an external resource changes no liveness answer.

- A test covers the resource report across every owner and health scope, including empty maps and every resource status.
- It asserts every entry, its capability, its name encoding and the absence of pagination.
- A test shares each target across entries and projects and asserts one check and the same result in every entry.
- A test exceeds a check deadline and asserts `unknown` without loss of the entry.
- A test exhausts the route time with queued checks and asserts a complete report before the timeout.
- A test asserts the concurrency bound across owners and cancellation of all checks on a client disconnect.
- A test asserts that an anonymous caller and a machine identity each receive 401 on the human-only health report.
- A test covers a missing owner inventory and asserts 503 and the missing owner name.
- A test supplies every inventory with unhealthy and unknown entries and asserts 200.
- A test asserts no secret material or private endpoint URL with credentials in any response.
- A test asserts that checks store no result and change no disablement, instance healthcheck, worker binding or execution.

It covers concurrent starts and restarts without token issuance or display, including redirected standard output.
It verifies that a locally generated human JWT remains valid after a restart.
It verifies the default and explicitly supplied subjects and derived-key signature, rejects an invalid subject and another master key, and asserts that no password or account row is stored.
It covers the removed password-login route and its absence from OpenAPI.
It covers a registration with a machine JWT whose worker binding is absent or unavailable, and it asserts 401 and no registration.
It covers two concurrent registrations against a binding of one instance, and it asserts one registration and one refusal.
It covers a second registration of a client identity that holds a live registration, and it asserts the runtime identity of that registration and no second registration.

- A test repeats the registration key within the TTL while the registration is live and asserts the recorded runtime identity without another registration.
- A test repeats the registration key after a restart and asserts that the handler runs again with its natural key.
- A test repeats a key after its TTL expires and asserts that the handler runs again.

It covers a repeat of a completed key under another caller, and it asserts that the handler runs and that no recorded answer is returned.
It covers an expired token and a token signed under an earlier `gateway.auth.version`, and it asserts 401 for each one.
It covers an increment of `gateway.auth.version`, and it asserts that a credential store record stays readable.
It covers a work pull of a machine identity whose registration ended, and it asserts the refusal.
It covers each code `gateway.jwt.instance_required`, `instance_ended`, `connection_superseded` and `instance_not_listed`, a `client` JWT with `connection_id` of a server instance and a `client` JWT with `instance_id` on a binding of an external harness.
It covers the Host check. A `client`, `worker` or `public` route under an unlisted `Host` passes, and an unmatched route fails. A `human_or_worker` route passes with a worker token and fails with a human token.
It emits the directory from the registry and compares it with the committed directory, and a difference fails the test.
`supertest` at 7.2.2 and `@types/supertest` at 7.2.1 have no use after this.
The implementation epic assesses their removal.

## Ingress

A delivery arrives through a tunnel or a reverse proxy. The operator exposes no listener of the server to an external network directly, whatever address `gateway.bind` holds.
The server serves the RESTful API on one listener on one port, and the delivery ingress uses the dedicated path group `/hooks/*`.
A loopback callback listener that pi-ai opens for an OAuth login session belongs to no Gateway listener. [llm.impl.md](llm.impl.md#the-oauth-login) rules that listener, and the ingress forwards nothing to it.
The operator supplies the tunnel or the reverse proxy, and the server starts none.
The ingress forwards the path group `/hooks/*` for a delivery.
It forwards `POST /api/worker/register`, `POST /api/worker/heartbeat`, `POST /api/worker/handover`, `POST /api/worker/credential`, `POST /api/worker/footprint` and `DELETE /api/worker/registration/:runtime_identity` for a worker instance.
It forwards `POST /api/worker/instance/token`, `POST /api/worker/instance/connect`, `POST /api/worker/instance/heartbeat`, `POST /api/worker/instance/work`, `POST /api/worker/session-read/:read_id/report` and `POST /api/worker/ssh/sign` for a worker instance at the `worker` placement.
It forwards the LLM credential routes that a worker token calls, under [llm.impl.md](llm.impl.md#instance-copies).
These routes are `POST /api/llm/credential` of `create`, `POST /api/llm/credential/:credential_name/revision` of `rotate`, `GET /api/llm/credential` of `list` and `GET /api/llm/credential/:credential_name` of `get`.
They also include `POST /api/llm/credential/:credential_name/report` of `report` and `POST /api/llm/credential/login/:session_id/report` of `login_report`.
It forwards the registered work-pull, claim inspection, release and MCP paths for an instance outside the host of the server.
It forwards `GET /api/openapi.yaml`, because the worker unit reads the server package version there at its start, at every placement.
It forwards the dashboard, `POST /api/workbench/invite/join` and `/api/workbench/guest/*` for a guest. The invite token is their only gate.
A stream needs an unbuffered proxy and an idle read timeout above 15 s, the interval of the keepalive.
It forwards no other path.
A delivery needs no confidentiality of the ingress, because the signature of the platform over the exact bytes proves it.
An instance presents a JWT on every request, so the ingress provides confidentiality for registration, heartbeat, work-pull and MCP traffic.
A credential handover uses encryption under keys derived from the client secret.
At the `server` and the `container` placements, the client secret never travels on the wire. At the `worker` placement, it travels only sealed to the instance public key in the connection answer.
A handover needs no confidentiality of the ingress beyond that of the JWT that carries it.
The sealed answers of the [instance exchange](worker-service.impl.md#the-instance-exchange) use HPKE base mode. Base mode gives confidentiality to the holder of the instance key only, and it does not authenticate the server.
TLS, or a path inside one host, authenticates the server to a worker instance. The worker application refuses a plain `http` endpoint outside the private address set of [the worker application](worker-service.impl.md#the-worker-application).
The server distinguishes no request of the ingress from a local request.
The path restriction therefore lives in the configuration of the ingress.
The ingress is an untrusted transport.
The signature of the platform over the exact bytes is the only proof of authenticity of a delivery.
The Gateway Service reads no `Forwarded` header, no `X-Forwarded-*` header and no client-address header for a decision.
The operator adds the public hostname of the ingress to the host allowlist for the human routes and the `guest` routes. A `client`, `worker` or `public` route needs no entry, under [Host and origin](#host-and-origin).

## Entry paths

The work pull and the registration of a worker instance are registered routes.
The MCP server of the Worker Service occupies the path `/api/worker/mcp`, and [worker-service.impl.md](worker-service.impl.md#mcp-server) declares its three operations.
A webhook delivery enters through a registered route whose handler passes it to the [Intake Service](intake-service.md#inbound-events).
Each operation declares its own access policy; a path prefix grants no policy.
`GET /api/liveness` and the OpenAPI routes declare the `public` policy.
`GET /api/healthcheck` declares the `human` policy.
`GET /api/auth/verify`, the registration inspection operations and the instance record operations of the Worker Service declare the human policy.
`POST /api/worker/register` and the registration lifecycle, credential, SSH signature, footprint report and MCP operations declare the client policy, and delivery operations declare the delivery policy.
`POST /api/worker/instance/token` declares the public policy. `POST /api/worker/instance/connect`, `POST /api/worker/instance/heartbeat`, `POST /api/worker/instance/work` and `POST /api/worker/session-read/:read_id/report` declare the worker policy.

## The client configuration file

[architecture.impl.md](architecture.impl.md) rules the command surface and the client configuration. The engine CLI specification [gateway page](https://github.com/kanthorlabs/kanthord-engine/blob/main/docs/cli/gateway.md) declares the command table of the group `gateway`.
The CLI provides no login or logout. `kanthord auth jwt generate --output` in human mode is the only flow that saves a credential, and it creates an absent file only. No command updates or deletes the client configuration file. An operator may also supply the file manually. Saving a token establishes no authenticated identity; the Gateway Service authenticates it on a later API request.
The JWT and signing key sections govern revocation.

The client configuration file holds the two fields below.

- `endpoint` holds the absolute URL of the server. It defaults to `http://127.0.0.1:31415`, which the defaults of `gateway.bind` and `gateway.port` give.
- `token` holds the JWT of a human or of an external harness, and the client presents it as a bearer token.
- The file holds no `client_secret` and no `master_key`, and the schema refuses both fields.
- `kanthord serve worker` reads no client configuration file. A worker instance reads its [instance configuration](worker-service.vocabulary.md#instance-configuration) under [the worker application](worker-service.impl.md#the-worker-application).

The environment carries the endpoint and token values.

- `KANTHORD_ENDPOINT` carries the endpoint.
- `KANTHORD_TOKEN` carries the JWT of a human or of a machine.

The registration of an external harness presents the machine JWT that this order resolves, and it saves nothing in the client configuration file.
Human verification accepts a human JWT alone, and a machine JWT fails it with HTTP 401.
A client sends the `Host` header of its endpoint. On a human route, an endpoint outside `gateway.allowed_hosts` fails the check of the [host allowlist](#host-and-origin).
A client appends the operation path to the path of its endpoint, so an endpoint such as `https://homelab.kanthorlabs.com/s/kanthord` keeps its prefix.

## The dashboard sign-in

- The sign-in form of the dashboard fills the Endpoint field with a value, not a placeholder.
- A production build of the dashboard fills the origin of the page plus the path of its `<base href>`, because the daemon serves that build.
- The dashboard routes under the path of its `<base href>`. A page with no `<base>` element routes under `/`.
- A development build fills the default daemon endpoint `http://localhost:31415`.
- A human replaces the value to reach another daemon.

## Repository layout, build, test and release

The Gateway Service source sits under `src/gateway/` of the `engine` repository.

- The three public files are `contract.ts`, `client.ts` and `index.ts`.
- Private files include `service.ts`, `auth/config.ts`, `auth/jwt.ts`, `auth/authentication.ts`, `invocation.ts`, `idempotency.ts` and `openapi.ts`.
- The remaining private files are `migrations.ts`, `errors.ts`, `request-id.ts`, `json.ts`, `constants.ts` and `dashboard.ts`.
- `migrations.ts` holds no table.
- `src/gateway/` and `src/kernel/test-identity.ts` are the only importers of `src/kernel/caller-mint.ts`.

`static/openapi/` of that repository holds the emitted OpenAPI directory, and the released package ships the `static` directory.
The `apps` repository holds a copy of the index and the fragments in `test/openapi/` (A4). `scripts/openapi-copy.mjs` of `apps` writes the copy and `test/openapi/engine-commit`, which records the engine commit of the copy. `scripts/mock-contract.test.mjs` of `apps` validates each answer of the mock daemon against the copy. The root repository moves the `engine` and `apps` pointers together, so that `apps/test/openapi/` equals `engine/static/openapi.yaml` and `engine/static/openapi/` at the committed pointers. The copy at the pointers holds the fields and the values of the follow-on 2 engine changes: `earlier_report` in `execution.review_round.get` and the class `probe_failed` in `project.environment.list` and `project.binding.environment.rebuild`.
A test file sits beside its source as `*.test.ts`.
`node --test` runs the tests.
`tsrs -p tsconfig.build.json --checkers 2` builds into `dist/`.
The `kanthord` bin of `package.json` releases it.

`pnpm run test:e2e:jwt` builds the engine and runs `scripts/e2e-jwt.py` with Python 3 and its standard-library PTY support.
The acceptance runner uses the compiled launcher, a fresh loopback server and disposable configuration and data. It exercises CLI token generation, API verification, CLI verification, rejected tokens and graceful cleanup.
It writes sanitized process, command and HTTP evidence to a new `.dev/e2e/<YYMMdd>-jwt-verification/` directory of the root repository, with a numeric suffix when necessary. It records no raw token or master key.
