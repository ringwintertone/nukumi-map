# ぬくみマップ

近くの**ミルク用のお湯**と**授乳室**を探す、モバイルファーストの Web アプリ（日本語 UI）。

デモ用のサンプル POI で動作します。位置情報が拒否された場合は東京駅周辺にフォールバックします。

## 起動方法

```bash
cd milk-nursing-map
npm install
npm run dev
```

本番ビルド:

```bash
npm run build
npm run preview
```

## 主な機能

- 地図（Leaflet / Carto Voyager）＋一覧の両方でスポット表示
- タブ切替：すべて / ミルク用のお湯 / 授乳室
- ジオロケーション（拒否時は東京駅、またはエリアチップで手動選択）
- 距離・営業状態・Google Maps / Apple Maps への経路リンク
- `PoiProvider` インターフェースで実 API 差し替え可能

## データ差し替え

`src/services/poiService.ts` の `SamplePoiProvider` を差し替え、`setPoiProvider()` で登録してください。型は `src/types/poi.ts` を参照。

## 日本の POI データ候補（未接続）

- OpenStreetMap Overpass（`amenity=baby_hatch` などは限定的。授乳室はタグがまちまち）
- 自治体オープンデータ（子育て施設・公共施設）
- 商業施設の公式ベビー休憩室一覧
- 民間育児アプリ / API（利用規約・ライセンス要確認）
