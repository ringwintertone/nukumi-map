import { AREA_PRESETS } from '../services/geo'
import type { LocationSource } from '../services/geo'

interface Props {
  query: string
  onQueryChange: (q: string) => void
  source: LocationSource
  locationLabel: string
  onRelocate: () => void
  onSelectArea: (id: string) => void
  locating: boolean
}

export function LocationBar({
  query,
  onQueryChange,
  source,
  locationLabel,
  onRelocate,
  onSelectArea,
  locating,
}: Props) {
  return (
    <div className="location-bar">
      <div className="location-bar__status">
        <span className={`loc-dot loc-dot--${source}`} aria-hidden />
        <span className="location-bar__label">
          {locating ? '位置を取得中…' : locationLabel}
        </span>
        <button
          type="button"
          className="location-bar__gps"
          onClick={onRelocate}
          disabled={locating}
        >
          現在地
        </button>
      </div>

      <label className="location-bar__search">
        <span className="sr-only">スポットを検索</span>
        <input
          type="search"
          placeholder="名前・エリアで検索"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          enterKeyHint="search"
        />
      </label>

      <div className="area-chips" role="list" aria-label="エリアを選ぶ">
        {AREA_PRESETS.map((area) => (
          <button
            key={area.id}
            type="button"
            className="area-chip"
            onClick={() => onSelectArea(area.id)}
          >
            {area.label}
          </button>
        ))}
      </div>
    </div>
  )
}
