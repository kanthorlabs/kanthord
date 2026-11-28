#!/usr/bin/env bash
SCRIPT_NAME=worker-setup
. "$(dirname "$0")/../lib/common.sh"
require_command git
require_command pnpm

BASE_BRANCH=${KANTHORD_SUBMODULE_BRANCH:-feature/workbench-v2}
HTTPS_REMOTE=(-c url.https://github.com/kanthorlabs/.insteadOf=git@kanthorlabs.github.com:kanthorlabs/)

cd "$ROOT" || die "$ROOT does not exist"
git "${HTTPS_REMOTE[@]}" submodule update --init engine apps || die "submodule init failed"
for name in engine apps; do
	git -C "$name" diff --quiet HEAD || die "$name has local changes"
	git -C "$name" fetch --quiet "https://github.com/kanthorlabs/kanthord-$name.git" \
		"+refs/heads/$BASE_BRANCH:refs/remotes/origin/$BASE_BRANCH" || die "fetch of $name failed"
done
"$ROOT/scripts/repo/install.sh" || die "root install failed"
git -C engine checkout --quiet --detach "origin/$BASE_BRANCH" || die "engine checkout failed"
"$ROOT/scripts/engine/install.sh" || die "engine install failed"
git submodule update engine apps || die "submodule reset failed"
log "engine and apps hold origin/$BASE_BRANCH; dependencies and the engine config are ready"
