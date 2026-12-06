import { formatFloor, type ActiveVenue } from '../services/floors'
import type { SpotWithDistance } from '../types/poi'

interface Props {
  venue: ActiveVenue
  userFloor: string | null
  onFloorChange: (floor: string | null) => void
  guided: SpotWithDistance | null
  onSelectGuided: (id: string) => void
  compact?: boolean
}

export function FloorGuide({
  venue,
  userFloor,
  onFloorChange,
  guided,
  onSelectGuided,
  compact,
}: Props) {
  const floors = venue.floors
  const floorUnknown = floors.length === 0

  return (
    <section
      className={`floor-guide${compact ? ' floor-guide--compact' : ''}`}
      aria-label="施設内の階ガイド"
    >
      <div className="floor-guide__head">
        <p className="floor-guide__venue">{venue.venueName}</p>
        {!compact && (
          <p className="floor-guide__hint">
            {floorUnknown
              ? 'この施設の階データはまだ揃っていません。近いスポットを距離順で案内します。'
              : 'いまいる階を選ぶと、同じ施設の近いスポットを優先します。'}
          </p>
        )}
      </div>

      {!floorUnknown && (
        <div className="floor-guide__chips" role="group" aria-label="いまいる階">
          {floors.map((f) => (
            <button
              key={f}
              type="button"
              className={`floor-chip${userFloor === f ? ' is-active' : ''}`}
              onClick={() => onFloorChange(f)}
              aria-pressed={userFloor === f}
            >
              {f}
            </button>
          ))}
          <button
            type="button"
            className={`floor-chip floor-chip--soft${userFloor === null ? ' is-active' : ''}`}
            onClick={() => onFloorChange(null)}
            aria-pressed={userFloor === null}
          >
            わからない
          </button>
        </div>
      )}

      {guided && (
        <button
          type="button"
          className="floor-guide__target"
          onClick={() => onSelectGuided(guided.id)}
        >
          <span className="floor-guide__target-label">いちばん近い案内</span>
          <span className="floor-guide__target-name">{guided.name}</span>
          <span className="floor-guide__target-meta">
            {guided.floorHint ?? formatFloor(guided.floor)}
            {guided.floor && userFloor && guided.floor !== userFloor
              ? ` · ${formatFloor(guided.floor)}へ`
              : ''}
          </span>
        </button>
      )}
    </section>
  )
}
