#!/usr/bin/env python3
"""問題を 1 つプロジェクトのルートから実行し、実際の出力を保存してページに反映する。

usage: scripts/run.py CC NN [--memory MIB] [--max-lines N] [--sync-only] [-- ARG...]
  CC = 章 (01..10)、NN = 問題番号 (00..99)。

src/chCC/pNN.lyr をビルドして指定の引数で実行し、results/chCC/pNN.txt に書き込んで
(1 行目はページに表示するコマンド)、docs/chCC/NN.md のマーカーで囲まれた
ブロックを書き換える:
    <!-- code: src/ch01/p00.lyr -->  ... <!-- /code -->
    <!-- output -->                  ... <!-- /output -->
"""
import os
import pathlib
import shlex
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BOOT = pathlib.Path.home() / "wgkz/lyren/.work/boot-path"


def lyr() -> str:
    return os.environ.get("LYR") or BOOT.read_text().strip()


def fail(message: str) -> None:
    sys.exit(f"run.py: {message}")


def fence(body: str, lang: str) -> str:
    ticks = "```"
    while ticks in body:
        ticks += "`"
    return f"{ticks}{lang}\n{body.rstrip(chr(10))}\n{ticks}\n"


def replaced(page: str, opening: str, closing: str, body: str) -> str:
    start = page.index(opening) + len(opening)
    end = page.index(closing, start)
    return page[:start] + "\n" + body + page[end:]


def sync(page_path: pathlib.Path, result_path: pathlib.Path, max_lines: int) -> None:
    page = page_path.read_text(encoding="utf-8")
    at = 0
    while (at := page.find("<!-- code: ", at)) >= 0:
        end = page.index("-->", at) + 3
        opening = page[at:end]
        source = opening[len("<!-- code: "):-3].strip()
        lang = "lyren" if source.endswith(".lyr") else "text"
        body = fence((ROOT / source).read_text(encoding="utf-8"), lang)
        close = page.index("<!-- /code -->", end)
        page = page[:end] + "\n" + body + page[close:]
        at = end
    if "<!-- output -->" in page:
        lines = result_path.read_text(encoding="utf-8").rstrip("\n").split("\n")
        if max_lines and len(lines) > max_lines + 1:
            omitted = len(lines) - 1 - max_lines
            lines = lines[: max_lines + 1] + [f"... (以下 {omitted} 行は省略)"]
        page = replaced(page, "<!-- output -->", "<!-- /output -->", fence("\n".join(lines), "text"))
    page_path.write_text(page, encoding="utf-8")


def main() -> None:
    argv = sys.argv[1:]
    program_args = []
    if "--" in argv:
        cut = argv.index("--")
        argv, program_args = argv[:cut], argv[cut + 1:]
    memory, max_lines, sync_only, positional = None, 0, False, []
    it = iter(argv)
    for a in it:
        if a == "--memory":
            memory = next(it)
        elif a == "--max-lines":
            max_lines = int(next(it))
        elif a == "--sync-only":
            sync_only = True
        else:
            positional.append(a)
    if len(positional) != 2:
        fail(__doc__)
    chapter, number = (f"{int(p):02d}" for p in positional)
    source = f"src/ch{chapter}/p{number}.lyr"
    result = ROOT / f"results/ch{chapter}/p{number}.txt"
    page = ROOT / f"docs/ch{chapter}/{number}.md"

    if not sync_only:
        binary = f".work/bin/ch{chapter}_p{number}"
        (ROOT / ".work/bin").mkdir(parents=True, exist_ok=True)
        flags = ["--memory", memory] if memory else []
        built = subprocess.run([lyr(), "build", *flags, source, "--out", binary],
                               cwd=ROOT, capture_output=True, text=True)
        if built.returncode != 0:
            fail(f"build failed ({built.returncode}):\n{built.stdout}{built.stderr}")
        ran = subprocess.run([f"./{binary}", *program_args], cwd=ROOT,
                             stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        text = ran.stdout.decode("utf-8", errors="replace")
        print(text, end="")
        if ran.returncode != 0:
            fail(f"the program ended with status {ran.returncode}; nothing was recorded")
        command = shlex.join(["lyr", "run", *flags, source, *(["--", *program_args] if program_args else [])])
        result.parent.mkdir(parents=True, exist_ok=True)
        result.write_text(f"$ {command}\n{text}", encoding="utf-8")

    if page.exists():
        sync(page, result, max_lines)
        print(f"synced {page.relative_to(ROOT)}", file=sys.stderr)
    else:
        print(f"no page yet: {page.relative_to(ROOT)}", file=sys.stderr)


if __name__ == "__main__":
    main()
