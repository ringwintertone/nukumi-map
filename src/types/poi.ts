/** Spot categories parents search for */
export type SpotCategory = 'hot_water' | 'nursing_room' | 'both'

export type OpenStatus = 'open' | 'closed' | 'unknown'

/** Known / absent / not stated in open data */
export type AmenityAvailability = 'yes' | 'no' | 'unknown'

/**
 * Structured amenity availability for detail UI (○ / × / ？).
 * Prefer deriving from open-data fields; never invent ○.
 */
export interface AmenityFlags {
  /** 調乳用のお湯 */
  hotWater: AmenityAvailability
  /** おむつ替え台 */
  diaperStation: AmenityAvailability
  /** 授乳室 */
  nursingRoom: AmenityAvailability
  /**
   * Legacy optional fields kept for older enriched JSON.
   * Not shown in the ○/× UI (調乳用のお湯 / おむつ替え台 / 授乳室 only).
   */
  otherFacilities?: AmenityAvailability
  otherNote?: string
}

export interface Spot {
  id: string
  name: string
  category: SpotCategory
  lat: number
  lng: number
  address: string
  /** Prefecture / city label for search */
  area?: string
  openStatus?: OpenStatus
  /** Free-text hours, e.g. "10:00–21:00" */
  hours?: string
  notes?: string
  /** Legacy free-text tags — also used for search */
  amenities?: string[]
  /** Structured ○/×/？ flags for detail UI */
  amenityFlags?: AmenityFlags
  /**
   * Floor label when known (e.g. "6F", "B2").
   * null/undefined = unknown — UI must not invent a floor.
   */
  floor?: string | null
  /** Groups multi-floor commercial / station complexes */
  venueId?: string | null
  venueName?: string | null
  /** Floors in this venue that have known baby rooms (when known) */
  venueFloors?: string[] | null
  /** Origin of this record — sample | osm | partner-api | ... */
  source: string
}

export interface GeoPoint {
  lat: number
  lng: number
}

export interface NearbySearchParams {
  center: GeoPoint
  /** Search radius in meters */
  radiusM?: number
  /** Filter: hot_water, nursing_room, or both (all) */
  category?: 'hot_water' | 'nursing_room' | 'all'
  query?: string
}

export interface SpotWithDistance extends Spot {
  distanceM: number
  /** Ranking hint when floor-aware sort is active */
  floorHint?: string
}

/**
 * Pluggable POI provider. Default is OverpassPoiProvider over bundled
 * Tokyo 23 / Yokohama open-data spots; swap via setPoiProvider().
 */
export interface PoiProvider {
  searchNearby(params: NearbySearchParams): Promise<SpotWithDistance[]>
}
