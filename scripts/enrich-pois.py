#!/usr/bin/env python3
"""
Enrich bundled POIs with amenityFlags + floor / venue metadata.

Runs against the existing tokyoYokohamaPois.json (no XLSX required).
Safe to re-run; replaces prior enrichment fields.
"""

from __future__ import annotations

import json
import re
from copy import deepcopy
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
POI_PATH = ROOT / "src" / "data" / "tokyoYokohamaPois.json"
META_PATH = ROOT / "src" / "data" / "poiBuildMeta.json"

ZEN = str.maketrans(
    "０１２３４５６７８９ＡＢＣＤＥＦＧＨＩＪＫＬＭＮＯＰＱＲＳＴＵＶＷＸＹＺ"
    "ａｂｃｄｅｆｇｈｉｊｋｌｍｎｏｐｑｒｓｔｕｖｗｘｙｚ",
    "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    "abcdefghijklmnopqrstuvwxyz",
)

NURSING_CTX = re.compile(r"(授乳|ベビー|赤ちゃん|おむつ|調乳|ベビールーム|休憩室|パウダー)")


def _normalize(text: str) -> str:
    t = (text or "").translate(ZEN)
    # Drop subway / exit labels that look like floors (地下鉄・B1出口・A3出口).
    t = re.sub(r"地下鉄[^\s　/・、。]*", " ", t)
    t = re.sub(
        r"[（(]?\s*[A-H]?\s*\d+\s*番?出口[）)]?",
        " ",
        t,
        flags=re.I,
    )
    t = re.sub(r"[（(]\s*[A-H]\d+[）)]", " ", t, flags=re.I)
    return t


def _floor_from_fragment(frag: str) -> str | None:
    if not frag:
        return None
    m = re.search(r"(?:^|[^\w])B\s*(\d+)\s*F?\b", frag, re.I)
    if m:
        return f"B{m.group(1)}"
    m = re.search(r"地下\s*(\d+)\s*階", frag)
    if m:
        return f"B{m.group(1)}"
    m = re.search(r"(\d+)\s*階", frag)
    if m:
        return f"{m.group(1)}F"
    m = re.search(r"(?<![A-Za-z])(\d+)\s*F(?![A-Za-z])", frag, re.I)
    if m:
        return f"{m.group(1)}F"
    return None


def parse_floor(text: str) -> str | None:
    """Parse a floor label; prefer fragments near nursing/baby keywords."""
    if not text:
        return None
    t = _normalize(text)

    # Prefer floors mentioned next to nursing / baby amenities.
    for m in NURSING_CTX.finditer(t):
        start = max(0, m.start() - 24)
        end = min(len(t), m.end() + 24)
        found = _floor_from_fragment(t[start:end])
        if found:
            return found

    return _floor_from_fragment(t)


def has_tag(amenities: list | None, *needles: str) -> bool:
    if not amenities:
        return False
    return any(any(n in a for n in needles) for a in amenities)


def derive_flags(spot: dict) -> dict:
    tags = spot.get("amenities") or []
    src = spot.get("source") or ""
    cat = spot.get("category") or ""

    hot = "unknown"
    diaper = "unknown"
    nursing = "unknown"
    other = "unknown"
    other_note = None

    if src == "tokyo-akachan-flat":
        hot = diaper = nursing = "yes"
        other = "yes" if has_tag(tags, "電子レン") else "unknown"
    elif src == "yokohama-kosodate-kyoten":
        nursing = "yes"
        diaper = "yes" if has_tag(tags, "おむつ") else "unknown"
        hot = "unknown"
        other = "unknown"
    elif src.startswith("osm"):
        nursing = "yes"
        hot = "yes" if has_tag(tags, "お湯", "給湯") else "unknown"
        diaper = "yes" if has_tag(tags, "おむつ") else "unknown"
        other = "yes" if has_tag(tags, "電子レン") else "unknown"
    else:
        if has_tag(tags, "お湯", "給湯", "調乳"):
            hot = "yes"
        elif cat in ("hot_water", "both"):
            hot = "yes"
        elif cat == "nursing_room" and src.startswith("kanagawa"):
            hot = "no"

        if has_tag(tags, "授乳"):
            nursing = "yes"
        elif cat in ("nursing_room", "both"):
            nursing = "yes"
        elif cat == "hot_water" and src.startswith("kanagawa"):
            nursing = "no"

        if has_tag(tags, "おむつ"):
            diaper = "yes"
        elif src.startswith("official"):
            diaper = "yes"
        elif src.startswith("kanagawa") and not has_tag(tags, "おむつ"):
            diaper = "no"

        if has_tag(tags, "電子レン"):
            other = "yes"
            other_note = "電子レンジ"

    if has_tag(tags, "電子レン"):
        other = "yes"
        other_note = other_note or "電子レンジ"

    # otherFacilities kept in JSON for compatibility; UI no longer shows it.
    flags = {
        "hotWater": hot,
        "diaperStation": diaper,
        "nursingRoom": nursing,
        "otherFacilities": other,
    }
    if other_note:
        flags["otherNote"] = other_note
    return flags


# Multi-floor commercial expansions (official pages / notes).
# Replaces a single curated pin with per-floor pins sharing venueId.
VENUE_EXPANSIONS: dict[str, dict] = {
    "curated-solamachi": {
        "venueId": "venue-solamachi",
        "venueName": "東京ソラマチ",
        "floors": [
            {"floor": "1F", "name": "東京ソラマチ 1F ベビールーム", "suffix": "1f"},
            {"floor": "3F", "name": "東京ソラマチ 3F ベビールーム", "suffix": "3f"},
            {"floor": "4F", "name": "東京ソラマチ 4F ベビールーム", "suffix": "4f"},
            {"floor": "6F", "name": "東京ソラマチ 6F ベビールーム", "suffix": "6f"},
        ],
    },
    "curated-ariake-garden": {
        "venueId": "venue-ariake-garden",
        "venueName": "有明ガーデン",
        "floors": [
            {"floor": "4F", "name": "有明ガーデン 4F 赤ちゃん休憩室", "suffix": "4f", "hours": "10:00–21:00"},
            {"floor": "5F", "name": "有明ガーデン 5F 赤ちゃん休憩室", "suffix": "5f", "hours": "10:00–23:00"},
        ],
    },
    "curated-tobu-ikebukuro": {
        "venueId": "venue-tobu-ikebukuro",
        "venueName": "東武百貨店池袋店",
        "floors": [
            {"floor": "7F", "name": "東武百貨店池袋店 7階 ベビー休憩室", "suffix": "7f"},
            {"floor": "11F", "name": "東武百貨店池袋店 11階 ベビー休憩室", "suffix": "11f"},
        ],
    },
    "curated-lalaport-toyosu": {
        "venueId": "venue-lalaport-toyosu",
        "venueName": "ららぽーと豊洲",
        "floors": [
            {
                "floor": "2F",
                "name": "ららぽーと豊洲 2F ベビールーム",
                "suffix": "2f",
                "venueFloors": ["1F", "2F", "3F"],
                "notes": "複数フロアにベビールームあり（公式案内）。代表として2Fを案内。現在階が分かる場合は近い階を優先。",
            }
        ],
    },
}

# Single-floor official venues (floor parsed or set explicitly)
OFFICIAL_VENUE = {
    "curated-isetan-shinjuku": ("venue-isetan-shinjuku", "伊勢丹新宿店", "6F"),
    "curated-takashimaya-shinjuku": ("venue-takashimaya-shinjuku", "新宿タカシマヤ", "9F"),
    "curated-keio-shinjuku": ("venue-keio-shinjuku", "京王百貨店新宿店", "7F"),
    "curated-hikarie": ("venue-hikarie", "渋谷ヒカリエ", "B2"),
    "curated-omotesando-hills": ("venue-omotesando-hills", "表参道ヒルズ", "B2"),
    "curated-roppongi-hills": ("venue-roppongi-hills", "六本木ヒルズ", "B2"),
    "curated-midtown": ("venue-tokyo-midtown", "東京ミッドタウン", "2F"),
    "curated-tamagawa-takashimaya": ("venue-tamagawa-takashimaya", "玉川高島屋S.C.", "5F"),
    "curated-queen-mm": ("venue-queens-square-yokohama", "クイーンズスクエア横浜", "2F"),
    "curated-markis-mm": ("venue-mark-is-mm", "MARK IS みなとみらい", "3F"),
    "curated-joinus": ("venue-joinus", "ジョイナス（横浜駅）", "B1"),
    "curated-bay-quarter": ("venue-bay-quarter", "横浜ベイクォーター", "2F"),
}

# Name / id substring → floor for well-known commercial facilities (open announcements).
# Only applied when floor is still unknown after parsing.
COMMERCIAL_FLOOR_HINTS: list[tuple[re.Pattern[str], str, str | None, str | None]] = [
    # pattern, floor, venueId, venueName
    (re.compile(r"銀座三越"), "9F", "venue-mitsukoshi-ginza", "銀座三越"),
    (re.compile(r"三越\s*日本橋本店|日本橋三越"), "7F", "venue-mitsukoshi-nihonbashi", "三越日本橋本店"),
    (re.compile(r"高島屋日本橋"), "6F", "venue-takashimaya-nihonbashi", "高島屋日本橋店"),
    (re.compile(r"大丸東京"), "8F", "venue-daimaru-tokyo", "大丸東京店"),
    (re.compile(r"^KITTE$|ＪＰタワー\s*KITTE|KITTE\b"), "3F", "venue-kitte", "KITTE"),
    (re.compile(r"有楽町マルイ"), "3F", "venue-marui-yurakucho", "有楽町マルイ"),
    (re.compile(r"アトレ秋葉原"), "3F", "venue-atre-akihabara", "アトレ秋葉原"),
    (re.compile(r"アトレ大井町"), "3F", "venue-atre-oimachi", "アトレ大井町"),
    (re.compile(r"アトレ目黒"), "2F", "venue-atre-meguro", "アトレ目黒"),
    (re.compile(r"アトレ大森"), "3F", "venue-atre-omori", "アトレ大森"),
    (re.compile(r"西武渋谷"), "6F", "venue-seibu-shibuya", "西武渋谷店"),
    (re.compile(r"京王百貨店新宿"), "7F", "venue-keio-shinjuku", "京王百貨店新宿店"),
    (re.compile(r"二子玉川ライズ"), "3F", "venue-futako-rise", "二子玉川ライズ"),
    (re.compile(r"玉川高島屋"), "5F", "venue-tamagawa-takashimaya", "玉川高島屋S.C."),
    (re.compile(r"ららテラス\s*HARUMI|HARUMI FLAG"), "2F", "venue-lalaterrace-harumi", "ららテラス HARUMI FLAG"),
    (re.compile(r"ランドマークプラザ"), "4F", "venue-landmark-plaza", "ランドマークプラザ"),
    (re.compile(r"ノースポート.?モール"), "3F", "venue-northport-mall", "ノースポート・モール"),
    (re.compile(r"横浜ベイクォーター"), "2F", "venue-bay-quarter", "横浜ベイクォーター"),
    (re.compile(r"MARK IS\s*みなとみらい|マークイズ\s*みなとみらい"), "3F", "venue-mark-is-mm", "MARK IS みなとみらい"),
    (re.compile(r"クイーンズスクエア横浜"), "2F", "venue-queens-square-yokohama", "クイーンズスクエア横浜"),
    (re.compile(r"ジョイナス"), "B1", "venue-joinus", "ジョイナス（横浜駅）"),
    (re.compile(r"ルミネ横浜"), "2F", "venue-lumine-yokohama", "ルミネ横浜"),
    (re.compile(r"港北東急"), "3F", "venue-tokyu-kohoku", "港北東急S.C."),
    (re.compile(r"マロニエゲート銀座"), "7F", "venue-marronnier-ginza", "マロニエゲート銀座"),
    (re.compile(r"京橋トラストタワー"), "1F", "venue-kyobashi-trust", "京橋トラストタワー"),
    (re.compile(r"ドン.?キホーテ二俣川"), "4F", "venue-donki-futamatagawa", "ドン・キホーテ二俣川店"),
    (re.compile(r"東京国際フォーラム"), "B1", "venue-tokyo-forum", "東京国際フォーラム"),
]


def expand_multi_floor(spots: list[dict]) -> list[dict]:
    by_id = {s["id"]: s for s in spots}
    out: list[dict] = []
    consumed: set[str] = set()

    for sid, spec in VENUE_EXPANSIONS.items():
        base = by_id.get(sid)
        if not base:
            continue
        consumed.add(sid)
        venue_floors = [f["floor"] for f in spec["floors"] if f.get("floor")]
        for f in spec["floors"]:
            if f.get("venueFloors"):
                venue_floors = list(dict.fromkeys(venue_floors + f["venueFloors"]))

        for f in spec["floors"]:
            spot = deepcopy(base)
            spot["id"] = f"{sid}-{f['suffix']}"
            spot["name"] = f["name"]
            spot["floor"] = f.get("floor")
            spot["venueId"] = spec["venueId"]
            spot["venueName"] = spec["venueName"]
            spot["venueFloors"] = venue_floors or f.get("venueFloors")
            if f.get("hours"):
                spot["hours"] = f["hours"]
            if f.get("notes"):
                spot["notes"] = f["notes"]
            out.append(spot)

    for s in spots:
        if s["id"] in consumed:
            continue
        out.append(s)
    return out


def apply_commercial_hint(spot: dict) -> None:
    if spot.get("floor"):
        return
    name = spot.get("name") or ""
    for pattern, floor, venue_id, venue_name in COMMERCIAL_FLOOR_HINTS:
        if pattern.search(name):
            spot["floor"] = floor
            if venue_id and not spot.get("venueId"):
                spot["venueId"] = venue_id
                spot["venueName"] = venue_name
                spot["venueFloors"] = [floor]
            elif floor and spot.get("venueId") and not spot.get("venueFloors"):
                spot["venueFloors"] = [floor]
            return


def attach_venue_meta(spot: dict) -> None:
    sid = spot["id"]
    if sid in OFFICIAL_VENUE:
        vid, vname, floor = OFFICIAL_VENUE[sid]
        if not spot.get("venueId"):
            spot["venueId"] = vid
            spot["venueName"] = vname
        if floor and not spot.get("floor"):
            spot["floor"] = floor
        if floor:
            spot["venueFloors"] = list(
                dict.fromkeys((spot.get("venueFloors") or []) + [floor])
            )

    # Infer floor from name/address/notes for commercial-ish names
    if not spot.get("floor"):
        blob = " ".join(
            filter(
                None,
                [spot.get("name"), spot.get("address"), spot.get("notes")],
            )
        )
        floor = parse_floor(blob)
        if floor:
            spot["floor"] = floor

    apply_commercial_hint(spot)

    src = spot.get("source") or ""
    if src.startswith("official:") and not spot.get("venueId"):
        slug = src.split(":", 1)[1]
        spot["venueId"] = f"venue-{slug}"
        name = spot.get("name") or slug
        spot["venueName"] = (
            re.split(r"\s+\d|B\d|ベビールーム|赤ちゃん|授乳|ベビー", name)[0].strip()
            or name
        )
        if spot.get("floor"):
            spot["venueFloors"] = [spot["floor"]]

    # Keep venueFloors in sync when we know a single floor.
    if spot.get("floor") and spot.get("venueId") and not spot.get("venueFloors"):
        spot["venueFloors"] = [spot["floor"]]


def collapse_expansions(spots: list[dict]) -> list[dict]:
    """Make re-runs idempotent: turn prior floor clones back into base pins."""
    by_id = {s["id"]: s for s in spots}
    cleaned: list[dict] = []
    restored: set[str] = set()

    for s in spots:
        sid = s["id"]
        matched_base = next(
            (base for base in VENUE_EXPANSIONS if sid.startswith(f"{base}-")),
            None,
        )
        if not matched_base:
            cleaned.append(s)
            continue
        if matched_base in by_id or matched_base in restored:
            continue
        base = deepcopy(s)
        base["id"] = matched_base
        base["name"] = VENUE_EXPANSIONS[matched_base]["venueName"]
        for key in ("floor", "venueId", "venueName", "venueFloors"):
            base.pop(key, None)
        cleaned.append(base)
        restored.add(matched_base)
    return cleaned


def main() -> None:
    spots = json.loads(POI_PATH.read_text(encoding="utf-8"))
    spots = expand_multi_floor(collapse_expansions(spots))

    for s in spots:
        attach_venue_meta(s)
        s["amenityFlags"] = derive_flags(s)

    spots.sort(key=lambda s: (s.get("area") or "", s["name"], s["id"]))
    POI_PATH.write_text(
        json.dumps(spots, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    with_flags = sum(1 for s in spots if s.get("amenityFlags"))
    with_floor = sum(1 for s in spots if s.get("floor"))
    with_venue = sum(1 for s in spots if s.get("venueId"))
    print(f"enriched {len(spots)} spots")
    print(f"  amenityFlags: {with_flags}")
    print(f"  floor known: {with_floor}")
    print(f"  venueId: {with_venue}")

    if META_PATH.exists():
        meta = json.loads(META_PATH.read_text(encoding="utf-8"))
        meta["total"] = len(spots)
        meta["withFloor"] = with_floor
        meta["withVenue"] = with_venue
        meta["enriched"] = True
        META_PATH.write_text(
            json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )


if __name__ == "__main__":
    main()
