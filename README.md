# 言語処理100本ノック 2025 in Lyren

[言語処理100本ノック 2025](https://nlp100.github.io/2025/ja/) を [Lyren](https://github.com/ubugeeei-prod/lyren) で解く。
言語処理のライブラリは `lib/` に内製した。100 問中 98 問は実行結果つき、43 と 89 は処理が重すぎるためスキップ。

解答ページ: https://wogikaze.github.io/lyren-nlp100/

| 場所 | 内容 |
| --- | --- |
| `src/chNN/` | 問題ごとのプログラム |
| `lib/` | 内製ライブラリ ([一覧](lib/README.md)) |
| `docs/` | 解答ページ (ox-content) |
| `results/` | 実行結果 |
| `GUIDE.md` | 作業時の Lyren のメモ |

`data/` (コーパスや重み) はリポジトリに含めない。取得方法は各ページに書いた。

## サイト

```sh
pnpm install
pnpm dev                          # 手元で見る
sh scripts/deploy.sh              # gh-pages ブランチに公開する
```

コードのハイライトに Lyren の `lyr` を使う (`~/wgkz/lyren` を `./x boot` 済みにするか、`LYREN` でパスを指定する)。

## 出典とライセンス

問題文は 岡崎直観「言語処理100本ノック 2025」([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja))。
`tools/highlight/tokens.lyr` は Lyren (Apache-2.0) から取り、コメントを削除した。
データ (日本語 Wikipedia、JMMLU、SST-2 など) はそれぞれの提供元のライセンスに従う。
