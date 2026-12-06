import type { GeoPoint } from '../types/poi'

/** Tokyo Station area — default when geolocation is denied or unavailable */
export const TOKYO_CENTER: GeoPoint = {
  lat: 35.681236,
  lng: 139.767125,
}

export const AREA_PRESETS: { id: string; label: string; point: GeoPoint }[] = [
  { id: 'tokyo', label: '東京駅', point: TOKYO_CENTER },
  { id: 'shibuya', label: '渋谷', point: { lat: 35.6585, lng: 139.7021 } },
  { id: 'shinjuku', label: '新宿', point: { lat: 35.6902, lng: 139.7005 } },
  { id: 'ikebukuro', label: '池袋', point: { lat: 35.7295, lng: 139.7101 } },
  { id: 'roppongi', label: '六本木', point: { lat: 35.6605, lng: 139.7292 } },
  { id: 'ueno', label: '上野', point: { lat: 35.7156, lng: 139.7745 } },
  { id: 'odaiba', label: 'お台場', point: { lat: 35.6273, lng: 139.7745 } },
  { id: 'skytree', label: 'スカイツリー', point: { lat: 35.7101, lng: 139.8107 } },
  { id: 'yokohama', label: '横浜駅', point: { lat: 35.4657, lng: 139.622 } },
  { id: 'minatomirai', label: 'みなとみらい', point: { lat: 35.4575, lng: 139.632 } },
]

/** Haversine distance in meters */
export function distanceMeters(a: GeoPoint, b: GeoPoint): number {
  const R = 6371000
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`
  return `${(meters / 1000).toFixed(1)} km`
}

/**
 * Google Maps walking directions to an exact lat/lng.
 * Always use coordinates for `destination` — embedding `name@lat,lng` breaks resolution.
 * `label` is unused for the URL but kept so call sites can stay readable.
 */
export function googleMapsDirectionsUrl(dest: GeoPoint, _label?: string): string {
  // Build manually so destination keeps a literal comma (URLSearchParams encodes it as %2C).
  const destination = `${dest.lat},${dest.lng}`
  return `https://www.google.com/maps/dir/?api=1&destination=${destination}&travelmode=walking`
}

/** Apple Maps walking directions pinned to lat/lng (optional name as `q`). */
export function appleMapsDirectionsUrl(dest: GeoPoint, label?: string): string {
  const params = new URLSearchParams({
    daddr: `${dest.lat},${dest.lng}`,
    ll: `${dest.lat},${dest.lng}`,
    dirflg: 'w',
  })
  if (label?.trim()) {
    params.set('q', label.trim())
  }
  return `https://maps.apple.com/?${params.toString()}`
}

/**
 * Google Maps search deep-link.
 * Prefer coordinates; when a label is present, use `name@lat,lng` (search API, not dir).
 */
export function googleMapsPlaceUrl(dest: GeoPoint, label?: string): string {
  const query = label?.trim()
    ? `${label.trim()} @${dest.lat},${dest.lng}`
    : `${dest.lat},${dest.lng}`
  const params = new URLSearchParams({
    api: '1',
    query,
  })
  return `https://www.google.com/maps/search/?${params.toString()}`
}

export type LocationSource = 'gps' | 'fallback' | 'manual'

export interface LocateResult {
  point: GeoPoint
  source: LocationSource
  error?: string
}

export function locateUser(): Promise<LocateResult> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve({
        point: TOKYO_CENTER,
        source: 'fallback',
        error: 'この端末では位置情報が使えません',
      })
      return
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          point: {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          },
          source: 'gps',
        })
      },
      (err) => {
        const msg =
          err.code === err.PERMISSION_DENIED
            ? '位置情報の許可がありません'
            : '位置情報を取得できませんでした'
        resolve({
          point: TOKYO_CENTER,
          source: 'fallback',
          error: msg,
        })
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    )
  })
}
