import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { CategoryTabs } from './components/CategoryTabs'
import { FloorGuide } from './components/FloorGuide'
import { Landing } from './components/Landing'
import { LocationBar } from './components/LocationBar'
import { SpotDetail } from './components/SpotDetail'
import { SpotList } from './components/SpotList'
import {
  type CategoryFilter,
  useNearbySpots,
} from './hooks/useNearbySpots'
import { useScrollCollapse } from './hooks/useScrollCollapse'
import {
  findActiveVenue,
  nearestInVenue,
  rankSpotsForFloor,
} from './services/floors'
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
  const [floorByVenue, setFloorByVenue] = useState<Record<string, string | null>>(
    {},
  )
  const [detailOpen, setDetailOpen] = useState(false)
  const sidePaneRef = useRef<HTMLDivElement>(null)
  const { collapsed: searchCollapsed, expand: expandSearch, toggle: toggleSearch } =
    useScrollCollapse(sidePaneRef, phase === 'finder')

  const { spots, loading, error } = useNearbySpots(center, category, query)

  const mapCenter = useMemo(() => center ?? TOKYO_CENTER, [center])

  const activeVenue = useMemo(() => findActiveVenue(spots), [spots])

  const userFloor =
    activeVenue != null ? (floorByVenue[activeVenue.venueId] ?? null) : null

  const setUserFloor = useCallback(
    (floor: string | null) => {
      if (!activeVenue) return
      setFloorByVenue((prev) => ({ ...prev, [activeVenue.venueId]: floor }))
    },
    [activeVenue],
  )

  const rankedSpots = useMemo(
    () =>
      rankSpotsForFloor(spots, {
        venueId: activeVenue?.venueId ?? null,
        userFloor,
      }),
    [spots, activeVenue?.venueId, userFloor],
  )

  const guided = useMemo(
    () =>
      activeVenue
        ? nearestInVenue(rankedSpots, activeVenue.venueId)
        : null,
    [activeVenue, rankedSpots],
  )

  const selectedSpot = useMemo(
    () => rankedSpots.find((s) => s.id === selectedId) ?? null,
    [rankedSpots, selectedId],
  )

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
    setDetailOpen(false)
    setLocating(false)
  }, [])

  const selectArea = useCallback((id: string) => {
    const area = AREA_PRESETS.find((a) => a.id === id)
    if (!area) return
    setCenter(area.point)
    setSource('manual')
    setLocationLabel(`${area.label}付近`)
    setSelectedId(null)
    setDetailOpen(false)
  }, [])

  const selectSpot = useCallback((id: string) => {
    setSelectedId(id)
    setDetailOpen(true)
  }, [])

  const closeDetail = useCallback(() => {
    setDetailOpen(false)
  }, [])

  const showDetail = Boolean(detailOpen && selectedSpot)
  const layoutTick = (searchCollapsed ? 1 : 0) + (showDetail ? 2 : 0)

  useEffect(() => {
    if (!showDetail) return
    const pane = sidePaneRef.current
    if (pane) pane.scrollTop = 0
  }, [showDetail, selectedId])

  if (phase === 'landing') {
    return <Landing onStart={startSearch} locating={locating} />
  }

  return (
    <div
      className={`app${searchCollapsed ? ' app--search-collapsed' : ''}${
        showDetail ? ' app--detail' : ''
      }`}
    >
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
          <span className="app-header__tag">公開データ</span>
          <button
            type="button"
            className="app-header__search-toggle"
            onClick={toggleSearch}
            aria-expanded={!searchCollapsed}
            aria-controls="search-controls"
          >
            {searchCollapsed ? '検索を表示' : '検索をしまう'}
          </button>
        </div>
        <div
          id="search-controls"
          className={`app-header__controls${searchCollapsed ? ' is-collapsed' : ''}`}
          hidden={searchCollapsed}
        >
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
        </div>
        {searchCollapsed && (
          <button
            type="button"
            className="app-header__collapsed-hint"
            onClick={expandSearch}
          >
            ↑ 上にスクロール、またはタップで検索を再表示
          </button>
        )}
      </header>

      <main className="app-main">
        <div className="map-pane">
          <Suspense
            fallback={
              <div className="map-shell map-shell--loading">地図を読み込み中…</div>
            }
          >
            <MapView
              center={mapCenter}
              spots={rankedSpots}
              selectedId={selectedId}
              onSelect={selectSpot}
              layoutTick={layoutTick}
            />
          </Suspense>
        </div>

        <div className="side-pane" ref={sidePaneRef}>
          {activeVenue && (
            <FloorGuide
              venue={activeVenue}
              userFloor={userFloor}
              onFloorChange={setUserFloor}
              guided={showDetail ? null : guided}
              onSelectGuided={selectSpot}
              compact={showDetail}
            />
          )}

          {showDetail && selectedSpot ? (
            <SpotDetail spot={selectedSpot} onClose={closeDetail} />
          ) : (
            <SpotList
              spots={rankedSpots}
              loading={loading}
              error={error}
              selectedId={selectedId}
              onSelect={selectSpot}
            />
          )}
        </div>
      </main>
    </div>
  )
}
