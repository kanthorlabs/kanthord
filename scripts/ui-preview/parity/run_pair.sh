#!/bin/sh
cd "$(dirname "$0")/.."
B=$1; N=$2; BEFORE=$3
KD_DIR=$PWD/$BEFORE/ node parity/snap_g5.js parity/g5/$N.before.txt $B > /dev/null
node parity/snap_g5.js parity/g5/$N.after.txt $B > /dev/null
echo "done $N"
diff parity/g5/$N.before.txt parity/g5/$N.after.txt | grep '^[<>]' | sort | uniq -c | sort -rn | head -40
