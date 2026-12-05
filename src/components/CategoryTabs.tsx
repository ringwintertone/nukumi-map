import type { CategoryFilter } from '../hooks/useNearbySpots'

const TABS: { id: CategoryFilter; label: string; hint: string }[] = [
  { id: 'all', label: 'すべて', hint: 'お湯・授乳' },
  { id: 'hot_water', label: 'ミルク用のお湯', hint: '給湯スポット' },
  { id: 'nursing_room', label: '授乳室', hint: '授乳スペース' },
]

interface Props {
  value: CategoryFilter
  onChange: (v: CategoryFilter) => void
}

export function CategoryTabs({ value, onChange }: Props) {
  return (
    <div className="category-tabs" role="tablist" aria-label="スポットの種類">
      {TABS.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={value === tab.id}
          className={`category-tab${value === tab.id ? ' is-active' : ''}`}
          onClick={() => onChange(tab.id)}
        >
          <span className="category-tab__label">{tab.label}</span>
          <span className="category-tab__hint">{tab.hint}</span>
        </button>
      ))}
    </div>
  )
}
