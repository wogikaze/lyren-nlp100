#!/usr/bin/env bash
# scripts/run.py が .work/bin/ch02_p13 をビルドした後、プロジェクトのルートで実行する。
export LC_ALL=C
F=data/popular-names.txt
show() { printf '$ %s\n' "$1"; eval "$1"; }
show "head -n 10 \$F | sed 's/\t/ /g'"
show "cmp <(.work/bin/ch02_p13) <(head -n 10 \$F | sed 's/\t/ /g') && echo 'same as sed'"
show "cmp <(.work/bin/ch02_p13) <(head -n 10 \$F | tr '\t' ' ') && echo 'same as tr'"
show "cmp <(.work/bin/ch02_p13) <(head -n 10 \$F | expand -t 1) && echo 'same as expand'"
