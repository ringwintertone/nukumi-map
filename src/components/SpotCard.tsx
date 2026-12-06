import {
  appleMapsDirectionsUrl,
  formatDistance,
  googleMapsDirectionsUrl,
} from '../services/geo'
import { formatFloor } from '../services/floors'
import type { SpotWithDistance } from '../types/poi'
import { AmenityMatrix } from './AmenityMatrix'

const CATEGORY_LABEL: Record<string, string> = {
  hot_water: 'ミルク用のお湯',
  nursing_room: '授乳室',
  both: 'お湯・授乳',
}

const STATUS_LABEL: Record<string, string> = {
  open: '営業中',
  closed: '閉店',
  unknown: '不明',
}

interface Props {
  spot: SpotWithDistance
  selected?: boolean
  onSelect?: () => void
}

export function SpotCard({ spot, selected, onSelect }: Props) {
  const googleUrl = googleMapsDirectionsUrl(
    { lat: spot.lat, lng: spot.lng },
    spot.name,
  )
  const appleUrl = appleMapsDirectionsUrl(
    { lat: spot.lat, lng: spot.lng },
    spot.name,
  )

  return (
    <article
      className={`spot-card${selected ? ' is-selected' : ''}`}
      onClick={onSelect}
      data-selected={selected ? 'true' : 'false'}
    >
      <div className="spot-card__top">
        <div className="spot-card__meta">
          <span className={`spot-pill spot-pill--${spot.category}`}>
            {CATEGORY_LABEL[spot.category]}
          </span>
          {spot.openStatus && spot.openStatus !== 'unknown' && (
            <span className={`spot-status spot-status--${spot.openStatus}`}>
              {STATUS_LABEL[spot.openStatus]}
            </span>
          )}
          {spot.floor && (
            <span className="spot-floor-badge">{formatFloor(spot.floor)}</span>
          )}
          {spot.floorHint && (
            <span className="spot-floor-hint">{spot.floorHint}</span>
          )}
        </div>
        <span className="spot-card__distance">{formatDistance(spot.distanceM)}</span>
      </div>

      <h3 className="spot-card__name">{spot.name}</h3>
      <p className="spot-card__address">{spot.address}</p>
      {(spot.venueName || spot.floor) && (
        <p className="spot-card__venue">
          {spot.venueName ? `施設：${spot.venueName}` : null}
          {spot.venueName && spot.floor ? ' · ' : null}
          {spot.floor ? `階：${formatFloor(spot.floor)}` : null}
        </p>
      )}

      {spot.hours && <p className="spot-card__hours">時間：{spot.hours}</p>}
      {spot.notes && <p className="spot-card__notes">{spot.notes}</p>}

      <AmenityMatrix spot={spot} compact />

      <div className="spot-card__actions">
        <a
          className="dir-btn dir-btn--google"
          href={googleUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
        >
          Google Maps
        </a>
        <a
          className="dir-btn dir-btn--apple"
          href={appleUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
        >
          Apple Maps
        </a>
      </div>
    </article>
  )
}
