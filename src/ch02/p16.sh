#!/usr/bin/env bash
# scripts/run.py が .work/bin/ch02_p16 をビルドした後、プロジェクトのルートで実行する。
export LC_ALL=C
F=data/popular-names.txt
show() { printf '$ %s\n' "$1"; eval "$1"; }
show 'shuf $F | head -n 10'
show '.work/bin/ch02_p16 $F 42 > data/ch02/p16.txt && wc -l data/ch02/p16.txt'
show 'cmp <(sort data/ch02/p16.txt) <(sort $F) && echo "same lines as the input"'
show 'cmp <(shuf $F | sort) <(sort $F) && echo "shuf too keeps the lines"'
show 'cmp -s data/ch02/p16.txt $F || echo "the order differs from the input"'
