#!/usr/bin/env bash
# 第 2 章の UNIX コマンド側を実行し、results/ch02/pNN.unix.txt に記録する。
cd "$(dirname "$0")/../.." || exit 1
mkdir -p results/ch02 data/ch02
for n in 10 11 12 13 14 15 16 17 18 19; do
  bash src/ch02/p$n.sh > results/ch02/p$n.unix.txt 2>&1
done
