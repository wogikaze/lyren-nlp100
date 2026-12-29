#!/usr/bin/env bash
# scripts/run.py が .work/bin/ch02_p10 をビルドした後、プロジェクトのルートで実行する。
export LC_ALL=C
F=data/popular-names.txt
show() { printf '$ %s\n' "$1"; eval "$1"; }
show 'wc -l $F'
show '.work/bin/ch02_p10'
show 'test "$(.work/bin/ch02_p10)" = "$(wc -l < $F)" && echo same'
