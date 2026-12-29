#!/bin/sh
# サイトを手元でビルドして gh-pages ブランチに公開する。
# ビルドに lyr が必要なので、GitHub Actions ではなく手元で行う。
set -eu
cd "$(dirname "$0")/.."
rm -rf dist
NLP100_DOCS_BASE=/lyren-nlp100/ npx vite build
touch dist/.nojekyll
url=$(git remote get-url origin)
cd dist
git init -q -b gh-pages
git add -A
git commit -qm "deploy: ビルドしたサイト"
git push -qf "$url" gh-pages
rm -rf .git
