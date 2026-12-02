#!/bin/sh
# Runs the whole campaign in parallel shards and merges the results. Usage: sh sim/all.sh [games]
cd "$(dirname "$0")/.." || exit 1
N=${1:-400}; S=8
mkdir -p sim/parts && rm -f sim/parts/*
node sim/run.js --games $N --only "random vs random" --out sim/parts/r.json > sim/parts/r.txt &
node sim/run.js --games $N --only "greedy vs greedy" --out sim/parts/g.json > sim/parts/g.txt &
i=0; while [ $i -lt $S ]; do
  node sim/run.js --games $N --only "smart" --shard $i/$S --out sim/parts/s$i.json > sim/parts/s$i.txt &
  i=$((i+1)); done
wait
node sim/merge.js
