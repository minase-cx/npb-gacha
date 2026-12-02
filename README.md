# プロ野球選手ガチャ（2026 NPB）

[🎲 ガチャを引く](https://minase-cx.github.io/npb-gacha/)

2026年度のNPB公式・12球団選手一覧に掲載された選手（支配下・育成）から、**選手ページのURLを均等確率で1件抽選して即時転送**する非公式ファンプロジェクトです。監督・コーチは対象外。球団を移籍した選手は同一プロフィールURLで重複排除します。

## 公開手順

1. GitHub Actionsの `Update 2026 NPB roster data` を **Actions → Run workflow** から1回実行します。12球団の公式一覧から `players.json` を生成します。GitHub ActionsにWrite権限が必要な場合は **Settings → Actions → General → Workflow permissions** で `Read and write permissions` を有効にしてください。
2. **Settings → Pages → Build and deployment → Source: Deploy from a branch**、Branch: `main`、Folder: `/ (root)`、Saveを選びます。
3. 公開URLは https://minase-cx.github.io/npb-gacha/ です。

データ作成前はエラー画面となり、架空の選手ページに飛ぶことはありません。

## データ更新（手動）

```sh
python3 -m pip install requests beautifulsoup4
python3 scripts/collect_players.py
```

2026年度の球団別ロスターを参照し、NPB公式のプロフィールURLだけを抽出して `players.json` を生成します。ブラウザからNPB公式サイトのHTMLを取得する方式ではありません。

**注意:** 2026年度の一覧には途中退団・移籍した選手が含まれる場合があります。「2026年度に掲載された選手」のガチャであり、「今日現在契約中の選手」の保証ではありません。

NPB公式とは無関係です。NPBの画像・選手成績・プロフィール文章は掲載しません。公式サイトの利用条件を確認の上、データ収集を行ってください。
