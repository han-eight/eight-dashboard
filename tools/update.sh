#!/bin/zsh
# 取り出し → 暗号化して組み立て → GitHub に置く。合言葉はキーチェーンから読む（ここには書かない）。
set -e
cd "$(dirname "$0")/.."
python3 -I tools/collect.py --recent "${1:-120}"
node tools/build.mjs
git add docs
if git diff --cached --quiet; then echo "変わった所が無いので、置き直しはしません"; exit 0; fi
git commit -q -m "データ更新 $(date +%Y-%m-%d)"
TOKEN=$(gh auth token --user han-eight)
git -c credential.helper= -c "credential.helper=!f(){ echo username=han-eight; echo password=$TOKEN; };f" push -q origin main
echo "公開しました: https://han-eight.github.io/eight-dashboard/"
