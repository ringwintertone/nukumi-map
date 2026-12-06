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
  onClose: () => void
}

export function SpotDetail({ spot, onClose }: Props) {
  const googleUrl = googleMapsDirectionsUrl(
    { lat: spot.lat, lng: spot.lng },
    spot.name,
  )
  const appleUrl = appleMapsDirectionsUrl(
    { lat: spot.lat, lng: spot.lng },
    spot.name,
  )

  return (
    <aside className="spot-detail" aria-label="スポット詳細">
      <div className="spot-detail__toolbar">
        <button type="button" className="spot-detail__back" onClick={onClose}>
          ← 一覧へ
        </button>
        <span className="spot-detail__distance">
          {formatDistance(spot.distanceM)}
        </span>
      </div>

      <div className="spot-detail__meta">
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

      <h2 className="spot-detail__name">{spot.name}</h2>
      <p className="spot-detail__address">{spot.address}</p>
      {(spot.venueName || spot.floor) && (
        <p className="spot-detail__venue">
          {spot.venueName ? `施設：${spot.venueName}` : null}
          {spot.venueName && spot.floor ? ' · ' : null}
          {spot.floor ? `階：${formatFloor(spot.floor)}` : '階：不明'}
        </p>
      )}
      {spot.hours && <p className="spot-detail__hours">時間：{spot.hours}</p>}
      {spot.notes && <p className="spot-detail__notes">{spot.notes}</p>}

      <h3 className="spot-detail__section">設備</h3>
      <AmenityMatrix spot={spot} />
      <p className="spot-detail__legend">
        ○ あり · × なし · ？ データ上は不明（推測していません）
      </p>

      <div className="spot-card__actions">
        <a
          className="dir-btn dir-btn--google"
          href={googleUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          Google Maps
        </a>
        <a
          className="dir-btn dir-btn--apple"
          href={appleUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          Apple Maps
        </a>
      </div>
    </aside>
  )
}
