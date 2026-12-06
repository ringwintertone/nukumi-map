import type { Spot, SpotWithDistance } from '../types/poi'

/** How close (m) to a venue pin counts as “inside” for floor UX */
export const VENUE_INSIDE_M = 120

export interface ActiveVenue {
  venueId: string
  venueName: string
  floors: string[]
  /** Spots belonging to this venue (nearby search results) */
  spots: SpotWithDistance[]
  distanceM: number
}

/** Parse floor labels like 6階 / 6F / B2F / 地下2階 → normalized "6F" / "B2" */
export function parseFloorLabel(text: string): string | null {
  if (!text) return null
  const b1 = text.match(/(?:^|[^\w])B\s*([0-9０-９]+)F?/i)
  if (b1) return `B${zenToHan(b1[1])}`
  const b2 = text.match(/地下\s*([0-9０-９]+)\s*階?/)
  if (b2) return `B${zenToHan(b2[1])}`
  const f1 = text.match(/([0-9０-９]+)\s*階/)
  if (f1) return `${zenToHan(f1[1])}F`
  const f2 = text.match(/(?:^|[^\wA-Za-z])([0-9０-９]+)\s*F\b/i)
  if (f2) return `${zenToHan(f2[1])}F`
  return null
}

function zenToHan(s: string): string {
  return s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
}

/** Numeric rank for floor delta (B2=-2, 1F=1, …). null if unparsable. */
export function floorRank(floor: string | null | undefined): number | null {
  if (!floor) return null
  const b = floor.match(/^B(\d+)$/i)
  if (b) return -Number(b[1])
  const f = floor.match(/^(\d+)F$/i)
  if (f) return Number(f[1])
  return null
}

export function floorDelta(
  from: string | null | undefined,
  to: string | null | undefined,
): number | null {
  const a = floorRank(from)
  const b = floorRank(to)
  if (a == null || b == null) return null
  return Math.abs(a - b)
}

export function formatFloor(floor: string | null | undefined): string {
  if (!floor) return '階不明'
  return floor
}

/**
 * Pick the nearest multi-floor commercial venue the user is “in”.
 */
export function findActiveVenue(
  spots: SpotWithDistance[],
): ActiveVenue | null {
  const byVenue = new Map<string, SpotWithDistance[]>()
  for (const s of spots) {
    if (!s.venueId) continue
    const list = byVenue.get(s.venueId) ?? []
    list.push(s)
    byVenue.set(s.venueId, list)
  }

  let best: ActiveVenue | null = null

  for (const [venueId, members] of byVenue) {
    const nearest = members.reduce((a, b) =>
      a.distanceM <= b.distanceM ? a : b,
    )
    if (nearest.distanceM > VENUE_INSIDE_M) continue

    const floors = [
      ...new Set(
        [
          ...(nearest.venueFloors ?? []),
          ...members.map((m) => m.floor).filter((f): f is string => !!f),
        ].filter(Boolean),
      ),
    ].sort(compareFloors)

    // Only show floor UX when venue has floor metadata or multiple members
    const hasFloorMeta = floors.length > 0 || members.some((m) => m.floor)
    if (!hasFloorMeta && members.length < 2) continue

    const venueName =
      nearest.venueName || nearest.name.replace(/\s+\S*(階|F|ベビールーム|授乳).*$/u, '') || nearest.name

    const candidate: ActiveVenue = {
      venueId,
      venueName,
      floors,
      spots: members,
      distanceM: nearest.distanceM,
    }
    if (!best || candidate.distanceM < best.distanceM) best = candidate
  }

  return best
}

function compareFloors(a: string, b: string): number {
  const ra = floorRank(a) ?? 999
  const rb = floorRank(b) ?? 999
  return ra - rb
}

/**
 * Prefer same venue → fewer floor hops → shorter walking distance.
 * When userFloor is null ("わからない"), keep distance order but still
 * prefer same-venue spots first.
 */
export function rankSpotsForFloor(
  spots: SpotWithDistance[],
  opts: {
    venueId: string | null
    userFloor: string | null
  },
): SpotWithDistance[] {
  const { venueId, userFloor } = opts
  if (!venueId) return spots

  return [...spots]
    .map((s) => {
      const sameVenue = s.venueId === venueId
      const delta = sameVenue ? floorDelta(userFloor, s.floor) : null
      let floorHint: string | undefined
      if (sameVenue && userFloor && s.floor) {
        if (delta === 0) floorHint = 'いまの階'
        else if (delta != null) floorHint = `${delta}階差`
        else floorHint = formatFloor(s.floor)
      } else if (sameVenue && !s.floor) {
        floorHint = '階不明'
      } else if (sameVenue) {
        floorHint = '同じ施設'
      }
      return { ...s, floorHint }
    })
    .sort((a, b) => {
      const aSame = a.venueId === venueId ? 0 : 1
      const bSame = b.venueId === venueId ? 0 : 1
      if (aSame !== bSame) return aSame - bSame

      if (userFloor) {
        const da = a.venueId === venueId ? floorDelta(userFloor, a.floor) : null
        const db = b.venueId === venueId ? floorDelta(userFloor, b.floor) : null
        const va = da == null ? 50 : da
        const vb = db == null ? 50 : db
        if (va !== vb) return va - vb
      }

      return a.distanceM - b.distanceM
    })
}

/** Best guidance target inside the active venue (or null). */
export function nearestInVenue(
  ranked: SpotWithDistance[],
  venueId: string,
): SpotWithDistance | null {
  return ranked.find((s) => s.venueId === venueId) ?? null
}

export function spotHasVenueMeta(spot: Spot): boolean {
  return Boolean(spot.venueId || spot.floor)
}
