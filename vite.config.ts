import { existsSync, readdirSync, readFileSync } from "node:fs";
import { defineConfig } from "vite";
import { oxContent, defineTheme, defaultTheme } from "@ox-content/vite-plugin";
import { lyrenTransformer, lyrenCss } from "./tools/highlight/transformer";

// サイドバーはファイルから作る: docs/chNN/index.md が章になり、同じ場所の
// docs/chNN/NN.md がそれぞれページになる (タイトルは最初の "# " 見出し)。新しいページを
// 追加してもここを変更する必要はない (反映するには `vite dev` を再起動する)。
const heading = (file: string) =>
  /^# (.+)$/m.exec(readFileSync(file, "utf-8"))?.[1].trim() ?? file;

const sidebar = () =>
  Array.from({ length: 10 }, (_, i) => `ch${String(i + 1).padStart(2, "0")}`)
    .filter((chapter) => existsSync(`docs/${chapter}/index.md`))
    .map((chapter) => ({
      text: heading(`docs/${chapter}/index.md`),
      items: [
        { text: "章の概要", link: `/${chapter}/index.md` },
        ...readdirSync(`docs/${chapter}`)
          .filter((name) => /^\d\d\.md$/.test(name))
          .sort()
          .map((name) => ({ text: heading(`docs/${chapter}/${name}`), link: `/${chapter}/${name}` })),
      ],
    }));

export default defineConfig(() => {
  const base = process.env.NLP100_DOCS_BASE ?? "/";

  return {
    base,
    plugins: [
      oxContent({
        srcDir: "docs",
        outDir: "dist",
        base,
        gfm: true,
        tables: true,
        footnotes: true,
        highlight: true,
        transformers: [lyrenTransformer],
        mermaid: true,
        math: true,
        docs: false,
        toc: true,
        tocMaxDepth: 3,
        search: { indexFormat: "compact" },
        ssg: {
          siteName: "言語処理100本ノック 2025 in Lyren",
          pagination: true,
          breadcrumbs: true,
          notFound: true,
          theme: defineTheme({
            extends: defaultTheme,
            aside: true,
            css: lyrenCss,
            footer: {
              message:
                '問題文は <a href="https://nlp100.github.io/2025/ja/">言語処理100本ノック 2025</a> (岡崎直観) より引用。<a href="https://creativecommons.org/licenses/by/4.0/deed.ja">CC BY 4.0</a>。',
              copyright: "解答: Lyren による実装",
            },
            sidebar: sidebar(),
          }),
        },
      }),
    ],
    build: {
      ssr: false,
      outDir: "dist",
    },
  };
});
