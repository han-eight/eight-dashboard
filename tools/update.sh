#!/bin/bash
# 取り出し → 暗号化して組み立て → GitHub に置く。合言葉はキーチェーンから読む（ここには書かない）。
set -e
cd "$(dirname "$0")/.."
git config user.name >/dev/null || git config user.name han-eight
git config user.email >/dev/null || git config user.email "han-eight@users.noreply.github.com"
python3 -I tools/collect.py --recent "${1:-120}"
node tools/build.mjs
git add docs
if git diff --cached --quiet; then echo "変わった所が無いので、置き直しはしません"; exit 0; fi
git commit -q -m "データ更新 $(date +%Y-%m-%d)"
if TOKEN=$(gh auth token --user han-eight 2>/dev/null) && [ -n "$TOKEN" ]; then
  git -c credential.helper= -c "credential.helper=!f(){ echo username=han-eight; echo password=$TOKEN; };f" push -q origin HEAD:main
else
  git push -q origin HEAD:main   # クラウドでは、その場の Git のつなぎで置く
fi
echo "公開しました: https://han-eight.github.io/eight-dashboard/"
