#!/usr/bin/env bash
# scripts/run.py が .work/bin/ch02_p19 をビルドした後、プロジェクトのルートで実行する。
export LC_ALL=C
F=data/popular-names.txt
show() { printf '$ %s\n' "$1"; eval "$1"; }
show "sort -t \$'\t' -k3,3nr -s \$F | head -n 10"
show "cmp <(.work/bin/ch02_p19) <(sort -t \$'\t' -k3,3nr -s \$F) && echo 'sort -s: same, byte for byte'"
# -s を付けないと、sort は同じ値をファイル内の順ではなく行全体で並べる。
show "diff <(.work/bin/ch02_p19) <(sort -t \$'\t' -k3,3nr \$F) | grep -c '^<'"
show "cmp <(.work/bin/ch02_p19 | cut -f 3) <(sort -t \$'\t' -k3,3nr \$F | cut -f 3) && echo 'column 3 is in the same order'"
show "cmp <(.work/bin/ch02_p19 | sort) <(sort \$F) && echo 'the same set of lines'"
