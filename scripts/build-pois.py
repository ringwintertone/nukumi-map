#!/usr/bin/env python3
"""
Build geocoded POI JSON for nukumi-map from public open data.

Sources:
  - 東京都福祉局「赤ちゃん・ふらっと一覧」(CC BY / Tokyo open data)
  - 神奈川県「子育て応援パスポート協力施設一覧」(open data)
  - 横浜市 地域子育て拠点 (coords from yokohamap open data mirror)
  - Optional OSM Overpass (amenity=nursing_room etc.)

Geocoding: 国土地理院 住所検索 API (cached; polite rate limit).
"""

from __future__ import annotations

import json
import re
import time
import urllib.parse
import urllib.request
from collections import Counter
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parents[1]
CACHE_PATH = Path("/tmp/nukumi-poi/geocode-cache.json")
OUT_JSON = ROOT / "src" / "data" / "tokyoYokohamaPois.json"
OUT_META = ROOT / "src" / "data" / "poiBuildMeta.json"

TOKYO_XLSX = Path("/tmp/nukumi-poi/akachanflat.xlsx")
KANAGAWA_XLSX = Path("/tmp/nukumi-poi/kosodate.xlsx")
OVERPASS_JSON = Path("/tmp/nukumi-poi/overpass.json")

WARDS_23 = {
    "千代田区",
    "中央区",
    "港区",
    "新宿区",
    "文京区",
    "台東区",
    "墨田区",
    "江東区",
    "品川区",
    "目黒区",
    "大田区",
    "世田谷区",
    "渋谷区",
    "中野区",
    "杉並区",
    "豊島区",
    "北区",
    "荒川区",
    "板橋区",
    "練馬区",
    "足立区",
    "葛飾区",
    "江戸川区",
}

# Prefer outing-friendly Yokohama passport genres (still public open data).
YOKOHAMA_GENRES = {
    "買う",
    "食べる",
    "見る・遊ぶ",
    "育児・教育",
    "医療・健康",
    "その他",
}

# Yokohama regional parenting hubs (coords from yokohamap open data CSV mirror).
# Source: https://wwwm.city.yokohama.lg.jp/yokohamap/OpenData (地域子育て拠点)
YOKOHAMA_HUBS = [
    {
        "name": "ラフール",
        "area": "横浜市青葉区",
        "address": "横浜市青葉区青葉台1-4 青葉消防署青葉台消防出張所複合施設6階",
        "lat": 35.5415412175035,
        "lng": 139.518010198784,
        "notes": "地域子育て拠点。東急田園都市線「青葉台」徒歩3分。",
    },
    {
        "name": "ラフールサテライト",
        "area": "横浜市青葉区",
        "address": "横浜市青葉区市ケ尾町1152-25",
        "lat": 35.5510611890864,
        "lng": 139.538802516585,
        "notes": "地域子育て拠点。東急田園都市線「市が尾」徒歩7分。",
    },
    {
        "name": "ひなたぼっこ",
        "area": "横浜市旭区",
        "address": "横浜市旭区二俣川1-67-4 1階",
        "lat": 35.4668534137933,
        "lng": 139.530233634817,
        "notes": "地域子育て拠点。相鉄「二俣川」徒歩7分。",
    },
    {
        "name": "すきっぷ",
        "area": "横浜市泉区",
        "address": "横浜市泉区和泉中央南5-4-13 相鉄いずみ中央ビル209号",
        "lat": 35.4156455172285,
        "lng": 139.486781483362,
        "notes": "地域子育て拠点。相鉄「いずみ中央」徒歩1分。",
    },
    {
        "name": "いそピヨ",
        "area": "横浜市磯子区",
        "address": "横浜市磯子区森1-7-10 トワイシア横濱磯子2階",
        "lat": 35.4002407312322,
        "lng": 139.61697440961,
        "notes": "地域子育て拠点。JR「磯子」徒歩1分。",
    },
    {
        "name": "かなーちえ",
        "area": "横浜市神奈川区",
        "address": "横浜市神奈川区東神奈川1-29 かなっくシティ東部療育ビル3階",
        "lat": 35.4784253199714,
        "lng": 139.634814767831,
        "notes": "地域子育て拠点。JR「東神奈川」徒歩3分。",
    },
    {
        "name": "かなーちえサテライト",
        "area": "横浜市神奈川区",
        "address": "横浜市神奈川区入江1-17-12-2",
        "lat": 35.4878275587853,
        "lng": 139.652291554386,
        "notes": "地域子育て拠点。JR「新子安」徒歩4分。",
    },
    {
        "name": "とことこ",
        "area": "横浜市金沢区",
        "address": "横浜市金沢区能見台東5-6 2階",
        "lat": 35.3588554748591,
        "lng": 139.626360651836,
        "notes": "地域子育て拠点。京急「能見台」徒歩5分。",
    },
    {
        "name": "はっち",
        "area": "横浜市港南区",
        "address": "横浜市港南区日野2-4-6",
        "lat": 35.3992673294946,
        "lng": 139.587711492577,
        "notes": "地域子育て拠点。地下鉄「港南中央」徒歩5分。",
    },
    {
        "name": "どろっぷ",
        "area": "横浜市港北区",
        "address": "横浜市港北区大倉山3-57-3",
        "lat": 35.5235519495334,
        "lng": 139.625260495512,
        "notes": "地域子育て拠点。東急東横線「大倉山」徒歩10分。",
    },
    {
        "name": "どろっぷサテライト",
        "area": "横浜市港北区",
        "address": "横浜市港北区綱島東3-1-7",
        "lat": 35.5380141134055,
        "lng": 139.640413092295,
        "notes": "地域子育て拠点。東急東横線「綱島」徒歩8分。",
    },
    {
        "name": "にこりんく",
        "area": "横浜市栄区",
        "address": "横浜市栄区桂町711",
        "lat": 35.3644417032252,
        "lng": 139.555802646664,
        "notes": "地域子育て拠点。JR「本郷台」徒歩15分。",
    },
    {
        "name": "にこてらす",
        "area": "横浜市瀬谷区",
        "address": "横浜市瀬谷区二ツ橋町469 せやまる・ふれあい館1階",
        "lat": 35.4723279292938,
        "lng": 139.496590948477,
        "notes": "地域子育て拠点。相鉄線「三ツ境」徒歩12分。",
    },
    {
        "name": "Popola[ポポラ]",
        "area": "横浜市都筑区",
        "address": "横浜市都筑区中川中央1-1-3 ショッピングタウンあいたい5階",
        "lat": 35.5539972121347,
        "lng": 139.578370765482,
        "notes": "地域子育て拠点。地下鉄「センター北」徒歩2分。",
    },
    {
        "name": "Popola[ポポラ]サテライト",
        "area": "横浜市都筑区",
        "address": "横浜市都筑区池辺町4035-1 ららぽーと横浜3階",
        "lat": 35.5163161376952,
        "lng": 139.565869083198,
        "notes": "地域子育て拠点。JR鴨居駅徒歩7分。",
    },
    {
        "name": "わっくんひろば",
        "area": "横浜市鶴見区",
        "address": "横浜市鶴見区豊岡町38-4",
        "lat": 35.5129687417963,
        "lng": 139.67310236737,
        "notes": "地域子育て拠点。JR「鶴見」徒歩10分。",
    },
    {
        "name": "わっくんひろばサテライト",
        "area": "横浜市鶴見区",
        "address": "横浜市鶴見区尻手1-4-51",
        "lat": 35.5266257705074,
        "lng": 139.686094151207,
        "notes": "地域子育て拠点。JR「尻手」徒歩8分。",
    },
    {
        "name": "とっとの芽",
        "area": "横浜市戸塚区",
        "address": "横浜市戸塚区川上町91-1 モレラ東戸塚3階",
        "lat": 35.4299493586137,
        "lng": 139.55615164771,
        "notes": "地域子育て拠点。JR「東戸塚」徒歩3分。",
    },
    {
        "name": "とっとの芽サテライト",
        "area": "横浜市戸塚区",
        "address": "横浜市戸塚区上倉田町957-1 ヴィラ桜1階",
        "lat": 35.3976008071585,
        "lng": 139.53659800361,
        "notes": "地域子育て拠点。JR・地下鉄「戸塚」徒歩6分。",
    },
    {
        "name": "のんびりんこ",
        "area": "横浜市中区",
        "address": "横浜市中区住吉町1-12-1 belle横浜ビル3階",
        "lat": 35.4450288925955,
        "lng": 139.639445936182,
        "notes": "地域子育て拠点。JR「関内」徒歩4分。",
    },
    {
        "name": "スマイル・ポート",
        "area": "横浜市西区",
        "address": "横浜市西区みなとみらい3-3-1 三菱重工横浜ビルショッピングプラザ3階",
        "lat": 35.4559388056395,
        "lng": 139.630118796524,
        "notes": "地域子育て拠点。みなとみらい線「みなとみらい」徒歩5分。",
    },
    {
        "name": "こっころ",
        "area": "横浜市保土ケ谷区",
        "address": "横浜市保土ケ谷区川辺町2-5 パークタワー横濱星川1階",
        "lat": 35.4593841744949,
        "lng": 139.596325633398,
        "notes": "地域子育て拠点。相鉄「星川」徒歩3分。",
    },
    {
        "name": "いっぽ",
        "area": "横浜市緑区",
        "address": "横浜市緑区十日市場町817-8",
        "lat": 35.5241724718625,
        "lng": 139.516427230166,
        "notes": "地域子育て拠点。JR横浜線「十日市場」徒歩3分。",
    },
    {
        "name": "はぐはぐの樹（サポートルーム）",
        "area": "横浜市南区",
        "address": "横浜市南区通町4-115 アイルイン弘明寺2階",
        "lat": 35.4231232117384,
        "lng": 139.601715092719,
        "notes": "地域子育て拠点。地下鉄「弘明寺」徒歩0分。",
    },
]

# Verified commercial / transit baby rooms (official facility pages; coords approximate to building).
CURATED = [
    {
        "id": "curated-isetan-shinjuku",
        "name": "伊勢丹新宿店 本館6階 ベビー休憩所",
        "category": "both",
        "lat": 35.69237,
        "lng": 139.70462,
        "address": "東京都新宿区新宿3-14-1",
        "area": "新宿区",
        "hours": "店舗営業時間に準ずる",
        "notes": "個室授乳・調乳用お湯・電子レンジ（公式サービス案内）。",
        "amenities": ["お湯", "授乳室", "おむつ替え", "電子レンジ"],
        "source": "official:mistore-shinjuku",
    },
    {
        "id": "curated-takashimaya-shinjuku",
        "name": "新宿タカシマヤ 9階 赤ちゃん休憩室",
        "category": "both",
        "lat": 35.6878,
        "lng": 139.7022,
        "address": "東京都渋谷区千駄ヶ谷5-24-2",
        "area": "新宿エリア",
        "hours": "店舗営業時間に準ずる",
        "notes": "調乳用給湯・電子レンジあり（公式サービス案内）。",
        "amenities": ["お湯", "授乳室", "おむつ替え", "電子レンジ"],
        "source": "official:takashimaya-shinjuku",
    },
    {
        "id": "curated-keio-shinjuku",
        "name": "京王百貨店新宿店 7階 ベビー休憩室",
        "category": "both",
        "lat": 35.6904,
        "lng": 139.6993,
        "address": "東京都新宿区西新宿1-1-4",
        "area": "新宿区",
        "hours": "店舗営業時間に準ずる",
        "notes": "調乳用温水器・電子レンジあり（公式案内）。",
        "amenities": ["お湯", "授乳室", "おむつ替え", "電子レンジ"],
        "source": "official:keio-shinjuku",
    },
    {
        "id": "curated-tobu-ikebukuro",
        "name": "東武百貨店池袋店 7階 ベビー休憩室",
        "category": "both",
        "lat": 35.7303,
        "lng": 139.7107,
        "address": "東京都豊島区西池袋1-1-25",
        "area": "豊島区",
        "hours": "店舗営業時間に準ずる",
        "notes": "お湯・電子レンジ完備（公式案内）。11階にも別室あり。",
        "amenities": ["お湯", "授乳室", "おむつ替え", "電子レンジ"],
        "source": "official:tobu-ikebukuro",
    },
    {
        "id": "curated-hikarie",
        "name": "渋谷ヒカリエ ShinQs B2 ベビールーム",
        "category": "both",
        "lat": 35.6591,
        "lng": 139.7035,
        "address": "東京都渋谷区渋谷2-21-1",
        "area": "渋谷区",
        "hours": "店舗営業時間に準ずる",
        "notes": "調乳用給湯・電子レンジ（公式案内）。",
        "amenities": ["お湯", "授乳室", "おむつ替え", "電子レンジ"],
        "source": "official:hikarie",
    },
    {
        "id": "curated-omotesando-hills",
        "name": "表参道ヒルズ 本館B2F ベビールーム",
        "category": "both",
        "lat": 35.6655,
        "lng": 139.7120,
        "address": "東京都渋谷区神宮前4-12-10",
        "area": "渋谷区",
        "hours": "店舗営業時間に準ずる",
        "notes": "個室授乳・調乳用給湯・電子レンジ（公式案内）。",
        "amenities": ["お湯", "授乳室", "おむつ替え", "電子レンジ"],
        "source": "official:omotesando-hills",
    },
    {
        "id": "curated-roppongi-hills",
        "name": "六本木ヒルズ ヒルサイドB2F おやこ休憩室",
        "category": "both",
        "lat": 35.66065,
        "lng": 139.72998,
        "address": "東京都港区六本木6-10-1",
        "area": "港区",
        "hours": "10:00–21:00",
        "notes": "調乳器・電子レンジあり（公式ファシリティ案内）。",
        "amenities": ["お湯", "授乳室", "おむつ替え", "電子レンジ"],
        "source": "official:roppongi-hills",
    },
    {
        "id": "curated-midtown",
        "name": "東京ミッドタウン ガレリア2F ベビールーム",
        "category": "both",
        "lat": 35.6655,
        "lng": 139.7311,
        "address": "東京都港区赤坂9-7-1",
        "area": "港区",
        "hours": "11:00–20:00",
        "notes": "電子レンジ・授乳室あり（公式案内）。",
        "amenities": ["授乳室", "おむつ替え", "電子レンジ"],
        "source": "official:tokyo-midtown",
    },
    {
        "id": "curated-solamachi",
        "name": "東京ソラマチ ベビールーム（商業棟）",
        "category": "both",
        "lat": 35.7101,
        "lng": 139.8107,
        "address": "東京都墨田区押上1-1-2",
        "area": "墨田区",
        "hours": "店舗営業時間に準ずる",
        "notes": "1F/3F/4F/6Fに調乳専用浄水給湯器・電子レンジ（公式設備一覧）。",
        "amenities": ["お湯", "授乳室", "おむつ替え", "電子レンジ"],
        "source": "official:solamachi",
    },
    {
        "id": "curated-lalaport-toyosu",
        "name": "ららぽーと豊洲 ベビールーム",
        "category": "both",
        "lat": 35.6554,
        "lng": 139.7930,
        "address": "東京都江東区豊洲2-4-9",
        "area": "江東区",
        "hours": "店舗営業時間に準ずる",
        "notes": "複数フロア。授乳室のあるフロアを公式案内で確認。",
        "amenities": ["お湯", "授乳室", "おむつ替え", "電子レンジ"],
        "source": "official:lalaport-toyosu",
    },
    {
        "id": "curated-ariake-garden",
        "name": "有明ガーデン 4F/5F 赤ちゃん休憩室",
        "category": "both",
        "lat": 35.6365,
        "lng": 139.7905,
        "address": "東京都江東区有明2-1-8",
        "area": "江東区",
        "hours": "4F 10:00–21:00 / 5F 10:00–23:00",
        "notes": "ミルク用給湯器・電子レンジ（公式案内）。",
        "amenities": ["お湯", "授乳室", "おむつ替え", "電子レンジ"],
        "source": "official:ariake-garden",
    },
    {
        "id": "curated-tamagawa-takashimaya",
        "name": "玉川高島屋S.C. 本館5階 赤ちゃん休憩室",
        "category": "both",
        "lat": 35.6115,
        "lng": 139.6280,
        "address": "東京都世田谷区玉川3-17-1",
        "area": "世田谷区",
        "hours": "店舗営業時間に準ずる",
        "notes": "調乳器・電子レンジあり（公式案内）。",
        "amenities": ["お湯", "授乳室", "おむつ替え", "電子レンジ"],
        "source": "official:tamagawa-takashimaya",
    },
    {
        "id": "curated-queen-mm",
        "name": "クイーンズスクエア横浜 ベビールーム",
        "category": "both",
        "lat": 35.4560,
        "lng": 139.6335,
        "address": "横浜市西区みなとみらい2-3",
        "area": "横浜市西区",
        "hours": "店舗営業時間に準ずる",
        "notes": "授乳・調乳・電子レンジ対応の商業施設ベビールーム。",
        "amenities": ["お湯", "授乳室", "おむつ替え", "電子レンジ"],
        "source": "official:queens-square-yokohama",
    },
    {
        "id": "curated-markis-mm",
        "name": "MARK IS みなとみらい ベビールーム",
        "category": "both",
        "lat": 35.4575,
        "lng": 139.6318,
        "address": "横浜市西区みなとみらい3-5-1",
        "area": "横浜市西区",
        "hours": "店舗営業時間に準ずる",
        "notes": "授乳・調乳・電子レンジ対応。",
        "amenities": ["お湯", "授乳室", "おむつ替え", "電子レンジ"],
        "source": "official:mark-is-mm",
    },
    {
        "id": "curated-joinus",
        "name": "ジョイナス ベビールーム",
        "category": "both",
        "lat": 35.4660,
        "lng": 139.6220,
        "address": "横浜市西区南幸1-5",
        "area": "横浜市西区",
        "hours": "店舗営業時間に準ずる",
        "notes": "横浜駅直結。授乳・調乳対応。",
        "amenities": ["お湯", "授乳室", "おむつ替え"],
        "source": "official:joinus",
    },
    {
        "id": "curated-bay-quarter",
        "name": "横浜ベイクォーター ベビールーム",
        "category": "both",
        "lat": 35.4675,
        "lng": 139.6245,
        "address": "横浜市神奈川区金港町1-10",
        "area": "横浜市神奈川区",
        "hours": "店舗営業時間に準ずる",
        "notes": "授乳・調乳・電子レンジ対応。",
        "amenities": ["お湯", "授乳室", "おむつ替え", "電子レンジ"],
        "source": "official:bay-quarter",
    },
]


def clean_text(value: object | None) -> str:
    if value is None:
        return ""
    text = str(value).replace("\u3000", " ").replace("\r", "")
    text = re.sub(r"[ \t]+\n", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def normalize_address(addr: str, area: str | None = None) -> str:
    a = clean_text(addr).split("\n")[0]
    a = re.sub(r"[　\s]+", "", a)
    # Drop building floor suffixes that confuse geocoders.
    a = re.split(r"[（(]", a)[0]
    for token in ["階", "号室", "ビル", "館", "センター", "プラザ"]:
        # keep address before obvious building names when long
        pass
    if area and not a.startswith("東京") and not a.startswith("神奈川") and not a.startswith("横浜"):
        if area.startswith("横浜"):
            if not a.startswith(area) and not a.startswith("横浜市"):
                a = f"{area}{a}" if area not in a else a
        else:
            if not a.startswith("東京都") and not a.startswith(area):
                a = f"東京都{a}" if not a.startswith("東京") else a
    if a.startswith(("千代田区", "中央区", "港区", "新宿区", "文京区", "台東区", "墨田区", "江東区", "品川区", "目黒区", "大田区", "世田谷区", "渋谷区", "中野区", "杉並区", "豊島区", "北区", "荒川区", "板橋区", "練馬区", "足立区", "葛飾区", "江戸川区")):
        a = "東京都" + a
    return a


def load_cache() -> dict:
    if CACHE_PATH.exists():
        return json.loads(CACHE_PATH.read_text(encoding="utf-8"))
    return {}


def save_cache(cache: dict) -> None:
    CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
    CACHE_PATH.write_text(json.dumps(cache, ensure_ascii=False, indent=2), encoding="utf-8")


def geocode(address: str, cache: dict, area_hint: str | None = None) -> tuple[float, float] | None:
    key = address
    if key in cache:
        hit = cache[key]
        if hit is None:
            return None
        return hit["lat"], hit["lng"]

    url = "https://msearch.gsi.go.jp/address-search/AddressSearch?q=" + urllib.parse.quote(address)
    req = urllib.request.Request(url, headers={"User-Agent": "nukumi-map/1.0 (poi-build; github.com/ringwintertone/nukumi-map)"})
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except Exception as exc:  # noqa: BLE001
        print("geocode error", address, exc)
        cache[key] = None
        return None

    time.sleep(0.12)

    if not data:
        cache[key] = None
        return None

    # Prefer a feature whose title contains the ward/city hint.
    chosen = data[0]
    if area_hint:
        hint = area_hint.replace("横浜市", "")
        for feat in data:
            title = feat.get("properties", {}).get("title", "")
            if hint and hint in title:
                chosen = feat
                break
            if area_hint in title:
                chosen = feat
                break

    coords = chosen["geometry"]["coordinates"]  # [lng, lat]
    lng, lat = float(coords[0]), float(coords[1])
    # Sanity: Kanto-ish
    if not (34.8 <= lat <= 36.2 and 138.5 <= lng <= 140.5):
        cache[key] = None
        return None

    cache[key] = {"lat": lat, "lng": lng, "title": chosen.get("properties", {}).get("title")}
    return lat, lng


def load_tokyo(cache: dict) -> list[dict]:
    wb = openpyxl.load_workbook(TOKYO_XLSX, read_only=True, data_only=True)
    ws = wb[wb.sheetnames[0]]
    rows = list(ws.iter_rows(values_only=True))[1:]
    spots: list[dict] = []
    for r in rows:
        area = clean_text(r[1])
        if area not in WARDS_23:
            continue
        name = clean_text(r[2])
        address_raw = clean_text(r[4])
        if not name or not address_raw:
            continue
        hours_days = clean_text(r[6])
        hours_time = clean_text(r[7])
        hours = " / ".join(x for x in [hours_days, hours_time] if x)
        notes_parts = []
        if clean_text(r[3]):
            notes_parts.append(f"設置者: {clean_text(r[3])}")
        if clean_text(r[5]):
            notes_parts.append(f"最寄: {clean_text(r[5])}")
        if clean_text(r[9]):
            notes_parts.append(f"施錠: {clean_text(r[9])}")
        if clean_text(r[10]):
            notes_parts.append(clean_text(r[10]))
        notes = " / ".join(notes_parts)
        notes = (
            notes
            + " ※東京都「赤ちゃん・ふらっと」基準により授乳・おむつ替え・調乳用給湯（または代替）を整備。"
        )

        query_addr = normalize_address(address_raw, area)
        coords = geocode(query_addr, cache, area_hint=area)
        if not coords:
            # retry with ward + first chunk only
            short = re.split(r"\d", query_addr)[0]
            if short and short != query_addr:
                coords = geocode(short + (re.search(r"\d.*", query_addr).group(0) if re.search(r"\d.*", query_addr) else ""), cache, area_hint=area)
        if not coords:
            print("skip no coords", name, query_addr)
            continue
        lat, lng = coords
        reg = r[0]
        spots.append(
            {
                "id": f"tokyo-flat-{reg}",
                "name": name,
                "category": "both",
                "lat": round(lat, 6),
                "lng": round(lng, 6),
                "address": f"東京都{address_raw.splitlines()[0]}" if not address_raw.startswith("東京") else address_raw.splitlines()[0],
                "area": area,
                "openStatus": "unknown",
                "hours": hours or None,
                "notes": notes,
                "amenities": ["お湯", "授乳室", "おむつ替え"],
                "source": "tokyo-akachan-flat",
            }
        )
        if len(spots) % 50 == 0:
            save_cache(cache)
            print(f"tokyo geocoded {len(spots)}")
    return spots


def load_yokohama_passport(cache: dict) -> list[dict]:
    wb = openpyxl.load_workbook(KANAGAWA_XLSX, read_only=True, data_only=True)
    ws = wb[wb.sheetnames[0]]
    rows = list(ws.iter_rows(values_only=True))[1:]
    spots: list[dict] = []
    for idx, r in enumerate(rows, start=1):
        area = clean_text(r[7])
        if not area.startswith("横浜市"):
            continue
        genre = clean_text(r[3])
        nursing = r[25] == "あり"
        hot = r[33] == "あり"
        if not (nursing or hot):
            continue
        if genre and genre not in YOKOHAMA_GENRES:
            continue
        name = clean_text(r[1])
        addr1 = clean_text(r[10])
        addr2 = clean_text(r[11])
        address = " ".join(x for x in [addr1, addr2] if x)
        if not name or not addr1:
            continue
        if nursing and hot:
            category = "both"
            amenities = ["お湯", "授乳室"]
        elif hot:
            category = "hot_water"
            amenities = ["お湯"]
        else:
            category = "nursing_room"
            amenities = ["授乳室"]
        if r[23] == "あり":
            amenities.append("おむつ替え")
        if r[37] == "あり":
            amenities.append("電子レンジ")

        query_addr = normalize_address(addr1, area)
        coords = geocode(query_addr, cache, area_hint=area)
        if not coords:
            print("skip yokohama", name, query_addr)
            continue
        lat, lng = coords
        hours = clean_text(r[21]).replace("\n", " ")
        notes_bits = [f"ジャンル: {genre}"] if genre else []
        if clean_text(r[26]):
            notes_bits.append(clean_text(r[26]))
        if clean_text(r[22]):
            notes_bits.append(clean_text(r[22])[:120])
        spots.append(
            {
                "id": f"kanagawa-passport-{idx}",
                "name": name,
                "category": category,
                "lat": round(lat, 6),
                "lng": round(lng, 6),
                "address": address if address.startswith("横浜") else f"神奈川県{address}",
                "area": area,
                "openStatus": "unknown",
                "hours": hours or None,
                "notes": " / ".join(notes_bits) or None,
                "amenities": amenities,
                "source": "kanagawa-kosodate-passport",
            }
        )
    return spots


def load_yokohama_hubs() -> list[dict]:
    spots = []
    for i, h in enumerate(YOKOHAMA_HUBS, start=1):
        spots.append(
            {
                "id": f"yokohama-hub-{i}",
                "name": h["name"],
                "category": "both",
                "lat": round(h["lat"], 6),
                "lng": round(h["lng"], 6),
                "address": h["address"],
                "area": h["area"],
                "openStatus": "unknown",
                "hours": None,
                "notes": h["notes"] + " ※地域子育て拠点（授乳・おむつ替え等の利用は施設へ確認）。",
                "amenities": ["授乳室", "おむつ替え"],
                "source": "yokohama-kosodate-kyoten",
            }
        )
    return spots


def load_overpass() -> list[dict]:
    if not OVERPASS_JSON.exists():
        return []
    data = json.loads(OVERPASS_JSON.read_text(encoding="utf-8"))
    spots = []
    for e in data.get("elements", []):
        tags = e.get("tags", {})
        lat = e.get("lat") or (e.get("center") or {}).get("lat")
        lon = e.get("lon") or (e.get("center") or {}).get("lon")
        if lat is None or lon is None:
            continue
        name = tags.get("name") or tags.get("name:ja") or "授乳室（OSM）"
        # skip obvious non-nursing
        if tags.get("amenity") == "social_facility" and "授乳" not in name:
            continue
        if "法律" in name:
            continue
        amenities = ["授乳室"]
        if tags.get("nursing_room") or tags.get("amenity") == "nursing_room":
            amenities = ["授乳室"]
        spots.append(
            {
                "id": f"osm-{e.get('type')}-{e.get('id')}",
                "name": name,
                "category": "nursing_room",
                "lat": round(float(lat), 6),
                "lng": round(float(lon), 6),
                "address": tags.get("addr:full")
                or " ".join(
                    filter(
                        None,
                        [
                            tags.get("addr:province"),
                            tags.get("addr:city"),
                            tags.get("addr:suburb") or tags.get("addr:quarter"),
                            tags.get("addr:neighbourhood"),
                            tags.get("addr:housenumber"),
                        ],
                    )
                )
                or "（住所未登録・OSM）",
                "area": tags.get("addr:city") or tags.get("addr:suburb") or None,
                "openStatus": "unknown",
                "hours": tags.get("opening_hours"),
                "notes": "OpenStreetMap タグ由来。設備は現地確認を。",
                "amenities": amenities,
                "source": "osm-overpass",
            }
        )
    return spots


def dedupe(spots: list[dict]) -> list[dict]:
    """Drop near-duplicates by rounded coords + similar name."""
    kept: list[dict] = []
    seen: set[tuple] = set()
    for s in spots:
        key = (round(s["lat"], 4), round(s["lng"], 4), s["name"][:12])
        if key in seen:
            continue
        seen.add(key)
        kept.append(s)
    return kept


def main() -> None:
    cache = load_cache()
    print("cache entries", len(cache))

    tokyo = load_tokyo(cache)
    save_cache(cache)
    print("tokyo", len(tokyo))

    yokohama_pass = load_yokohama_passport(cache)
    save_cache(cache)
    print("yokohama passport", len(yokohama_pass))

    hubs = load_yokohama_hubs()
    print("yokohama hubs", len(hubs))

    osm = load_overpass()
    print("osm", len(osm))

    curated = CURATED
    print("curated", len(curated))

    all_spots = dedupe(tokyo + yokohama_pass + hubs + osm + curated)
    # Sort for stable diffs
    all_spots.sort(key=lambda s: (s.get("area") or "", s["name"], s["id"]))

    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(all_spots, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    by_area = Counter(s.get("area") or "?" for s in all_spots)
    by_cat = Counter(s["category"] for s in all_spots)
    by_src = Counter(s["source"] for s in all_spots)
    meta = {
        "total": len(all_spots),
        "byCategory": dict(by_cat),
        "bySource": dict(by_src),
        "byArea": dict(by_area.most_common()),
        "tokyo23Count": sum(1 for s in all_spots if s.get("area") in WARDS_23),
        "yokohamaCount": sum(1 for s in all_spots if str(s.get("area", "")).startswith("横浜")),
    }
    OUT_META.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("wrote", OUT_JSON, "total", len(all_spots))
    print(json.dumps(meta, ensure_ascii=False, indent=2))
    print("next: python3 scripts/enrich-pois.py  # amenityFlags + floor/venue")


if __name__ == "__main__":
    main()
