import tokyoYokohamaPois from '../data/tokyoYokohamaPois.json'
import { SAMPLE_SPOTS } from '../data/samplePois'
import type {
  NearbySearchParams,
  PoiProvider,
  Spot,
  SpotCategory,
  SpotWithDistance,
} from '../types/poi'
import { distanceMeters } from './geo'

const DEFAULT_RADIUS_M = 5000

/** Bundled real POIs (Tokyo 23 wards + Yokohama). */
export const REAL_SPOTS: Spot[] = tokyoYokohamaPois as Spot[]

function matchesCategory(
  spotCategory: SpotCategory,
  filter: NearbySearchParams['category'],
): boolean {
  if (!filter || filter === 'all') return true
  if (spotCategory === 'both') return true
  return spotCategory === filter
}

function matchesQuery(spot: Spot, query?: string): boolean {
  if (!query?.trim()) return true
  const q = query.trim().toLowerCase()
  const hay = [spot.name, spot.address, spot.area, spot.notes, ...(spot.amenities ?? [])]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
  return hay.includes(q)
}

function filterNearby(
  spots: Spot[],
  params: NearbySearchParams,
): SpotWithDistance[] {
  const radius = params.radiusM ?? DEFAULT_RADIUS_M
  const results: SpotWithDistance[] = []

  for (const spot of spots) {
    if (!matchesCategory(spot.category, params.category)) continue
    if (!matchesQuery(spot, params.query)) continue
    const distanceM = distanceMeters(params.center, {
      lat: spot.lat,
      lng: spot.lng,
    })
    if (distanceM > radius) continue
    results.push({ ...spot, distanceM })
  }

  results.sort((a, b) => a.distanceM - b.distanceM)
  return results
}

/**
 * In-memory provider over a static Spot list.
 * Used for bundled open-data POIs (and the legacy sample set).
 */
export class StaticPoiProvider implements PoiProvider {
  private spots: Spot[]

  constructor(spots: Spot[]) {
    this.spots = spots
  }

  async searchNearby(params: NearbySearchParams): Promise<SpotWithDistance[]> {
    // Tiny delay so loading UI remains visible on fast devices
    await new Promise((r) => setTimeout(r, 80))
    return filterNearby(this.spots, params)
  }
}

/** @deprecated Prefer StaticPoiProvider(REAL_SPOTS). Kept for demos / tests. */
export class SamplePoiProvider extends StaticPoiProvider {
  constructor(spots: Spot[] = SAMPLE_SPOTS) {
    super(spots)
  }
}

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
] as const

const OVERPASS_CACHE_TTL_MS = 1000 * 60 * 60 * 6 // 6 hours
const OVERPASS_MIN_INTERVAL_MS = 5000

type OverpassCacheEntry = {
  fetchedAt: number
  spots: Spot[]
}

function overpassQuery(params: NearbySearchParams): string {
  const { lat, lng } = params.center
  const radius = Math.min(params.radiusM ?? DEFAULT_RADIUS_M, 15000)
  return `
[out:json][timeout:25];
(
  nwr["amenity"="nursing_room"](around:${radius},${lat},${lng});
  nwr["nursing_room"="yes"](around:${radius},${lat},${lng});
  nwr["baby_feeding"="yes"](around:${radius},${lat},${lng});
);
out center tags;
`.trim()
}

function mapOverpassElement(el: {
  type: string
  id: number
  lat?: number
  lon?: number
  center?: { lat: number; lon: number }
  tags?: Record<string, string>
}): Spot | null {
  const tags = el.tags ?? {}
  const lat = el.lat ?? el.center?.lat
  const lng = el.lon ?? el.center?.lon
  if (lat == null || lng == null) return null
  const name = tags.name || tags['name:ja'] || '授乳室（OSM）'
  if (name.includes('法律')) return null
  const address =
    tags['addr:full'] ||
    [tags['addr:province'], tags['addr:city'], tags['addr:suburb'], tags['addr:housenumber']]
      .filter(Boolean)
      .join(' ') ||
    '（住所未登録・OSM）'

  return {
    id: `osm-live-${el.type}-${el.id}`,
    name,
    category: 'nursing_room',
    lat,
    lng,
    address,
    area: tags['addr:city'] || tags['addr:suburb'],
    openStatus: 'unknown',
    hours: tags.opening_hours,
    notes: 'OpenStreetMap（ライブ取得）。設備は現地確認を。',
    amenities: ['授乳室'],
    amenityFlags: {
      hotWater: 'unknown',
      diaperStation: 'unknown',
      nursingRoom: 'yes',
      otherFacilities: 'unknown',
    },
    source: 'osm-overpass-live',
  }
}

/**
 * Live Overpass enricher with in-memory cache + static fallback.
 * Respects a minimum request interval; never throws to the UI.
 */
export class OverpassPoiProvider implements PoiProvider {
  private fallback: PoiProvider
  private cache = new Map<string, OverpassCacheEntry>()
  private lastFetchAt = 0

  constructor(fallback: PoiProvider = new StaticPoiProvider(REAL_SPOTS)) {
    this.fallback = fallback
  }

  private cacheKey(params: NearbySearchParams): string {
    const r = params.radiusM ?? DEFAULT_RADIUS_M
    return [
      params.center.lat.toFixed(3),
      params.center.lng.toFixed(3),
      Math.round(r / 500) * 500,
      params.category ?? 'all',
    ].join('|')
  }

  private async fetchOverpass(params: NearbySearchParams): Promise<Spot[]> {
    const now = Date.now()
    if (now - this.lastFetchAt < OVERPASS_MIN_INTERVAL_MS) {
      return []
    }

    const body = `data=${encodeURIComponent(overpassQuery(params))}`
    let lastError: unknown
    for (const endpoint of OVERPASS_ENDPOINTS) {
      try {
        this.lastFetchAt = Date.now()
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
            Accept: 'application/json',
          },
          body,
          signal: AbortSignal.timeout(20000),
        })
        if (!res.ok) {
          lastError = new Error(`Overpass HTTP ${res.status}`)
          continue
        }
        const json = (await res.json()) as {
          elements?: Array<Parameters<typeof mapOverpassElement>[0]>
        }
        return (json.elements ?? [])
          .map(mapOverpassElement)
          .filter((s): s is Spot => s != null)
      } catch (err) {
        lastError = err
      }
    }
    if (lastError) {
      console.warn('[OverpassPoiProvider] fetch failed, using fallback', lastError)
    }
    return []
  }

  async searchNearby(params: NearbySearchParams): Promise<SpotWithDistance[]> {
    const fallbackResults = await this.fallback.searchNearby(params)
    const key = this.cacheKey(params)
    const cached = this.cache.get(key)
    const now = Date.now()

    let liveSpots: Spot[] = []
    if (cached && now - cached.fetchedAt < OVERPASS_CACHE_TTL_MS) {
      liveSpots = cached.spots
    } else {
      liveSpots = await this.fetchOverpass(params)
      if (liveSpots.length > 0) {
        this.cache.set(key, { fetchedAt: now, spots: liveSpots })
      } else if (cached) {
        liveSpots = cached.spots
      }
    }

    if (liveSpots.length === 0) return fallbackResults

    const byId = new Map<string, SpotWithDistance>()
    for (const s of fallbackResults) byId.set(s.id, s)

    for (const spot of filterNearby(liveSpots, params)) {
      // Prefer static record if roughly same place already present
      const nearDup = [...byId.values()].some(
        (existing) =>
          distanceMeters(existing, spot) < 40 &&
          (existing.name.includes(spot.name.slice(0, 6)) ||
            spot.name.includes(existing.name.slice(0, 6))),
      )
      if (nearDup) continue
      byId.set(spot.id, spot)
    }

    return [...byId.values()].sort((a, b) => a.distanceM - b.distanceM)
  }
}

/**
 * Default: static open-data POIs, optionally enriched by Overpass.
 * Swap with setPoiProvider() for partner APIs.
 */
let activeProvider: PoiProvider = new OverpassPoiProvider(
  new StaticPoiProvider(REAL_SPOTS),
)

export function setPoiProvider(provider: PoiProvider): void {
  activeProvider = provider
}

export function getPoiProvider(): PoiProvider {
  return activeProvider
}

export async function searchNearbySpots(
  params: NearbySearchParams,
): Promise<SpotWithDistance[]> {
  return getPoiProvider().searchNearby(params)
}
