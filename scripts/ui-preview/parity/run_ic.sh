#!/bin/sh
cd "$(dirname "$0")/.."
OUT=$1
for pair in "snap_sm.js sm" "snap_status.js status" "snap_boards.js boards" "snap_as.js as"; do
  set -- $pair
  node parity/$1 parity/$OUT/$2.txt 2>&1 | tail -1 | tr '\n' ' '
  echo "$2"
done
node parity/snap_g5.js parity/$OUT/g5.txt Plan,PlanFresh,PlanResume,MissionChat,Team,Invite 2>&1 | tail -1
echo g5
