#!/usr/bin/env python3
"""reference/chCC.md の問題文をそのまま引用して、docs/chCC/NN.md の雛形を作る。

usage: scripts/new_page.py CC NN [NN ...]     (既存のページは変更しない)
       scripts/new_page.py --chapters         10 章分の索引ページを (再) 作成する
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
CREDIT = "[言語処理100本ノック 2025](https://nlp100.github.io/2025/ja/ch{c}.html)（岡崎直観）より引用、[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)"


def chapter(c: str):
    """1 章分のタイトル、導入文、{番号: (見出し, 問題文)}。"""
    text = (ROOT / f"reference/ch{c}.md").read_text(encoding="utf-8")
    title = re.search(r"^# (.+)$", text, re.M).group(1).strip()
    parts = re.split(r"^## +(.+)$", text, flags=re.M)
    intro = parts[0].split("\n", 1)[1].strip()
    problems = {}
    for head, body in zip(parts[1::2], parts[2::2]):
        head = head.strip()
        problems[head.split(".")[0]] = (head, "\n".join(l.rstrip() for l in body.strip().split("\n")))
    return title, intro, problems


def quoted(text: str) -> str:
    return "\n".join(("> " + l).rstrip() for l in text.split("\n"))


def page(c: str, n: str) -> None:
    target = ROOT / f"docs/ch{c}/{n}.md"
    if target.exists():
        print(f"kept {target.relative_to(ROOT)}")
        return
    head, statement = chapter(c)[2][n]
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(f"""# {head}

## 問題

{quoted(statement)}

出典: {CREDIT.format(c=c)}

## 方針

TODO

## コード

<!-- code: src/ch{c}/p{n}.lyr -->
<!-- /code -->

## 実行結果

<!-- output -->
<!-- /output -->
""", encoding="utf-8")
    print(f"made {target.relative_to(ROOT)}")


def chapters() -> None:
    for i in range(1, 11):
        c = f"{i:02d}"
        title, intro, problems = chapter(c)
        target = ROOT / f"docs/ch{c}/index.md"
        target.parent.mkdir(parents=True, exist_ok=True)
        lead = f"{quoted(intro)}\n\n出典: {CREDIT.format(c=c)}\n\n" if intro else ""
        rows = "\n".join(f"- {head}" for head, _ in problems.values())
        target.write_text(f"# {title}\n\n{lead}## 問題一覧\n\n解答ページは左のサイドバーから開く。\n\n{rows}\n", encoding="utf-8")


if sys.argv[1:] == ["--chapters"]:
    chapters()
elif len(sys.argv) >= 3:
    for number in sys.argv[2:]:
        page(f"{int(sys.argv[1]):02d}", f"{int(number):02d}")
else:
    sys.exit(__doc__)
