/** Spot categories parents search for */
export type SpotCategory = 'hot_water' | 'nursing_room' | 'both'

export type OpenStatus = 'open' | 'closed' | 'unknown'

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
  amenities?: string[]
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
}

/**
 * Pluggable POI provider. Swap SamplePoiProvider for a real API later
 * (e.g. OpenStreetMap Overpass, municipal open data, partner APIs).
 */
export interface PoiProvider {
  searchNearby(params: NearbySearchParams): Promise<SpotWithDistance[]>
}
