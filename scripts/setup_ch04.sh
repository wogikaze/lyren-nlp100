#!/bin/sh
# 第 4 章のプログラムを実行する前に必要なものをすべて用意する: UniDic 辞書 (ダウンロードして
# lib/ja/morph.lyr のバイナリ形式にする)、UD_Japanese-GSD、パーサの重み、解析済みの
# コーパス。どのディレクトリから実行してもよい。既にあるファイルは再ダウンロードしない。
# コーパスの作成には data/jawiki-country-plain.jsonl が必要 (src/ch03/unpack.lyr、次に corpus.lyr)。
set -eu
cd "$(dirname "$0")/.."
LYR=${LYR:-$(cat "$HOME/wgkz/lyren/.work/boot-path")}
mkdir -p data/unidic data/ud data/ch04 .work/bin public/ch04

build() { $LYR build --memory 1024 "src/ch04/$1.lyr" --out ".work/bin/$1" && ".work/bin/$1"; }

# UniDic 2.1.2 (GPL / LGPL / BSD)、ソース形式
if [ ! -d data/unidic/unidic-mecab-2.1.2_src ]; then
  curl -sSfL -o data/unidic/src.zip https://clrd.ninjal.ac.jp/unidic_archive/cwj/2.1.2/unidic-mecab-2.1.2_src.zip
  unzip -q data/unidic/src.zip -d data/unidic
fi
# UD_Japanese-GSD (CC BY-SA 4.0)
for split in train dev test; do
  [ -f "data/ud/ja_gsd-ud-$split.conllu" ] || curl -sSfL -o "data/ud/ja_gsd-ud-$split.conllu" \
    "https://raw.githubusercontent.com/UniversalDependencies/UD_Japanese-GSD/master/ja_gsd-ud-$split.conllu"
done

# 辞書: lex.csv -> TSV、表層形のバイト順に並べる -> バイナリ
build dict1
LC_ALL=C sort -t "$(printf '\t')" -k1,1 -s data/unidic/lex.tsv -o data/unidic/lex.sorted.tsv
build dict2
cp data/unidic/unidic-mecab-2.1.2_src/char.def data/unidic/unidic-mecab-2.1.2_src/unk.def data/unidic/bin/
rm data/unidic/lex.tsv data/unidic/lex.sorted.tsv

build train      # パーサの重みと、正解の単語を使った精度
build predict    # 生テキストに対する精度 (2 段階)
build score
build tokenize   # 問題 36-39 のコーパス
