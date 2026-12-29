#!/usr/bin/env bash
# scripts/run.py が .work/bin/ch02_p18 をビルドした後、プロジェクトのルートで実行する。
export LC_ALL=C
F=data/popular-names.txt
show() { printf '$ %s\n' "$1"; eval "$1"; }
show 'cut -f 1 $F | sort | uniq -c | sort -k1,1nr -k2 | head -n 10'
show "cmp <(.work/bin/ch02_p18) <(cut -f 1 \$F | sort | uniq -c | sort -k1,1nr -k2 | awk '{print \$1, \$2}') && echo 'all lines: same'"
# 第 2 キーを指定しないと、sort -rn は同数の項目を名前の逆順に並べる。
show 'cut -f 1 $F | sort | uniq -c | sort -rn | head -n 10'
