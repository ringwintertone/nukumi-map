import { useEffect, useState } from 'react'
import { searchNearbySpots } from '../services/poiService'
import type { GeoPoint, SpotWithDistance } from '../types/poi'

export type CategoryFilter = 'all' | 'hot_water' | 'nursing_room'

export function useNearbySpots(
  center: GeoPoint | null,
  category: CategoryFilter,
  query: string,
) {
  const [spots, setSpots] = useState<SpotWithDistance[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!center) {
      setSpots([])
      return
    }

    let cancelled = false
    setLoading(true)
    setError(null)

    searchNearbySpots({
      center,
      category,
      query,
      radiusM: 8000,
    })
      .then((results) => {
        if (!cancelled) setSpots(results)
      })
      .catch(() => {
        if (!cancelled) setError('スポットの取得に失敗しました')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [center?.lat, center?.lng, category, query])

  return { spots, loading, error }
}
