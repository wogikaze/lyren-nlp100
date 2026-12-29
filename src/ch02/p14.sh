#!/usr/bin/env bash
# scripts/run.py が .work/bin/ch02_p14 をビルドした後、プロジェクトのルートで実行する。
export LC_ALL=C
F=data/popular-names.txt
show() { printf '$ %s\n' "$1"; eval "$1"; }
show 'head -n 10 $F | cut -f 1'
show 'cmp <(.work/bin/ch02_p14) <(head -n 10 $F | cut -f 1) && echo same'
