import { useEffect, useState } from 'react'
import { useI18n } from '../i18n'
import type { Property } from '../services/propertyService'
import { locateAddress, type Place } from '../utils/geocode'

export type PlaceState = { status: 'locating' } | { status: 'found'; place: Place } | { status: 'missing' }

/** Looks up every listing's address; results stream in as they arrive. */
export function usePlaces(properties: Property[]) {
  const { language } = useI18n()
  const [places, setPlaces] = useState<Record<string, PlaceState>>({})
  const signature = properties.map((property) => `${property.id}:${property.address}`).join('|')

  useEffect(() => {
    let active = true
    for (const property of properties) {
      const id = String(property.id)
      const lookup = property.address?.trim() ? locateAddress(property.address) : Promise.resolve(null)
      lookup.then((place) => {
        if (!active) return
        setPlaces((current) => ({
          ...current,
          [id]: place ? { status: 'found', place } : { status: 'missing' },
        }))
      })
    }
    return () => {
      active = false
    }
    // `signature` captures the ids and addresses that matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, language])

  return places
}

/** "Avenue Hassan II · Hay Al Fath", or whichever part OpenStreetMap knows. */
export function placeLabel(place: Place) {
  return [place.street, place.area].filter(Boolean).join(' · ')
}
