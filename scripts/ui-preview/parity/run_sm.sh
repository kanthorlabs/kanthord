#!/bin/sh
cd "$(dirname "$0")/.."
OUT=$1; shift
for pair in "snap_sm.js sm" "snap_status.js status" "snap_boards.js boards" "snap_g5.js g5" "snap_as.js as"; do
  set -- $pair
  node parity/$1 parity/$OUT/$2.txt 2>&1 | tail -2 | tr '\n' ' '
  echo "$2 exit $?"
done
