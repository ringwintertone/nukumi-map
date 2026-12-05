# POI データソース

ぬくみマップのスポットは、公開データと施設公式案内を組み合わせています。設備は変更されることがあるため、利用前に施設へ確認してください。

## 一次ソース

| source 値 | 内容 | ライセンス / 注意 |
| --- | --- | --- |
| `tokyo-akachan-flat` | 東京都福祉局「[赤ちゃん・ふらっと一覧](https://www.fukushi.metro.tokyo.lg.jp/kodomo/kosodate/akachanflat)」（東京23区分）。授乳・おむつ替え・調乳用給湯（または代替）が整備基準。 | 東京都オープンデータ（カタログ: [t000054d0000000347](https://catalog.data.metro.tokyo.lg.jp/ja/dataset/t000054d0000000347)）。出典明記。 |
| `kanagawa-kosodate-passport` | 神奈川県「[子育て応援パスポート協力施設一覧](https://catalog.opendata.pref.kanagawa.jp/dataset/497d10d7e4f8831495e2726cfe9b27a9)」のうち横浜市・授乳/調乳または粉ミルク用お湯あり、かつ外出向けジャンル。 | 県オープンデータ。データ時点はファイル記載（本ビルドは 2021-08-30 版）。 |
| `yokohama-kosodate-kyoten` | 横浜市「地域子育て拠点」位置情報（[よこはまっぷ オープンデータ](https://wwwm.city.yokohama.lg.jp/yokohamap/OpenData)）。 | 市オープンデータ。授乳設備の詳細は施設確認。 |
| `osm-overpass` / `osm-overpass-live` | OpenStreetMap（`amenity=nursing_room` 等）。静的スナップショット＋ライブ Overpass（キャッシュ付き）。 | [ODbL](https://www.openstreetmap.org/copyright)。タグは疎で欠落が多い。 |
| `official:*` | 百貨店・大型商業施設の公式ベビー休憩室案内に基づくキュレーション（座標は建物代表点）。 | 各施設の公開案内。営業時間・設備は公式を優先。 |

## ジオコーディング

住所のみのオープンデータは、国土地理院の住所検索 API  
`https://msearch.gsi.go.jp/address-search/AddressSearch`  
で緯度経度を付与しています（出典: 国土地理院）。街区・町丁目代表点になる場合があり、ピン位置は目安です。

再生成:

```bash
# 前提: /tmp/nukumi-poi/ に公式 XLSX を配置
python3 scripts/build-pois.py
```

## カバレッジのギャップ

- **東京23区**: 赤ちゃん・ふらっと届出分は厚いが、未届出の商業施設授乳室は `official:*` / OSM で一部補完。世田谷・杉並・足立・新宿などは届出数が相対的に少ない。
- **横浜市**: 市公式の全市授乳室 CSV（座標付き）への安定アクセスが環境によっては困難なため、県パスポート＋地域子育て拠点＋主要商業施設でカバー。保育園「あかちゃんの駅」全区一覧は未取り込み。
- **ミルク用のお湯単体**: 東京ふらっとは基準上「both」扱い。お湯単独タグは県データ・公式案内に依存し件数が少ない。
- **OSM**: 東京・横浜での `amenity=nursing_room` 等はごく少数。ライブ取得も失敗時は静的データへフォールバック。
