# 数値計算の土台 (パッケージ `nlp`)

第 7〜10 章と第 5 章で使う内製のテンソル計算。データは `vec f32` に行優先で置き、オフセットで指定する。
テープ(`tape`)の外にはテンソルオブジェクトはない。

ディレクトリは用途で分ける。import は `env.deps.nlp.<ディレクトリ>.<モジュール>` (lib の中からは `env.package.…`)。

| ディレクトリ | 内容 |
| --- | --- |
| `util/` | 文字列、n-gram、数値の表示、ファイル入出力、gzip、SVG グラフ |
| `ja/` | 日本語の形態素解析と係り受け解析 (第 4 章) |
| `wiki/` | MediaWiki マークアップの除去 (第 3 章) |
| `embed/` | 単語ベクトル、クラスタリング、t-SNE (第 6 章) |
| `ml/` | テンソル計算、自動微分、最適化、safetensors (第 7、8 章以降) |
| `bert/` | BERT の推論と学習 (第 9 章) |
| `llm/` | デコーダ型 Transformer の推論と学習、BPE (第 10、5 章) |

## 数値計算のモジュール

| モジュール | 内容 |
| --- | --- |
| `la` | 行列積、転置、axpy、内積、fill、push |
| `fmath` | f32 の `exp log sigmoid tanh sqrt gelu gelu_slope of_u32 round_u32 shown4` |
| `tape` | リバースモード自動微分(基本の演算) |
| `tape_tf` | 同じテープに載せる Transformer 用の演算: `layernorm attention pick concat` |
| `optim` | `sgd sgd_from clip adam_new adamw adamw_from` |
| `tio` | `save path from n data`、`load path out`(生のリトルエンディアン f32) |
| `binio` | 逐次読み込みの `read_f32` |
| `safetensors` | safetensors の逐次読み込み: `new header find want want_t place fill clear rows_of cols_of`(使い方はファイル先頭) |

第 9 章: `wordpiece`(BERT のトークナイザ)、`bert`(推論用のエンコーダと MLM ヘッド)、`bertnet` `berttrain` `bertparent` `bertjob` `bertinit`(テープ上の分類器とプロセス並列の学習)、`sstids`(ID 化した SST-2)、`cosine`、`chunkio`(大きな f32 列の分割書き出し)。

章専用の補助: `sst`(第 7 章)、`emb` と `textnet`(第 8 章)、`llm*`(第 5、10 章: `llm` はデコーダ型 Transformer の推論、
`llmw` は重み、`bpe` はトークナイザ、`llmgen` は生成、`llmchat` は対話、`llmft`/`llmtune` は SST-2 の学習)。
`src/ch08/gradcheck.lyr` はテープの全演算の勾配を中心差分と照合し、`src/ch08/bench.lyr` は下の速度を測る。

## la

```lyren
let d := la.nn m n k xo yo co;                 // 連続した C[m x n] += X[m x k] Y[k x n]
let d := la.mm (m := m, n := n, k := k, xo := xo, xr := xr, yo := yo, yk := yk, co := co, cr := cr);
la.gemm (ref d) x y c;      // X は x、Y は y、C は c
la.gemm_x (ref d) y buf;    // X と C が buf
la.gemm_y (ref d) x buf;    // Y と C が buf
la.gemm_in (ref d) buf;     // すべて buf
```

`xr`、`yk`、`cr` は行の間隔なので、大きな行列の一部(アテンションのヘッドなど)はコピーせずに扱える。
結果は C に**足し込む**。転置が要るときは `la.transpose r c at src out`(out に追加)か
`la.transpose_in r c at buf`(同じ vec に追加してオフセットを返す)。
ほかに `push_n n v out`、`push_range n at src out`、`fill n at v buf`、`axpy n a xo x yo y`、
`axpy_in n a xo yo buf`、`dot n xo x yo y acc`。

## tape

```lyren
let t := mut (tape.new ());
let w := tape.param_new 300 1 (f32 0.01) t;     // t.params 内のオフセット(一様乱数で初期化)
let b := tape.param_fill 1 (f32 0.0) t;         // param_load n at data t もある
let a := mut (optim.adam_new (vec.len t.params));
// 1 ステップ
tape.reset t;
let x := tape.input rows 300 data from t;       // constant、param、gather も葉になる
let z := tape.add_row (tape.matmul x (tape.param w 300 1 t) t) (tape.param b 1 1 t) t;
let loss := tape.bce z targets t;               // または cross_entropy logits (slice u32) t
let l := tape.item loss 0 t;
tape.backward loss t;                           // tape_tf の演算を使ったら tape_tf.backward
optim.adamw (f32 0.001) (f32 0.01) a t;         // pgrads は 0 に戻る
```

ノードの番号は `u32`。`rows`、`cols`、`offset`、`item` で読む。値は `t.vals` にある。

| 演算 | 形 |
| --- | --- |
| `param from r c`、`input r c data from`、`constant r c v` | 葉 |
| `gather table width ids` | id ごとに `params[table + id*width..]`(埋め込み。勾配は使った行だけに届く) |
| `matmul a b`、`add a b`、`mul a b`、`add_row a bias` | `add_row` の bias は 1 x n |
| `scale f a`、`relu`、`gelu`(tanh 版)、`tanh`、`sigmoid` | 要素ごと |
| `reshape r c a` | ビュー |
| `mean_rows a lens`、`max_rows a lens` | `a` は T 行のブロック B 個。各ブロックの先頭 `lens[b]` 行をまとめて B 行にする |
| `window T w a` | 近傍を横に並べる(畳み込み = window + matmul) |
| `cross_entropy logits targets`、`bce logits targets` | 平均。列数以上の target は無視 |
| `tape_tf.layernorm a gain bias eps` | 行ごと |
| `tape_tf.attention q k v heads causal lens` | `[B*T x d]`。`lens` によるパディングのマスク、causal は任意 |
| `tape_tf.pick a ids`、`tape_tf.concat a b` | 行の抽出、列の連結 |

dropout の演算はない(定数のマスクと `mul` で代用する)。softmax のノードもない
(vec の範囲に対する `tape.softmax_row` はある)。

## プログラムの形を決める制限

- **1 つの翻訳単位(プログラムと全 import)は 32,768 トークンまで**(N22)。`tape` と `tape_tf` だけで
  約 11,000 ある。必要なものだけ import し、データの前処理(ハッシュマップ、テキスト処理)は別の
  プログラムに分けてバイナリファイルに書くとよい。
- フィールドが 12 個あるレコードを返す関数や、局所変数の非常に多い関数は生成系の上限に当たる
  (N38/N39)。長いモデル関数は分割する。
- **書き方によっては、何も表示されないままプログラム全体が最適化されなくなる(約 3 倍遅い)**。
  `j` が引数のときに `y[p + j]`、`y[p + j + j]` … を読むループで起きた。新しいカーネルは
  `bench.lyr` と比べて時間を測ること。
- 配列は `--memory 1024` で 636 MB。1 本の vec は 1600 万要素くらいまでが扱いやすい。

## SIMD とファイル

`simd` は直接バックエンド(Coda)でしか使えず、そこではファイルも標準入力も読めず、プロセスも
起動できない(`simd` と `host.read_input_into` を併用するプログラムが N38 で拒否されることを確認した)。
つまり、読み込み役のプロセスから SIMD のプロセスへパイプで渡す方法は使えない。残る手段は次の 2 つ。

- コマンドライン引数で渡して標準出力で受け取る(Coda のプログラムが 130,000 バイトの引数を読めることを
  確認した。引数の合計はテキストで約 2 MB まで)。
- データをソースの文字列リテラルにする(ソースは 1 ファイル 131,071 バイト、1 単位 600,000 バイトまで)。

どちらもモデルを SIMD カーネルに渡すには足りないので、このライブラリはすべてスカラー演算である。

## 並列化

プロセスを使う(`env.std.process.spread`、重みはファイルで受け渡す。例は `src/ch08/p77.lyr`)。
ワーカースレッドはメモリ全体をコピーし、返せるのは数値か `string` だけなので、このライブラリでは
使っていない。

## 速度

Core Ultra 7 155H (WSL2)、他の処理の負荷が軽い状態で `bench.lyr` を 2 回実行した値。

| 計算 | 速度 |
| --- | ---: |
| `la.axpy` を使う素直な i-k-j ループ、512x512x512 | 1.1 GFLOP/s |
| `la.gemm` 512x512x512 | 3.8〜4.0 GFLOP/s |
| `la.gemm` 128x768 . 768x3072 | 2.8〜3.1 GFLOP/s |
| `la.gemm` 32x300 . 300x300 | 4.3〜4.4 GFLOP/s |
| 比較: SIMD (Coda、ファイル不可、`src/guide/matmul_simd.lyr`) 1024x1024 | 約 5.5 GFLOP/s 以上(起動込み 0.39 秒) |
| テープの matmul 128x256x256、順伝播 + 逆伝播 + 損失 | 12〜13 ms/step |
| テープのアテンション 2 x 64 トークン、幅 128、4 ヘッド、順伝播 + 逆伝播 | 4.3〜5.0 ms/step |
| `fmath.gelu` | 約 7.5 ns/回 |
| `fmath.exp` | 約 3.8 ns/回 |

負荷が高いと(高性能コアを使えず)2〜3 倍遅くなる。学習の実測(第 8 章、負荷あり)は次のとおり。
線形モデル 66,650 件のミニバッチ学習が約 6 秒/エポック、8 プロセスで約 1.4 秒/エポック。
埋め込み 390 万個の更新込みが 50〜100 秒/エポック、CNN (幅 3、100 フィルタ) が 80〜140 秒/エポック。
