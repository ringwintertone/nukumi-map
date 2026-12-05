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

/**
 * In-memory sample provider. Swap for Overpass / municipal open data / partner API.
 */
export class SamplePoiProvider implements PoiProvider {
  private spots: Spot[]

  constructor(spots: Spot[] = SAMPLE_SPOTS) {
    this.spots = spots
  }

  async searchNearby(params: NearbySearchParams): Promise<SpotWithDistance[]> {
    // Simulate network latency so UI loading states are realistic
    await new Promise((r) => setTimeout(r, 180))

    const radius = params.radiusM ?? DEFAULT_RADIUS_M
    const results: SpotWithDistance[] = []

    for (const spot of this.spots) {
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
}

/** Active provider — change this one line when plugging in a real API */
let activeProvider: PoiProvider = new SamplePoiProvider()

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
