import L from 'leaflet'
import { BENGUERIR_CENTER } from './geocode'

const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'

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
  const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }))
  observer.observe(container)
  map.on('unload', () => observer.disconnect())
  return map
}

