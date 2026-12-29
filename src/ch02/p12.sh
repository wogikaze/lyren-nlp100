#!/usr/bin/env bash
# scripts/run.py が .work/bin/ch02_p12 をビルドした後、プロジェクトのルートで実行する。
export LC_ALL=C
F=data/popular-names.txt
show() { printf '$ %s\n' "$1"; eval "$1"; }
show 'tail -n 10 $F'
show 'cmp <(.work/bin/ch02_p12) <(tail -n 10 $F) && echo same'
show 'cmp <(.work/bin/ch02_p12 data/popular-names.txt 1000) <(tail -n 1000 $F) && echo same'
