#!/bin/sh
cd "$(dirname "$0")/.."
OUT=$1
node parity/snap_g5.js parity/$OUT/g5.txt Plan,PlanFresh,PlanResume,MissionChat,Team,Invite > /dev/null
node parity/snap_as.js parity/$OUT/as.txt > /dev/null
