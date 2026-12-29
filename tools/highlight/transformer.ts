// ```lyren ブロックを lyren.cc と同じ方法でハイライトする: Lyren 自身のトークン走査器
// (tokens.lyr。lyren/std/web からのコピー、Apache-2.0) がソースの 1 バイトにつきクラスを
// 1 つ返し、同じクラスの連続を <span class="t1">..<span class="t5"> にする。
//
// tokens.lyr は元のファイルから変更している (コメントを削除した)。S0 方言は ASCII の
// ソースしか受け付けず日本語コメントを書けないため、説明はここに置く。
//  - 寛容な構文層であり、ファイルの受理・拒否を決めるのは C0 だけである。通常はソースの
//    1 バイトにつきクラスを 1 つ出力する。先頭の FF (UTF-8 には現れない) は TextEncoder
//    入力向けの DOM オフセットを選ぶ。どちらの経路も同じ走査器を使う。
//  - S0 の構文は ASCII。非 ASCII の文字は先頭バイトを不透明な文字として扱う。
//  - 引用符 1 個のテキストは行末まで、3 個のテキストは行頭 (前は空白のみ) の 3 個の引用符まで
//    続く。3 個の引用符が複数行テキストを始めるのは行末にある場合だけ。
//  - ${ } の中はコードで、その中にまたテキストを書ける。引用符の前の raw と空白は raw テキストを
//    作り、raw テキストには埋め込みもエスケープもない。
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const lyr =
  process.env.LYREN ??
  readFileSync(`${process.env.HOME}/wgkz/lyren/.work/boot-path`, "utf-8").trim();

const escape = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const highlighted = new Map<string, string>();

export const highlightLyren = (code: string) => {
  let html = highlighted.get(code);
  if (html === undefined) highlighted.set(code, (html = scan(code)));
  return html;
};

const scan = (code: string) => {
  const input = Buffer.from(code, "utf-8");
  // 走査器が失敗しても、色なしのコードブロックとして表示できるようにする。
  let kinds: Buffer;
  try {
    kinds = execFileSync(lyr, ["run", "--dialect", "s0", "tools/highlight/tokens.lyr"], { input });
  } catch (error) {
    console.warn(`lyren-highlight: ${String(error)}`);
    return escape(code);
  }
  if (kinds.length !== input.length) return escape(code);
  let html = "";
  for (let from = 0, to = 1; from < input.length; from = to++) {
    while (to < input.length && kinds[to] === kinds[from]) to++;
    const text = escape(input.subarray(from, to).toString("utf-8"));
    html += kinds[from] ? `<span class="t${kinds[from]}">${text}</span>` : text;
  }
  return html;
};

const walk = (node: any) => {
  if (node.type === "code" && node.lang === "lyren") {
    node.type = "html";
    node.value = `<pre class="lyren"><code class="language-lyren">${highlightLyren(node.value)}</code></pre>`;
    delete node.lang;
  }
  node.children?.forEach(walk);
};

const textOf = (node: any): string =>
  node.value ?? node.children?.map(textOf).join("") ?? "";

// scripts/run.py が置く <!-- code: lib/... --> の直後のコードブロックを、ファイルごとの
// 折りたたみ (初期状態は閉じる) にする。直前の「lib/x.lyr:」だけの段落は見出しと重複するので除く。
const foldLibraries = (ast: any) => {
  const nodes: any[] = ast.children ?? [];
  for (let i = 0; i + 1 < nodes.length; i++) {
    const path = nodes[i].type === "html" && /<!-- code: (lib\/\S+) -->/.exec(nodes[i].value)?.[1];
    const code = nodes[i + 1];
    if (!path || (code.type !== "code" && code.type !== "html")) continue;
    const body =
      code.type === "html" ? code.value : `<pre><code>${escape(code.value)}</code></pre>`;
    nodes[i + 1] = { ...code, type: "html", value: `<details class="lib"><summary>${escape(path)}</summary>${body}</details>` };
    delete nodes[i + 1].lang;
    const before = nodes[i - 1];
    if (before?.type === "paragraph" && textOf(before).replace(/[:：\s]+$/, "") === path) {
      nodes.splice(i - 1, 1);
      i--;
    }
  }
};

// ソースの import 文から、使っている lib/**/*.lyr を返す。
const imports = (path: string) => {
  const found: string[] = [];
  const source = readFileSync(path, "utf-8");
  for (const [, prefix, group] of source.matchAll(/^let env\.(?:deps\.nlp|package)\.((?:\w+\.)*)(\([^)]*\)|\w+)/gm)) {
    const names = group.startsWith("(") ? [...group.matchAll(/(?:^\(|,\s*)(\w+)/g)].map((m) => m[1]) : [group];
    const directory = prefix.replaceAll(".", "/");
    found.push(...names.map((name) => `lib/${directory}${name}.lyr`).filter((file) => existsSync(file)));
  }
  return found;
};

// ページのコードが直接・間接に使うのに載っていないライブラリを、最後のコードの後ろに折りたたみで足す。
const appendLibraries = (ast: any) => {
  const nodes: any[] = ast.children ?? [];
  const shown = new Set<string>();
  let last = -1;
  nodes.forEach((node, i) => {
    if (node.type !== "html") return;
    const path = /<!-- code: (\S+) -->/.exec(node.value)?.[1];
    if (path) shown.add(path);
    if (node.value.includes("<!-- /code -->")) last = i;
  });
  if (last < 0) return;
  const queue = [...shown].filter((path) => path.endsWith(".lyr") && existsSync(path));
  const missing = new Set<string>();
  while (queue.length) {
    for (const file of imports(queue.pop()!)) {
      if (shown.has(file) || missing.has(file)) continue;
      missing.add(file);
      queue.push(file);
    }
  }
  const added = [...missing].sort().map((path) => ({
    ...nodes[last],
    value: `<details class="lib"><summary>${escape(path)}</summary><pre class="lyren"><code class="language-lyren">${highlightLyren(readFileSync(path, "utf-8").trimEnd())}</code></pre></details>`,
  }));
  nodes.splice(last + 1, 0, ...added);
};

export const lyrenTransformer = {
  name: "lyren-highlight",
  transform: (ast: any) => (walk(ast), foldLibraries(ast), appendLibraries(ast), ast),
};

// lyren/site/ui/annotations.lyr の配色。どちらのテーマでも暗いブロックに表示する。
export const lyrenCss = `
.content pre.lyren { background: #14172b; color: #edf2fe; }
.content pre.lyren code { display: block; background: transparent; }
pre.lyren .t1 { color: #bbaaef; }
pre.lyren .t2 { color: #82ddd5; }
pre.lyren .t3 { color: #ffd397; }
pre.lyren .t4 { color: #b4e5af; }
pre.lyren .t5 { color: #a19fae; }
.content details.lib { margin: 0.5rem 0; }
.content details.lib > summary { cursor: pointer; font-family: monospace; padding: 0.25rem 0; }
.content details.lib > pre { margin-top: 0.25rem; }
`;
