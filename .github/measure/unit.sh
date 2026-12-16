#!/usr/bin/env bash
set -u
TIMEFORMAT="%R s wall, %U s user, %S s sys"
base="docker.io/library/node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f"
example="$1"

batch() {
	label="$1"
	count="$2"
	shift 2
	echo "== $label, $count runs"
	time (for _ in $(seq "$count"); do "$@" >/dev/null 2>&1; done)
}

echo "cpus: $(nproc 2>/dev/null || sysctl -n hw.ncpu)"
podman --version
node --version

batch "node -e 0" 30 node -e 0
batch "contract validate" 30 node contracts/src/command.ts validate "$example"
batch "client, usage" 30 node client/src/command.ts
batch "agent, usage" 30 node agent/src/command.ts

export NODE_COMPILE_CACHE="${RUNNER_TEMP:-/tmp}/kanthord-measure-cache"
rm -rf "$NODE_COMPILE_CACHE"
batch "contract validate, cold cache, first run" 1 node contracts/src/command.ts validate "$example"
batch "contract validate, warm cache" 30 node contracts/src/command.ts validate "$example"
node client/src/command.ts >/dev/null 2>&1
node agent/src/command.ts >/dev/null 2>&1
batch "client, usage, warm cache" 30 node client/src/command.ts
batch "agent, usage, warm cache" 30 node agent/src/command.ts
unset NODE_COMPILE_CACHE

podman pull --quiet "$base" >/dev/null
podman network create --internal kanthord-measure >/dev/null
batch "podman image exists" 20 podman image exists "$base"
batch "podman network exists" 20 podman network exists kanthord-measure
batch "podman image inspect" 20 podman image inspect --format '{{json .Config.Env}}' "$base"
batch "podman ps with a label filter" 20 podman ps --all --quiet --filter label=io.kanthord.worker.id=none
podman run --detach --name kanthord-measure-held --network kanthord-measure "$base" sleep 600 >/dev/null
batch "podman exec, one command" 20 podman exec kanthord-measure-held sh -c true
podman rm --force --time 0 kanthord-measure-held >/dev/null
podman network rm --force kanthord-measure >/dev/null

cycle() {
	podman network create --internal kanthord-measure-cycle
	podman run --detach --name kanthord-measure-fake --network kanthord-measure-cycle "$base" sleep 600
	podman ps --all --quiet --filter network=kanthord-measure-cycle
	podman rm --force --time 0 kanthord-measure-fake
	podman network rm --force kanthord-measure-cycle
}
batch "sandbox up and down, five podman calls" 10 cycle

node agent/src/command.ts image >/dev/null 2>&1
podman run --detach --name kanthord-measure-boot --entrypoint sleep kanthord-agent 600 >/dev/null
podman exec kanthord-measure-boot sh -c '
t() { s=$(date +%s%N); for i in 1 2 3 4 5 6 7 8 9 10; do "$@" >/dev/null 2>&1; done; e=$(date +%s%N); echo "== in the agent container: $(( (e-s)/10000000 )) ms each: $*"; }
t node -e 0
t node /kanthord/agent/src/session.ts
export NODE_COMPILE_CACHE=/tmp/cc
node /kanthord/agent/src/session.ts >/dev/null 2>&1
echo "the next line is with a warm compile cache"
t node /kanthord/agent/src/session.ts
'
podman rm --force --time 0 kanthord-measure-boot >/dev/null
