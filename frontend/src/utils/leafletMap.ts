import L from 'leaflet'
import { BENGUERIR_CENTER } from './geocode'

const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'

/** Shared base map: OpenStreetMap tiles, themed by CSS, zoom buttons only. */
export function createBaseMap(container: HTMLElement, options: L.MapOptions = {}) {
  const map = L.map(container, {
    center: BENGUERIR_CENTER,
    zoom: 14,
    zoomControl: false,
    attributionControl: true,
    ...options,
  })
  L.tileLayer(TILE_URL, { maxZoom: 19, attribution: ATTRIBUTION }).addTo(map)
  L.control.zoom({ position: 'bottomright' }).addTo(map)
  map.attributionControl.setPrefix(false)
  // The container can still be animating in or resizing (sidebar, theme,
  // view switch); keep the tile grid in step with its real size.
  const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }))
  observer.observe(container)
  map.on('unload', () => observer.disconnect())
  return map
}

