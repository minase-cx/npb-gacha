# プロ野球スタメンガチャ

[スタメンガチャを開く](https://minase-cx.github.io/npb-gacha/lineup/)

NPB12球団の公式選手一覧から支配下選手を取得し、同じ球団の自由契約公示を照合します。移籍や登録区分の変更は公式の選手一覧・登録公示を基準に反映します。

一軍とファームの試合別投打成績を選手ページのIDで照合します。収集範囲は公式選手一覧の年度とその前年です。選手IDへのリンクがある記録を使うため、2025年ファーム公式戦の旧形式の試合記録は対象外です。途中交代で就いた守備位置も含み、先発投手は投手成績欄の最初の登板選手から取得します。

セリーグ・パリーグ・混合から選ぶと、捕手・一塁・二塁・三塁・遊撃・左翼・中堅・右翼の8枠、DH、先発投手を重複なしで抽選します。DHには守備記録がまだ見つからない野手も入ります。先発枠には収集範囲内に先発記録がある選手が入ります。

## データ更新

GitHub Actions の **Update NPB lineup data** が毎日 06:17 JST に実行されます。Actions 画面から手動実行もできます。抽選の検証に通った選手データを `lineup/players.json` に反映し、公開データに差分がある場合や手動実行時は GitHub Pages の再ビルドを要求します。

ローカルで更新する場合は Python 3.10 以上と Node.js 24 を使います。取得済みの試合記録は `--cache` で指定したファイルに再利用できます。

```sh
python -m pip install requests beautifulsoup4 lxml
python scripts/collect_lineup.py --cache /tmp/npb-lineup-cache.json
node --test scripts/test_lineup.mjs
```

公式資料は [球団別選手一覧](https://npb.jp/bis/teams/)、[公示](https://npb.jp/announcement/)、[一軍試合日程・結果](https://npb.jp/games/)、[ファーム試合日程・結果](https://npb.jp/farm/)。
