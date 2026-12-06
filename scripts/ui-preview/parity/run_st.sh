#!/bin/sh
cd "$(dirname "$0")/.."
OUT=$1
for pair in "snap_sm.js sm" "snap_boards.js boards" "snap_status.js status"; do
  set -- $pair
  node parity/$1 parity/$OUT/$2.txt 2>&1 | tail -1 | tr '\n' ' '
  echo "$2"
done
node parity/snap_one.js parity/$OUT/plan.txt SlashPlan.dc.html 2>&1 | tail -1
node parity/snap_one.js parity/$OUT/comp.txt Components.dc.html 2>&1 | tail -1
