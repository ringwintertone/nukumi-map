import type { SpotWithDistance } from '../types/poi'
import { SpotCard } from './SpotCard'

interface Props {
  spots: SpotWithDistance[]
  loading: boolean
  error: string | null
  selectedId: string | null
  onSelect: (id: string) => void
}

export function SpotList({
  spots,
  loading,
  error,
  selectedId,
  onSelect,
}: Props) {
  return (
    <section className="spot-list" aria-label="近くのスポット一覧">
      <header className="spot-list__header">
        <h2 className="spot-list__title">近くのスポット</h2>
        <p className="spot-list__count">
          {loading ? '検索中…' : `${spots.length} 件`}
        </p>
      </header>

      {error && <p className="spot-list__error">{error}</p>}

      {loading && spots.length === 0 && (
        <div className="spot-list__skeleton" aria-hidden>
          <div className="skel" />
          <div className="skel" />
          <div className="skel" />
        </div>
      )}

      {!loading && spots.length === 0 && !error && (
        <p className="spot-list__empty">
          このあたりに該当するサンプルスポットがありません。エリアを変えてみてください。
        </p>
      )}

      <div className="spot-list__items">
        {spots.map((spot) => (
          <SpotCard
            key={spot.id}
            spot={spot}
            selected={spot.id === selectedId}
            onSelect={() => onSelect(spot.id)}
          />
        ))}
      </div>
    </section>
  )
}
