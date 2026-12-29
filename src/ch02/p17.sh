#!/usr/bin/env bash
# scripts/run.py が .work/bin/ch02_p17 をビルドした後、プロジェクトのルートで実行する。
export LC_ALL=C
F=data/popular-names.txt
show() { printf '$ %s\n' "$1"; eval "$1"; }
show 'cut -f 1 $F | sort | uniq | wc -l'
show 'cut -f 1 $F | sort | uniq | head -n 10'
show 'cmp <(.work/bin/ch02_p17 | tail -n +2) <(cut -f 1 $F | sort | uniq) && echo "all names: same"'
