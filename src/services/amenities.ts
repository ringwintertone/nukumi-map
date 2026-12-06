import type {
  AmenityAvailability,
  AmenityFlags,
  Spot,
  SpotCategory,
} from '../types/poi'

export const AMENITY_ROWS: {
  key: keyof Omit<AmenityFlags, 'otherNote'>
  label: string
}[] = [
  { key: 'hotWater', label: '調乳用のお湯' },
  { key: 'diaperStation', label: 'おむつ替え台' },
  { key: 'nursingRoom', label: '授乳室' },
  { key: 'otherFacilities', label: 'その他施設' },
]

export function markSymbol(value: AmenityAvailability): string {
  if (value === 'yes') return '○'
  if (value === 'no') return '×'
  return '？'
}

export function markLabel(value: AmenityAvailability): string {
  if (value === 'yes') return 'あり'
  if (value === 'no') return 'なし'
  return '不明'
}

function hasTag(amenities: string[] | undefined, ...needles: string[]): boolean {
  if (!amenities?.length) return false
  return amenities.some((a) => needles.some((n) => a.includes(n)))
}

/**
 * Derive structured flags from category + legacy amenity tags + source rules.
 * Never invents "yes" beyond what data supports.
 */
export function deriveAmenityFlags(spot: Spot): AmenityFlags {
  if (spot.amenityFlags) return spot.amenityFlags

  const tags = spot.amenities ?? []
  const src = spot.source
  const cat: SpotCategory = spot.category

  let hotWater: AmenityAvailability = 'unknown'
  let diaperStation: AmenityAvailability = 'unknown'
  let nursingRoom: AmenityAvailability = 'unknown'
  let otherFacilities: AmenityAvailability = 'unknown'
  let otherNote: string | undefined

  if (src === 'tokyo-akachan-flat') {
    // Standard requires nursing + diaper + formula hot water (or substitute).
    hotWater = 'yes'
    diaperStation = 'yes'
    nursingRoom = 'yes'
    otherFacilities = hasTag(tags, '電子レン') ? 'yes' : 'unknown'
  } else if (src === 'yokohama-kosodate-kyoten') {
    nursingRoom = 'yes'
    diaperStation = hasTag(tags, 'おむつ') ? 'yes' : 'unknown'
    hotWater = 'unknown'
    otherFacilities = 'unknown'
  } else if (src.startsWith('osm')) {
    nursingRoom = 'yes'
    hotWater = hasTag(tags, 'お湯', '給湯') ? 'yes' : 'unknown'
    diaperStation = hasTag(tags, 'おむつ') ? 'yes' : 'unknown'
    otherFacilities = hasTag(tags, '電子レン') ? 'yes' : 'unknown'
  } else {
    if (hasTag(tags, 'お湯', '給湯', '調乳')) hotWater = 'yes'
    else if (cat === 'hot_water' || cat === 'both') hotWater = 'yes'
    else if (cat === 'nursing_room' && src.startsWith('kanagawa')) hotWater = 'no'

    if (hasTag(tags, '授乳')) nursingRoom = 'yes'
    else if (cat === 'nursing_room' || cat === 'both') nursingRoom = 'yes'
    else if (cat === 'hot_water' && src.startsWith('kanagawa')) nursingRoom = 'no'

    if (hasTag(tags, 'おむつ')) diaperStation = 'yes'
    else if (src.startsWith('official')) diaperStation = 'yes'
    else if (src.startsWith('kanagawa') && !hasTag(tags, 'おむつ')) diaperStation = 'no'

    if (hasTag(tags, '電子レン')) {
      otherFacilities = 'yes'
      otherNote = '電子レンジ'
    } else if (src.startsWith('official') && !hasTag(tags, '電子レン')) {
      otherFacilities = 'unknown'
    }
  }

  if (hasTag(tags, '電子レン')) {
    otherFacilities = 'yes'
    otherNote = otherNote ?? '電子レンジ'
  }

  return { hotWater, diaperStation, nursingRoom, otherFacilities, otherNote }
}

export function resolveAmenityFlags(spot: Spot): AmenityFlags {
  return spot.amenityFlags ?? deriveAmenityFlags(spot)
}
