#!/bin/sh
cd "$(dirname "$0")/.."
KD_DIR=$PWD/parity/before-g6b/ node parity/snap_boards.js parity/g5/daily.before.txt > /dev/null
node parity/snap_boards.js parity/g5/daily.after.txt > /dev/null
echo done daily
diff parity/g5/daily.before.txt parity/g5/daily.after.txt | grep '^[<>]' | sort | uniq -c | sort -rn | head -40
