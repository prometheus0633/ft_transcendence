// Turns a listing's free-text address into a map position and a short
// "near <street>, <neighbourhood>" label, using OpenStreetMap's Nominatim.
//
// Listings only store text, so this runs in the browser. Results are cached
// per address and language (localStorage, 30 days) and requests are spaced at
// least 1.1 s apart, as the Nominatim usage policy asks.

import { getLanguage } from '../i18n'

export const BENGUERIR_CENTER: [number, number] = [32.2385, -7.9536]
// west, north, east, south — search stays inside Benguerir and its outskirts.
const VIEWBOX = '-8.02,32.29,-7.89,32.20'
const ENDPOINT = 'https://nominatim.openstreetmap.org'
const CACHE_KEY = 'rent_geocode_v2'
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000
const GAP_MS = 1100

export type Place = {
  lat: number
  lon: number
  /** Nearest street, if OpenStreetMap knows one. */
  street: string | null
  /** Neighbourhood, district or quarter ("Hay …"). */
  area: string | null
  /** `street` when the street itself matched, `area` for a neighbourhood-level match. */
  precision: 'street' | 'area'
}

type CacheEntry = { place: Place | null; at: number }
type NominatimAddress = Record<string, string | undefined>
type NominatimHit = {
  lat: string
  lon: string
  addresstype?: string
  type?: string
  address?: NominatimAddress
}

let cache: Record<string, CacheEntry> | null = null

function readCache() {
  if (cache) return cache
  try {
    cache = JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}') as Record<string, CacheEntry>
  } catch {
    cache = {}
  }
  return cache
}

function writeCache(key: string, place: Place | null) {
  const store = readCache()
  store[key] = { place, at: Date.now() }
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(store))
  } catch {
    // Full or blocked storage only costs a repeat lookup next visit.
  }
}

// One request at a time, spaced out, shared by every map on the page.
let queue: Promise<unknown> = Promise.resolve()
let lastRequest = 0

function schedule<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const wait = lastRequest + GAP_MS - Date.now()
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
    lastRequest = Date.now()
    return task()
  })
  queue = run.catch(() => undefined)
  return run
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { headers: { Accept: 'application/json' } })
  if (!response.ok) throw new Error(`Geocoding failed (${response.status})`)
  return (await response.json()) as T
}

const STREET_KEYS = ['road', 'pedestrian', 'footway', 'residential_road', 'square']
const AREA_KEYS = ['neighbourhood', 'quarter', 'suburb', 'residential', 'city_district', 'hamlet', 'village']
const STREET_TYPES = new Set(['road', 'street', 'highway', 'pedestrian', 'square'])
const CITY_TYPES = new Set(['city', 'town', 'municipality', 'county', 'state', 'country', 'administrative'])

function pick(address: NominatimAddress | undefined, keys: string[]) {
  for (const key of keys) {
    const value = address?.[key]
    if (value) return value
  }
  return null
}

const CITY_NAME = /^(ben\s?guerir|bengu?rir|ابن?\s?جرير|maroc|morocco|المغرب)$/i
const PREFIX =
  /^(hay|hayy|quartier|qu|lotissement|lot|résidence|residence|res|avenue|av|boulevard|bd|rue|derb|n°|no|حي|شارع|زنقة|تجزئة|إقامة)\.?\s+/i

/** "Hay Al Fath" → "Al Fath", "12 Rue X" → "X": OSM often stores just the name. */
function coreName(part: string) {
  let core = part.replace(/\b(n°|no\.?)\s*\d+\b/gi, '').replace(/\b\d+\w?\b/g, '').trim()
  let previous = ''
  while (core !== previous) {
    previous = core
    core = core.replace(PREFIX, '').trim()
  }
  return core.length >= 3 ? core : ''
}

/** The neighbourhood, unless OSM only knows the city itself. */
function areaOf(address: NominatimAddress | undefined) {
  const city = [address?.city, address?.town, address?.village, address?.municipality].filter(Boolean)
  for (const key of AREA_KEYS) {
    const value = address?.[key]
    if (value && !CITY_NAME.test(value.trim()) && !city.includes(value)) return value
  }
  return null
}

/** Addresses usually end with ", Benguerir, Morocco"; search the specific parts first. */
function candidates(address: string) {
  const parts = address
    .split(/[,\n]/)
    .map((part) => part.trim())
    .filter((part) => part && !CITY_NAME.test(part))
  const tries = new Set<string>()
  if (parts.length > 1) tries.add(parts.join(', '))
  for (const part of parts) tries.add(part)
  for (const part of parts) {
    const core = coreName(part)
    if (core) tries.add(core)
  }
  // Searches are bounded to the Benguerir box, so the city name is not needed.
  return [...tries].slice(0, 5)
}

async function search(query: string, language: string) {
  const params = new URLSearchParams({
    format: 'jsonv2',
    addressdetails: '1',
    limit: '1',
    countrycodes: 'ma',
    viewbox: VIEWBOX,
    bounded: '1',
    'accept-language': language,
    q: query,
  })
  const hits = await schedule(() => fetchJson<NominatimHit[]>(`${ENDPOINT}/search?${params}`))
  return hits[0] ?? null
}

async function reverse(lat: number, lon: number, language: string) {
  const params = new URLSearchParams({
    format: 'jsonv2',
    addressdetails: '1',
    zoom: '17',
    'accept-language': language,
    lat: String(lat),
    lon: String(lon),
  })
  return schedule(() => fetchJson<NominatimHit>(`${ENDPOINT}/reverse?${params}`))
}

const inFlight = new Map<string, Promise<Place | null>>()

/**
 * Resolves an address to the closest street or neighbourhood in Benguerir, or
 * null when nothing more precise than "the city" matches (no pin is better
 * than a pin in the wrong place).
 */
export function locateAddress(address: string): Promise<Place | null> {
  const language = getLanguage()
  const key = `${language}|${address.trim().toLowerCase()}`
  const cached = readCache()[key]
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return Promise.resolve(cached.place)
  const pending = inFlight.get(key)
  if (pending) return pending

  const lookup = (async () => {
    for (const query of candidates(address)) {
      const hit = await search(query, language)
      if (!hit) continue
      const kind = hit.addresstype ?? hit.type ?? ''
      if (CITY_TYPES.has(kind)) continue

      const lat = Number(hit.lat)
      const lon = Number(hit.lon)
      let street = pick(hit.address, STREET_KEYS)
      let area = areaOf(hit.address)
      // A landmark or building match: ask what street it sits on.
      if (!street || !area) {
        const near = await reverse(lat, lon, language).catch(() => null)
        street = street ?? pick(near?.address, STREET_KEYS)
        area = area ?? areaOf(near?.address)
      }
      const precision: Place['precision'] =
        STREET_TYPES.has(kind) || (street !== null && kind !== 'neighbourhood' && kind !== 'suburb')
          ? 'street'
          : 'area'
      return { lat, lon, street, area, precision }
    }
    return null
  })()

  const settled = lookup
    .then((place) => {
      writeCache(key, place)
      return place
    })
    .catch(() => null)
    .finally(() => inFlight.delete(key))
  inFlight.set(key, settled)
  return settled
}
