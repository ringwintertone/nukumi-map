import L from 'leaflet'
import { useEffect, useMemo } from 'react'
import {
  CircleMarker,
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
} from 'react-leaflet'
import { formatDistance } from '../services/geo'
import type { GeoPoint, SpotWithDistance } from '../types/poi'
import 'leaflet/dist/leaflet.css'

function categoryClass(category: string): string {
  if (category === 'hot_water') return 'marker-hot'
  if (category === 'nursing_room') return 'marker-nurse'
  return 'marker-both'
}

function makeIcon(category: string, selected: boolean) {
  const cls = categoryClass(category)
  return L.divIcon({
    className: '',
    html: `<div class="map-pin ${cls}${selected ? ' is-selected' : ''}"><span></span></div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
  })
}

function MapController({
  center,
  selected,
}: {
  center: GeoPoint
  selected: SpotWithDistance | null
}) {
  const map = useMap()

  useEffect(() => {
    map.setView([center.lat, center.lng], map.getZoom(), { animate: true })
  }, [center.lat, center.lng, map])

  useEffect(() => {
    if (selected) {
      map.flyTo([selected.lat, selected.lng], Math.max(map.getZoom(), 15), {
        duration: 0.6,
      })
    }
  }, [selected?.id, map])

  return null
}

interface Props {
  center: GeoPoint
  spots: SpotWithDistance[]
  selectedId: string | null
  onSelect: (id: string) => void
}

export function MapView({ center, spots, selectedId, onSelect }: Props) {
  const selected = useMemo(
    () => spots.find((s) => s.id === selectedId) ?? null,
    [spots, selectedId],
  )

  return (
    <div className="map-shell">
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={14}
        className="map-canvas"
        scrollWheelZoom
        zoomControl={false}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a>'
          url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
        />
        <MapController center={center} selected={selected} />

        <CircleMarker
          center={[center.lat, center.lng]}
          radius={10}
          pathOptions={{
            color: '#1a6b5c',
            fillColor: '#3d9b88',
            fillOpacity: 0.35,
            weight: 2,
          }}
        >
          <Popup>現在地（または選択中のエリア）</Popup>
        </CircleMarker>

        {spots.map((spot) => (
          <Marker
            key={spot.id}
            position={[spot.lat, spot.lng]}
            icon={makeIcon(spot.category, spot.id === selectedId)}
            eventHandlers={{
              click: () => onSelect(spot.id),
            }}
          >
            <Popup>
              <strong>{spot.name}</strong>
              <br />
              {formatDistance(spot.distanceM)}
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  )
}
