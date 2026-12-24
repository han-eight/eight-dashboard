# eight-dashboard

EIGHT 経営ダッシュボードの、ブラウザだけで見られる版（GitHub Pages）。合言葉を入れた人だけが見られます。

- `docs/` … 公開されるページ
  - `pub.json` … データに鍵をかけるための鍵（公開してよい。これでは開けられない）
  - `key.enc` … 開けるための鍵を、合言葉で包んだもの
  - `d/` … 1件ずつ暗号化したデータ。合言葉が無いと読めない
- `src/` … 画面の中身（Claude のダッシュボードと同じ `index.html`・`app.js`）
- `web/` … 合言葉の入口（`gate.html`）と、データを画面に渡す部品（`dash.js`）
- `tools/` … 読む一覧づくり（`plan.py`）、取り出し（`collect.py`）、暗号化・組み立て（`build.mjs`）、鍵づくり（`keys.mjs`）、まとめて更新（`update.sh`）

## 決まり
- 合言葉・生のデータ（`raw/`）・読み取り先の定義（`defs/`）・読む一覧（`calls/`）は、このリポジトリに置かない
- 合言葉はMacのキーチェーン（`eight-dashboard-pass`）に入れる。コードやメモには書かない
- 予実管理表・仕入れ管理表は読むだけ

## 毎日の更新
クラウドの定期タスクが毎朝動かす。データに鍵をかけるのは `pub.json` だけでできるので、更新に合言葉は要らない。

```
python3 -I tools/plan.py --daily   # 読む一覧を calls/ に作る
（補助エージェントが calls/ の一覧を読み取る）
tools/update.sh 90                 # 取り出し → 暗号化 → 公開
```

## 合言葉を変えるとき
Macで、古い合言葉を `DASH_OLD_PASS` に入れ、キーチェーンを新しい合言葉にしてから `node tools/keys.mjs --rewrap`。データは作り直さなくてよい。
