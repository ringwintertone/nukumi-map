import {
  AMENITY_ROWS,
  markLabel,
  markSymbol,
  resolveAmenityFlags,
} from '../services/amenities'
import type { Spot } from '../types/poi'

interface Props {
  spot: Spot
  compact?: boolean
}

export function AmenityMatrix({ spot, compact }: Props) {
  const flags = resolveAmenityFlags(spot)

  return (
    <ul
      className={`amenity-matrix${compact ? ' amenity-matrix--compact' : ''}`}
      aria-label="設備の有無"
    >
      {AMENITY_ROWS.map((row) => {
        const value = flags[row.key]
        const note =
          row.key === 'otherFacilities' && flags.otherNote
            ? `（${flags.otherNote}）`
            : ''
        return (
          <li
            key={row.key}
            className={`amenity-matrix__row amenity-matrix__row--${value}`}
          >
            <span
              className="amenity-matrix__mark"
              aria-label={markLabel(value)}
            >
              {markSymbol(value)}
            </span>
            <span className="amenity-matrix__label">
              {row.label}
              {note}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
