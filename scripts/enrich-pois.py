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

ZEN = str.maketrans("０１２３４５６７８９", "0123456789")


def parse_floor(text: str) -> str | None:
    if not text:
        return None
    t = text.translate(ZEN)
    m = re.search(r"(?:^|[^\w])B\s*(\d+)F?", t, re.I)
    if m:
        return f"B{m.group(1)}"
    m = re.search(r"地下\s*(\d+)\s*階?", t)
    if m:
        return f"B{m.group(1)}"
    m = re.search(r"(\d+)\s*階", t)
    if m:
        return f"{m.group(1)}F"
    m = re.search(r"(?:^|[^\wA-Za-z])(\d+)\s*F\b", t, re.I)
    if m:
        return f"{m.group(1)}F"
    return None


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
        # Exact floors vary by wing; keep one pin but advertise known baby-room floors when listed.
        "floors": [
            {
                "floor": None,
                "name": "ららぽーと豊洲 ベビールーム",
                "suffix": "main",
                "venueFloors": ["1F", "2F", "3F"],
                "notes": "複数フロアにベビールームあり（公式案内）。現在階が分かる場合は近い階の案内を優先。",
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
    "curated-queen-mm": ("venue-queens-square-yokohama", "クイーンズスクエア横浜", None),
    "curated-markis-mm": ("venue-mark-is-mm", "MARK IS みなとみらい", None),
    "curated-joinus": ("venue-joinus", "ジョイナス（横浜駅）", None),
    "curated-bay-quarter": ("venue-bay-quarter", "横浜ベイクォーター", None),
}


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
        # Allow explicit venueFloors on a floor entry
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


def attach_venue_meta(spot: dict) -> None:
    sid = spot["id"]
    if spot.get("venueId"):
        return
    if sid in OFFICIAL_VENUE:
        vid, vname, floor = OFFICIAL_VENUE[sid]
        spot["venueId"] = vid
        spot["venueName"] = vname
        if floor and not spot.get("floor"):
            spot["floor"] = floor
        if floor:
            spot["venueFloors"] = [floor]
        return

    # Infer floor from name/address for commercial-ish names
    blob = " ".join(
        filter(
            None,
            [spot.get("name"), spot.get("address"), spot.get("notes")],
        )
    )
    floor = parse_floor(blob)
    if floor:
        spot["floor"] = floor

    src = spot.get("source") or ""
    if src.startswith("official:") and not spot.get("venueId"):
        slug = src.split(":", 1)[1]
        spot["venueId"] = f"venue-{slug}"
        # Strip trailing floor / room phrases for venue name
        name = spot.get("name") or slug
        spot["venueName"] = re.split(r"\s+\d|B\d|ベビールーム|赤ちゃん|授乳|ベビー", name)[0].strip() or name
        if floor:
            spot["venueFloors"] = [floor]


def main() -> None:
    spots = json.loads(POI_PATH.read_text(encoding="utf-8"))
    spots = expand_multi_floor(spots)

    for s in spots:
        attach_venue_meta(s)
        s["amenityFlags"] = derive_flags(s)

    spots.sort(key=lambda s: (s.get("area") or "", s["name"], s["id"]))
    POI_PATH.write_text(json.dumps(spots, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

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
        META_PATH.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
