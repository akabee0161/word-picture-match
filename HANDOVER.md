# もじとえ Handover

## 進捗
作業: 幼児向け知育ゲーム
工程:
1. 共通素材を作る（forge のコピー・21 種類の絵・声・鳴き声・copy-assets.sh）（完了）
2. なまえタッチを作って公開する（完了）
3. ひな形を作り、残りの 8 本を作って公開する ← 今ここ（5 本目の word-picture-match を実装中）
段階: 実装（8 本中 4 本）
次にやること:
- 遊び（`src/game/game.ts`・`src/style.css`）を書き、見た目を依頼者に確かめてもらう
- 公開（最初の PR → `main`、ankardo のカタログ登録、`develop` とプレビュー、personal-work-hub のリンク集）

## 今の状態

- 計画は ankardo のブランチ `docs/moji-to-e-plan` の docs/superpowers/plans/2026-12-01-word-picture-match.md（ブランチ名は旧名のまま）
- ひな形から写し、素材（`public/chiiku/`、鳴き声なし）を入れた。問題の作り方（`src/game/hiragana.ts`・`questions.ts`）は実装済み。遊び本体は未実装（`src/game/game.ts` は ⏏ と ？ だけの画面）
- 画面の字は `items.json` の `kana`（ひらがなだけ）。`label`・`reading` はカタカナが混じるので使わない。決まりは `CLAUDE.md` の「このゲームの遊びの決まり」
- 素材（`public/chiiku/`）は、ankardo の `scripts/copy-assets.sh chiiku . --no-cry` で入れる。手で直さない
