# Lyren guide for this repository

Everything here was compiled and run on this machine (22 cores, 11 GB RAM, x86-64 with AVX2; an Intel Arc iGPU exists but Lyren cannot call it: `foreign` functions are only type-checked),
with the toolchain below. The runnable examples are in `src/guide/`. Statements taken from the
Lyren documentation but not tried here are marked "(docs)".

## 0. Commands

```sh
LYR=$(cat ~/wgkz/lyren/.work/boot-path)   # lyr ドライバ
$LYR run src/ch01/p00.lyr -- arg1 arg2                 # ビルド (AOT) して実行する (プロジェクトのルートから)
$LYR build src/x.lyr --out .work/bin/x                 # レポートの "through Coda" は SIMD を使える経路
$LYR build --memory 1024 src/x.lyr --out .work/bin/x   # 16..1024 MiB (既定は 256)
$LYR check src/x.lyr                                   # 型検査のみ
$LYR fix --write src/x.lyr lib/y.lyr                   # 不足している env.core の import を追加する (env.std/env.deps は対象外)
$LYR run --interpret src/x.lyr                         # 参照評価器 (ファイル操作不可、深さに制限)
```

Exit status of `build`/`run`: 1 = type error or program failure, 2 = `warning[N31]/[N38] Not checked/compiled yet`
(no program is produced: treat it as an error and rewrite the expression), 3 = machine limit at run time.

Lyren sources (read only): `~/wgkz/lyren/lyren`. Most useful docs:
`std/next/*.md` (library), `elaborate/*.md` (language rules), `build/next.md`, `generate/program.md`,
`coda/README.md`, `syntax/README.md`. Test programs: `~/wgkz/lyren/tests/next/`.

## 1. Project layout and conventions

```
.config.lyr          workspace; lib/ is the package `nlp`
lib/*.lyr            shared libraries (see section 9)
src/chNN/pNN.lyr     one program per problem (NN = 00..99, two digits)
src/guide/*.lyr      the examples of this guide
scripts/run.py       build + run a problem, record real output, sync the page
scripts/new_page.py  page skeleton with the statement quoted verbatim
reference/           the problem pages (html and extracted md), CC BY 4.0
docs/                ox-content site: index.md, chNN/index.md, chNN/NN.md
results/chNN/pNN.txt recorded output (written by run.py only)
data/                downloads and generated files (gitignored; create it)
```

### Making a page

```sh
python3 -I scripts/new_page.py 2 10 11 12     # docs/ch02/10.md ... (上書きしない)
# src/ch02/p10.lyr を書き、ページの "方針" を埋める (TODO を置き換える)
python3 scripts/run.py 2 10                   # ビルドしてルートから実行し、results/ に書いてページを埋める
python3 scripts/run.py 2 10 -- data/popular-names.txt 10    # 引数を付ける場合
python3 scripts/run.py 9 80 --memory 1024 --max-lines 40    # メモリを増やし、ページ上の長い出力を短くする
python3 scripts/run.py 2 10 --sync-only       # コードと出力をページにコピーし直すだけ
pnpm build                                    # サイトを dist/ に生成する
```

A page has: `# NN. title`, `## 問題` (verbatim quote and CC BY line), `## 方針`, `## コード`, `## 実行結果`.
Code and output blocks are filled between markers. Never type output by hand.

```
<!-- code: src/ch02/p10.lyr -->      (add more of these for the lib files the answer relies on)
<!-- /code -->
<!-- output -->
<!-- /output -->
```

The sidebar is generated from `docs/chNN/NN.md` (first `# ` line is the label). Do not edit
`vite.config.ts`. Text in 方針 is Japanese. If an answer is partial or approximates the problem (no LLM
API, a smaller model, a subset of data), say so on the page.

Parallel agents: keep to your own `src/chNN`, `docs/chNN`, `results/chNN`. In `lib/` add new files
rather than changing signatures others use. No git commits.

## 2. Syntax and types

From `src/guide/basics.lyr` (run it: `$LYR run src/guide/basics.lyr -- hello`); more library calls in
`src/guide/more.lyr` (hash_map.get, f64.parse, random, lambdas).

```lyren
let env.core.(effect.(diverge), num.(u32, u64), text.(str, string))   // 使うものを import する
let env.std.(host.(success), io.(println), math, parse)
let env.deps.nlp.util.num                                                  // lib/util/num.lyr

let shape := (          // 直和型。コンストラクタは引数を 1 つ取る (タプルでもよい)
  | circle f64
  | rect (f64, f64)
)
let person := (         // レコード: person (name := "Ada", age := 36) で構築し、p.name で読む
  name : string,
  age  : u32,
)

let area : shape -> f64 :=          // 節: 引数のパターン。上から順に試す
  | (circle r) -> math.pi * r * r
  | (rect (w, h)) -> w * h

let kind : u32 -> str :=            // `when` ガード
  | n when n = 0 -> "zero"
  | n when n & 1 = 0 -> "even"
  | _ -> "odd"

let collatz : u32 -> u64 -> u32 / diverge :=    // ループは末尾再帰
  | steps 1 -> steps
  | steps n -> match n & 1 with
    | 0 -> collatz (steps + 1) (n >> 1)
    | _ -> collatz (steps + 1) (3 * n + 1)

let main :=
  | () -> (                         // 逐次実行: a; b を別々の行に書く
    let p := person (name := "Ada", age := 36);
    println "${p.name} is ${p.age}";
    match number "42" with          // match ... with | パターン -> 式
      | n -> println "${n}";
    success                         // 終了ステータス。() を返す main は "value ()" を出力する
  )
```

Notes:

- `(..)` groups and tuples; `let x := ...;` binds; `x |> f a` passes x as the LAST argument.
- Lambdas: `| (x : u32) -> x + n` (write the input type).
- A `match` inside another `match` arm needs parentheses, else error N17.
- In a guard, parenthesize an equality next to `&&`: `when i < n && (i + 1 = n)`.
- `-x` on a float variable is not compiled (N31); write `0 - x`.
- Integers: `+ - * & | ^ << >>`, no `/`; use `div a b`, `mod a b` (divisor must be provably non-zero,
  e.g. a literal or `when 0 < b`). `mod 17 5` on two bare literals is N31; bind a typed value first.
- Conversions: `u32 x`, `u64 x` must be provably in range, else add `fail out_of_range` to the row.

### Effects (the `/ ...` after a result type)

The row lists what a function does; it must include everything its callees do. Common ones:
`alloc, fail oom` (builds a string, list, vec), `state` (writes a mut), `diverge` (recursion not proven
to end), `fail bounds` (unproven index), `log` (println), `fs.read, fs.write, io, process, clock, async`.
`main` needs no row. Missing-effect errors name what to write. Do NOT import `io`, `clock`, `fs.read`,
`process` (host effects are words by themselves); do import `effect.(diverge, fail, state, log)`,
`failure.(oom, bounds)`, `mem.(alloc)`, `task.(async)` (`lyr fix` does this).

### Indexing and proofs

`v[i]` needs a proof `i < vec.len v` from guards, or `fail bounds` in the row. Idiom:

```lyren
| i acc xs when i < vec.len xs -> sum (i + 1) (acc + xs[i]) xs
```

## 3. Text and characters

`str` is a borrowed view (UTF-8), `string` owns its bytes. `"${x}"` makes a string (holes show
integers, str, string, bool; NOT f64/f32 — use `f64.shown x` or `num.fixed 4 x`; NOT `ref str`).
`string.view s` gives the `str` of a string. `str.len` counts BYTES.

`env.std.text` (the text is the last argument): `split x step init t`, `lines step init t`,
`words step init t` (folds), `trim`, `cut`, `cut_last`, `starts`, `ends`, `has`, `find`, `count`,
`replace x y`, `join`, `parts`, `drop_start`, `drop_end`. (`std/next/text.md`)

Unicode: `env.std.text.utf8` `count`, `cut n t` (first n chars, rest; no copy), `next t`
(code point, rest), `fold step init t` (over code points). `env.std.text.builder` builds a text from
parts and code points (`builder.empty_in r`, `add`, `add_char`, `add_u64`, `add_f64`, `view`, `text`).
`env.std.text.ascii`, `env.std.parse` (`parse.natural max t`, `parse.whole lo hi t`;
`f64.parse` for floats, see `std/next/floats.md`), `env.std.fmt` (padding, grouping),
`env.std.regex` (`regex.parse_in room raw "..."`, `regex.first text pat`, `regex.part hit text`,
`fold`, `replace`; a `raw "..."` literal keeps backslashes), `env.std.encoding.json`
(`json.parse line` under `with (attempt json.problem)`, `json.member "title" v`).

`lib/util/strs.lyr`: `chars t : list str`, `join gap list`, `push_chars t vec`, `push_words t vec`.

## 4. Collections and memory

```lyren
let r := arena 4000000000        // トップレベルのプロバイダ。数値は生涯で払い出せる要素スロット数
let xs := mut (vec.empty_in r ());          // vec: 可変長配列、`mut` の場所
let _ := vec.push x xs;                     // 結果は () (x, oom)
xs[i] := xs[i] + 1;                         // 要素の更新
let m : hash_map string u32 := mut (hash_map.empty_in r);
hash_map.update keys.hash_of keys.same one_more 0 "${w}" m;   // one_more : mut u32 -> () / state
hash_map.get keys.hash_of keys.same key m                     // 借用の option
hash_map.look step init m                   // step : acc -> ref k -> ref v -> acc、挿入順
vec.sort order xs                           // 安定ソート。順序は env.std.cmp
```

See `src/guide/collections.lyr` for counting words and sorting by (count desc, word):

```lyren
let by_count :=
  words |> by (| (p : ref pair) -> p.count) |> reversed |> then (texts |> by (| (p : ref pair) -> string.view p.word))
```

- A `ref u32` from `look` is copied into a record with `n + 0`.
- A `vec` of `str` views does not work well (N31 on indexing); store `string` (`"${s}"`).
  A `string` element cannot be `let`-bound out of a vec; pass it on: `f v[i]` where `f : ref string -> ..`.
- `list` (`env.std.list`, `list.(cons, list, nil)`) is a cons list: `map`, `filter`, `fold`, `reverse`,
  `sort`. Recursion you write over it must be a tail call for long lists.
- `env.std.hash_set`, `sorted_map`, `heap`, `deque`, `map` also exist (docs).
- Records may own vecs (`lib/ml/tensor.lyr`: `matrix (rows, cols, data : vec f32)`), and `vec (vec f32)` works.
- An arena never takes slots back. Make it huge; the real limit is machine memory.

### Memory limits (measured)

- Default 256 MiB, of which **158 MB** hold all vecs, arrays and built strings. `--memory 1024` is the
  maximum: **636 MB**. Run out: `Not completed: the array space is full` / `the text space is full`.
- A vec's capacity is a power of two, and the old buffer lives while it grows. One `vec f32` of 16M
  (64 MB) is comfortable; 9 of them (576 MB) fit at `--memory 1024`, the 10th does not. So hold a model
  as many vecs of at most 16M numbers: about **140M f32** in total, less with activations.
- `vec u8` of a whole 80 MB file fits at 1024 MiB (read 110 ms), not at 256.
- Call stack: about **1,900 non-tail calls** deep, then `Not completed: the call stack is full`. A call
  is not a tail call if an owned value must still be dropped after it (move it into a helper first, as
  `strs.join` does). Tail calls take no frame.
- Data larger than memory (jawiki, 3.6 GB of word vectors): stream it. Never load it whole.
- Compiler limits (docs, `generate/limits.md`): 1,024 reachable declarations, 57 names and 43 nesting
  levels per function (split big functions), and **32,760 syntax nodes per unit including all imports**
  (`regex` + `compress.deflate` + `fs` together exceeded it: split into two programs that pass files).
  `json` + `gzip` + `fs` fit.
- `main failed with oom`: the arena number is too small.

## 5. Floats

`f32`, `f64`: `+ - * /`, `< <= > >=`. Literals: `f32 1.5`; a bare `1.5` is f64. Mix only after
converting: `f64.of_f32 x`, `f64.to_f32 y` (`env.std.num.f64`). Bits: `bits.u32 x`, `bits.f32 w`.
`env.std.math` (f64 only): `sqrt exp log log2 log1p power tanh floor round hypot pi`;
`math.angle` for sin/cos. There is no f32 math library: convert, call, convert back (or write an
approximation). Integer to float: `f32 n` for small types, `f64.of_i64 (i64 n)` in general.
Formatting: `f64.shown x` (shortest round-trip), `num.fixed digits x` (`lib/util/num.lyr`).
Random numbers: `env.std.random` (`random.xoshiro seed`, `random.up_to max src`, `random.unit src`;
the source is returned with each draw).

## 6. Files, stdin, processes, arguments

`src/guide/files.lyr`:

```lyren
let path := "${"data/guide.txt"}";          // ホスト関数は `ref string` を取る
let _ := fs.write_text (ref path) (ref body);
match fs.read_to_string (ref path) with | ok content -> ... | err _ -> ...
match fs.open path lines_of with ...        // lines_of : ref fs.handle -> result _ host.io_error / ...

let lines_of : ref fs.handle -> result u32 host.io_error / alloc, fail oom, fs.read, state, diverge :=
  | file -> (
    let s := mut (scan.empty_in r ());      // env.std.text.scan: 一定のメモリで任意サイズのファイルを読む
    scan.lines step 0 (fs.read_from file) s // step : acc -> str -> acc
  )

let command := tool "wc" |> with_argument "-l" |> with_argument "data/guide.txt";
match process.output command with | ok done -> done.text | err _ -> ...   // エフェクトは async, process
```

- `fs.create_dir_all (ref path)` (`env.std.fs`) makes directories. `text.lines` drops a `\r` before `\n`;
  `text.cut "\n"` keeps it (`lib/util/filelines.lyr`), which matters for CRLF files such as popular-names.txt.
- `fs.read_into (ref path) vecU8` reads a whole file as bytes; `fs.write (ref path) (vec.view v)`
  writes bytes; `fs.append_text` appends (docs).
- Arguments: `host.argument i : option string / io` (`src/ch01/p09.lyr`, `src/guide/basics.lyr`).
- Stdin: `host.read_input_into`, `scan.lines` with it (docs).
- Binary f32: `lib/util/binio.lyr` `read_f32 (ref path) byteBuffer floats` streams little-endian f32
  (80 MB file, 20M numbers: about 0.15 s).
- gzip: `lib/util/gzip.lyr` `unpack limit (vec.view raw) out` (tested: 1.2 MB of output from `gzip -n`);
  fail it with `with (attempt flaw) (...)` and `compress.deflate.explain`.
- Downloading: run `curl` as a subprocess or from a small shell script in `scripts/`; files go in `data/`.
- Paths are relative to the directory the program starts in: `run.py` starts it in the project root.

## 7. Speed, parallelism, SIMD (measured; 1024x1024 f32 matrix product = 2.1 GFLOP)

| Program | Path | Time | Rate |
| --- | --- | ---: | ---: |
| `src/guide/matmul.lyr`, scalar i-k-j on vecs | generator | 1.4-1.7 s | ~1.3-1.5 GFLOP/s |
| the same with records, `lib/ml/tensor.lyr` | generator | 1.5 s | ~1.4 GFLOP/s |
| `src/guide/matmul_simd.lyr`, `simd f32 8`, AVX2, 4 vectors per step | Coda | 0.23-0.29 s | ~7-9 GFLOP/s |

Hand-unrolling the scalar loop made it slower (2.4 s), and a strided dot product was much slower (5.6 s).

**Much faster scalar code exists: `lib/ml/la.lyr` reaches 3.8-4.4 GFLOP/s per core** (generator path),
by keeping 8 partial sums of a 2x4 block as arguments of a tail call, so that they stay in registers.
Use it, or `lib/ml/tape.lyr`, for matrix work (`lib/README.md`). Two traps found while writing it:

- **A silent loss of optimization**: with a loop that read `y[py]`, `y[py+j]`, `y[py+j+j]`,
  `y[py+j+j+j]` (`j` a parameter), the whole program, other functions included, ran about 3x slower.
  No message. Time new kernels on an idle machine (load alone also gives 2-3x on this CPU).
- `next_generate: Out of fuel after 50 billion steps` at build: seen with functions of many `let`s,
  calls and effects; splitting the function fixed it. Related limits: N39 `frame words` (a function
  with many locals, or a tail call with 16 `f32` accumulators), N38 on a function returning a 12-field record.
- **One unit, imports included, holds at most 32,768 tokens** (N22). Large libraries have to be cut
  into modules that programs import separately (`tape` / `tape_tf`).
- Comments may be Japanese in `.lyr` sources but not in `.config.lyr` (`E2 Invalid source byte`).

### The two compilers: the most important limitation

`lyr build` uses **Coda** (direct backend) when it can, otherwise the **generator**:

| | Coda | Generator |
| --- | --- | --- |
| `simd`, AVX2 (`cpu.find avx2`) | yes | **no** (`N38 Not compiled yet`) |
| read files / stdin / subprocess / clock | **no** (only print, write, arguments) | yes |
| worker threads (`fork`) | no | yes |
| `--memory` | 256 MiB fixed | 16..1024 MiB |

So **a program cannot both load a model from a file and use SIMD**. There is no FFI (`foreign` is not
compiled), no mmap, no GPU. Plan data-heavy work on scalar code (~4 GFLOP/s per core with `lib/ml/la.lyr`).
A pipe into a SIMD program does not help, since it cannot read stdin. Arguments do reach a Coda program
(130,000 bytes tried; about 2 MB in all), too little for a model; a source file may have 131,071 bytes.

SIMD rules that worked (`src/guide/matmul_simd.lyr`): a function takes evidence `has avx2`; slices at
computed places need the bounds bound first (`let s := bi + j;` then `b[s..s + 8]`), passing a vec to a
`ref (vec f32)` input is written `f a` (not `f (ref a)`), `simd.load`, `simd.store v (mut c[t..t + 8])`,
`simd.splat 8 a`.

### Worker threads (`src/guide/workers.lyr`, `matmul_workers.lyr`)

```lyren
let par : ref (vec u32) -> u32 / async, diverge :=
  | xs -> with scope 8                      // 他のスレッドは最大 7 本 (scope は最大 16)
    let a := fork (future (work 1 0 xs))    // fork する箇所に `future (...)` と書く
    let b := fork (future (work 2 0 xs))
    a.await + b.await
```

- A task runs on a thread only if its effects are within `async, diverge, state, alloc, net` (no
  `fail bounds`, no `log`: use guards), and its result is numbers/bools/enums/`string` (or a tuple of
  at most 32 words). No shared writable memory: return values, or pack results into a string.
- Each worker gets a **copy of the whole memory**: with 128 MB of data, 8 workers cost about 0.7 s
  extra (267 ms -> 942 ms). Use coarse tasks.
- When a condition is not met the task silently runs on the caller's thread. In some programs this
  happened for reasons not identified here (an 8-fork variant over a `vec f32`), so **always measure**:
  CPU time must exceed wall time. Keep the scope in its own small function.
- Measured: 4 tasks over 1024^3 multiply-adds 0.95 s -> 0.33 s (2.9x); 8 spin tasks about 4x.

### Processes (`src/guide/processes.lyr`): the most reliable parallelism

The program starts itself with a job number (`process.spread 8 jobs act`, `process.output`), each job
writes its result file, then the parent merges. 8 jobs: 12.8 s of CPU in 1.7 s of wall time (7.5x),
no limits shared between jobs (each has its own 256..1024 MiB). Build first:
`$LYR build src/guide/processes.lyr --out .work/bin/processes`. For `spread` see `std/next/process.md`.
Watch the 11 GB of RAM if every process loads a model.

### What this means for chapters 8-10 (estimates, not measured)

- Inference with small-to-medium transformers in f32 is feasible: GPT-2 small (124M weights) just fits
  in 576 MB; with a KV cache a token is about 0.25 GFLOP (~0.1 s). A BERT-base sentence of 128 tokens is
  about 22 GFLOP (~7 s on one core), of 20 tokens about 3.5 GFLOP (~1 s): use processes or subsets, or a
  smaller model, and say so on the page.
- Bag-of-words, logistic regression, embedding averaging, small CNN/MLP training on SST-2: feasible.
- Fine-tuning BERT-base or GPT-2 in full (backprop over ~100M weights and tens of thousands of
  examples) is **not** feasible here. Use a tiny model, few examples, or train only the head, and state it.
- Store weights as raw little-endian f32 files, one vec per tensor (convert the downloaded format with a
  script, or parse safetensors in Lyren: a JSON header followed by raw bytes).
  `lib/ml/safetensors.lyr` does this (streaming; BERT/GPT weights load directly).

## 8. Errors seen, and fixes

| Message | Fix |
| --- | --- |
| `N42 Missing import let env.core...` | `lyr fix --write FILE` |
| `N30 Nothing here has the name fs` | add the `env.std` import by hand |
| `N30 Here list names the module alone` | `list.(list)` as well: `let env.std.(list, list.(cons, list, nil))` |
| `N30 An import takes names whose scope reaches this module, each once` | a name imported twice, or `io`/`clock` imported |
| `N31 unsupported import` | `env.deps.nlp.(a, b)` does not work: one `let env.deps.nlp.a` per module |
| `N30 Nothing shows that the index i is below the length` | guard it, or add `fail bounds` |
| `N30 The body has effects that its type does not name` | add the row it names |
| `N30 Integers have no /` | `div` / `quot` |
| `N31 unsupported expression` | seen for: f64 or `ref str` in a hole; `-x`; `(ref a)` as argument (Coda); a computed range in `b[bi + j..]`; `(vec.view v)[10..n]` as argument (pass the slice to a function and slice there); indexing a vec of `str`; `${numbers[0]}` without a guard. Bind with `let`, or move into a helper |
| `N31 This type argument may contain a borrow` | use owned `string`, not `str`, in that list |
| `N31 This place may still be borrowed` | do not keep a loan in the same expression; `let` the result first |
| `N31 This call may store a value beyond its arena` | seen when a number bound by `let s := match ..` is passed to a function with a `mut` input: compute `s` in a function of its own. Also with a local `arena` passed down to helpers: use a top-level one |
| `N39 ... limit on frame words` / `on bindings and open groups` | split your function into smaller ones; the position reported may be in std (`std/num/wide.lyr`) although the cause is your caller |
| `N38 Not compiled yet` | SIMD in a program that needs the generator |
| `N17 This arm of the outer match reads as an arm of match` | parenthesize the inner match |
| `N17 This clause of f reads as an arm of match` | a clause body `match` followed by more clauses needs `( )` |
| `N23 The syntax tree holds at most 32,760 nodes` | fewer imports per program |
| `main failed with out_of_range / bounds / oom` | a row failure reached main |
| `N39 the generator's limit on bindings and open groups in a function` | inlining made one function too big (the message may point into `std`): drop work from it (e.g. inlined `math.exp`/`log`), or split into two programs that pass a file |
| `N39 the generator's limit on frame words` | a very large record is returned by value: keep two smaller records |
| `N38 unsupported input` on a clause taking owned records | build the record empty and fill its vecs through `mut` |
| `vec.fill` with f32/f64: `No clause takes f32` | `vec.grow n make xs` |
| `N31` at `1 << x`, or `decide_bool (a <= b)` | bind the 1 to a typed name; write a two-clause function with a guard |
| `f64.to_i64 x` is `none` | x is not a whole number: `math.round` first |

More from chapter 3:

- A comparison used as a value is often not accepted: `(c = 47) || (65 <= c && c <= 90)` is N31 and
  `a = false` / `str.len t = 0 || ..` are type errors. Use `decide_bool (x = y)` or a helper with guards.
- Other limits of large programs: `N21 The parser reads at most 131,071 bytes` (gzip + json + fs +
  lib/wiki), `next_generate: Out of fuel` (process + json), `N39 limit on frame words` (six
  `|> with_argument`; join short options and values, four passed). Fixes: fewer imports per program,
  files between programs.
- `text.lines (step page) ..` with a partially applied step that writes a `mut` builder gave "an effect
  that its type does not name" (cause not identified); a own `text.cut "\n"` recursion worked.

From chapter 9 (BERT):

- Bit-or in a clause body or guard reads as a new clause (N2/N3/N14): write `(a | b)`, and in a guard
  `when (c = 9) || (c = 10)`.
- A clause whose last step is a field update needs `; ()` after it (N13).
- `str.from_utf8 (vec.view bytes)[from..to]` is a `result` (`ok`/`err`), not an option.
- A record that nests large records (a tape, a batch) as fields hit N39 frame words: pass them
  separately. A clause of 11+ parameters once reported "Nothing here has the name x" for its 9th and
  later names (cause not identified); regrouping the parameters fixed it.
- A training program with `tape`, `tape_tf`, safetensors and inference together exceeds N23 (syntax
  nodes) / N21 (131,071 bytes): split into programs that pass files and spawn each other
  (`lib/bert/bertparent.lyr`). To keep memory low write large files in pieces (`lib/util/chunkio.lyr`).

From chapters 5 and 10 (LLM inference and fine-tuning):

- Non-recursive helpers are inlined, so a whole call tree (one Transformer layer) is one frame and hits
  N39. A tail-recursive `stage : u32 -> u32 -> mut model -> ()` whose `match` arms each do one heavy op
  stays within the limits (`lib/llm/llm.lyr`).
- `f32` literals in a guard (`when (f32 1.0 <= x)`) are N31: pass an integer percentage, or compare in
  the body.
- Importing `std.math` (e.g. through `lib/num`) can push a large program over the 32,768-token limit
  (N22); `fmath.shown4` avoids it. A worker that only needs ids can skip `lib/bpe` if the parent writes
  the tokens to a file (`src/ch10/tokens.lyr` + `feats.lyr`).
- Scalar dot kernels, one core: about 1.5 (f32), 1.0 (bf16) and 0.9 (int8) G multiply-adds/s. Without
  SIMD, split work over examples with `process.spread`.

## 9. Modules and libraries

A file in `lib/` is the module `env.deps.nlp.<name>` (`lib/a/b.lyr` -> `env.deps.nlp.a.b`); within lib,
`env.package.<name>` also works. Export with `let {pub} name ...`; unmarked names are private.

```lyren
let env.deps.nlp.util.ngram              // 以降は ngram.fold
let env.deps.nlp.ml.tensor.(matrix)    // 名前そのものを import する
```

| Module | Contents |
| --- | --- |
| `strs` | `chars`, `join`, `push_chars`, `push_words` |
| `wiki` | MediaWiki markup: `balanced`, `infobox`, `emphasis`, `internal_links`, `inline`, `article` (chapter 4 input: `data/jawiki-country-plain.jsonl`, see `src/ch03/corpus.lyr`) |
| `ngram` | `fold step init n slice`: every window of n items |
| `keys` | `hash_of`, `same` for `string` keys of hash_map / hash_set |
| `num` | `fixed digits x` (f64 to decimal text) |
| `gzip` | `unpack limit bytes out` |
| `binio` | `read_f32 path buffer out` |
| `llm`, `llmw`, `bpe`, `llmgen`, `llmchat` | decoder Transformer (GPT-2, SmolLM2, Qwen2) with KV cache, weights, BPE tokenizers, sampling, chat (chapters 5, 10) |
| `safetensors` | streaming safetensors reader (`header`, `want`, `want_t`, `place`, `fill`, `clear`) |
| `tensor` | `matrix`, `zeros`, `axpy`, `matmul` (scalar; a starting point for chapters 8-10) |
| `la`, `fmath`, `tape`, `tape_tf`, `optim`, `tio` | the numeric core: fast matmul, autograd, SGD/AdamW, tensor files (`lib/README.md`) |
| `sst`, `emb`, `textnet` | chapters 7 and 8 |
| `w2v` | stream GoogleNews-vectors `.bin` in blocks (`next`), `find` words, `nearest` top-k, `dot`, `norm` (chapter 6) |
| `cluster` | `kmeans`, `ward`, `tsne` on `vec f64` rows (chapter 6) |
| `svgplot` | SVG lines, circles, texts; put files in `public/chNN/` and link them as `/chNN/x.svg` |
| `countries` | country names of questions-words with their vectors |

Chapter 4 modules: `morph` (Japanese morphological analyzer, UniDic lattice + Viterbi), `dep` (bunsetsu
chunker and dependency parser), `kakari` (both together), `conllu`, `tally`, `melos`. Their data is made by
`scripts/setup_ch04.sh`. Images: write them to `public/chNN/NN.svg`, link as `../NN.svg`; link other pages
of a chapter as `NN.md`.

## 値の表示 (debug)

`env.std.io.(debug)` は任意の値をエラー出力に表示し、その値をそのまま返す (`x |> debug |> f`)。
`log` と `println` は文字列だけを受け取る。

実測した対応状況 (`lyr run`):

- コンパイルできる: 数値、タプル、固定長配列 `array u32 3`、`list number`。
- N38 (Not compiled yet) になる: `vec.view v` (slice)、`text.parts` の結果 (`list string`)。
  `lyr run --interpret file.lyr` なら表示できる。
