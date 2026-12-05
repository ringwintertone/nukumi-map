import { lazy, Suspense, useCallback, useMemo, useState } from 'react'
import { CategoryTabs } from './components/CategoryTabs'
import { Landing } from './components/Landing'
import { LocationBar } from './components/LocationBar'
import { SpotList } from './components/SpotList'
import {
  type CategoryFilter,
  useNearbySpots,
} from './hooks/useNearbySpots'
import {
  AREA_PRESETS,
  locateUser,
  type LocationSource,
  TOKYO_CENTER,
} from './services/geo'
import type { GeoPoint } from './types/poi'

const MapView = lazy(() =>
  import('./components/MapView').then((m) => ({ default: m.MapView })),
)

type Phase = 'landing' | 'finder'

function sourceMessage(source: LocationSource, error?: string): string {
  if (source === 'gps') return '現在地付近'
  if (source === 'manual') return '選択したエリア'
  return error ? `${error} → 東京駅周辺` : '東京駅周辺（フォールバック）'
}

export default function App() {
  const [phase, setPhase] = useState<Phase>('landing')
  const [center, setCenter] = useState<GeoPoint | null>(null)
  const [source, setSource] = useState<LocationSource>('fallback')
  const [locationLabel, setLocationLabel] = useState('東京駅周辺')
  const [locating, setLocating] = useState(false)
  const [category, setCategory] = useState<CategoryFilter>('all')
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const { spots, loading, error } = useNearbySpots(center, category, query)

  const startSearch = useCallback(async () => {
    setLocating(true)
    const result = await locateUser()
    setCenter(result.point)
    setSource(result.source)
    setLocationLabel(sourceMessage(result.source, result.error))
    setLocating(false)
    setPhase('finder')
  }, [])

  const relocate = useCallback(async () => {
    setLocating(true)
    const result = await locateUser()
    setCenter(result.point)
    setSource(result.source)
    setLocationLabel(sourceMessage(result.source, result.error))
    setSelectedId(null)
    setLocating(false)
  }, [])

  const selectArea = useCallback((id: string) => {
    const area = AREA_PRESETS.find((a) => a.id === id)
    if (!area) return
    setCenter(area.point)
    setSource('manual')
    setLocationLabel(`${area.label}付近`)
    setSelectedId(null)
  }, [])

  const mapCenter = useMemo(() => center ?? TOKYO_CENTER, [center])

  if (phase === 'landing') {
    return <Landing onStart={startSearch} locating={locating} />
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="app-header__brand">
          <button
            type="button"
            className="app-header__home"
            onClick={() => setPhase('landing')}
            aria-label="トップに戻る"
          >
            ぬくみマップ
          </button>
          <span className="app-header__tag">サンプルデータ</span>
        </div>
        <CategoryTabs value={category} onChange={setCategory} />
        <LocationBar
          query={query}
          onQueryChange={setQuery}
          source={source}
          locationLabel={locationLabel}
          onRelocate={relocate}
          onSelectArea={selectArea}
          locating={locating}
        />
      </header>

      <main className="app-main">
        <Suspense
          fallback={<div className="map-shell map-shell--loading">地図を読み込み中…</div>}
        >
          <MapView
            center={mapCenter}
            spots={spots}
            selectedId={selectedId}
            onSelect={setSelectedId}
          />
        </Suspense>
        <SpotList
          spots={spots}
          loading={loading}
          error={error}
          selectedId={selectedId}
          onSelect={setSelectedId}
        />
      </main>
    </div>
  )
}
