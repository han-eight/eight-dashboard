# eight-dashboard

EIGHT 経営ダッシュボードの、ブラウザだけで見られる版（GitHub Pages）。合言葉を入れた人だけが見られます。

- `docs/` … 公開されるページ。`data.enc` は合言葉で暗号化したデータ（合言葉が無いと読めない）
- `src/` … 画面の中身（Claude のダッシュボードと同じ `index.html`・`app.js`）
- `web/` … 合言葉の入口（`gate.html`）と、データを画面に渡す部品（`dash.js`）
- `tools/` … データの取り出し（`collect.py`）と、暗号化・組み立て（`build.mjs`）

## 決まり
- 合言葉・生のデータ（`raw/`）・読み取り先の定義（`defs/`）は、このリポジトリに置かない
- 合言葉はMacのキーチェーン（`eight-dashboard-pass`）に入れる。コードやメモには書かない
- 予実管理表・仕入れ管理表は読むだけ

## 組み立て
```
node tools/build.mjs
```
