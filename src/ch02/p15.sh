#!/usr/bin/env bash
# scripts/run.py が .work/bin/ch02_p15 をビルドした後、プロジェクトのルートで実行する。
export LC_ALL=C
F=data/popular-names.txt
show() { printf '$ %s\n' "$1"; eval "$1"; }
show 'rm -rf data/ch02/split && mkdir -p data/ch02/split'
show 'split -l 278 -d $F data/ch02/split/x'
show 'wc -l data/ch02/split/x*'
show 'for f in data/ch02/split/x*; do cmp $f data/ch02/p15/${f##*/} || exit 1; done && echo "10 files: same"'
show 'cat data/ch02/p15/x* | cmp - $F && echo "concatenation: same as the input"'
# split -n l/10 は行数ではなくバイト数を均等にするので、分割結果は同じにならない。
show 'split -n l/10 -d $F data/ch02/split/n && wc -l data/ch02/split/n*'
