# ぬくみマップ

近くの**ミルク用のお湯**と**授乳室**を探す、モバイルファーストの Web アプリ（日本語 UI）。

東京23区＋横浜市の公開データ由来 POI（1,000件超）を同梱。位置情報が拒否された場合は東京駅周辺にフォールバックします。

## 起動方法

```bash
npm install
npm run dev
```

本番ビルド:

```bash
npm run build
npm run preview
```

## 主な機能

- 地図は一覧・詳細のどちらでも常時表示（モバイル／デスクトップ）
- 設備の有無を ○ / × / ？ で表示（調乳用のお湯・おむつ替え台・授乳室・その他）
- 商業施設内では「いまいる階」を選ぶと、同施設優先で近いスポットを案内
- タブ切替：すべて / ミルク用のお湯 / 授乳室
- ジオロケーション（拒否時は東京駅、またはエリアチップで手動選択）
- 距離・営業状態・Google Maps / Apple Maps への経路リンク
- `PoiProvider` で静的データ／Overpass ライブ／独自 API を差し替え可能

## データ

- 同梱: `src/data/tokyoYokohamaPois.json`
- 出典・ライセンス・ギャップ: [`src/data/DATA_SOURCES.md`](src/data/DATA_SOURCES.md)
- 再生成: `python3 scripts/build-pois.py` のあと `python3 scripts/enrich-pois.py`

デフォルト provider は `OverpassPoiProvider`（静的オープンデータを主、OSM Overpass で補完・キャッシュ付きフォールバック）。`setPoiProvider()` で差し替え可能。型は `src/types/poi.ts`。

## 公開

- リポジトリ: https://github.com/ringwintertone/nukumi-map
- ライブ: https://nukumi-map.apps.grok.bot
