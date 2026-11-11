import { apiRequest } from '../api/client'
import { invalidatePropertyCatalog } from './propertyService'

export type PropertyReview = {
  id: string
  bookingId: string
  guestId: string
  guestName: string
  rating: number
  comment?: string | null
  createdAt: string
}

export type ReviewResult = {
  review: PropertyReview
  /** Recalculated listing score after this review; null when none exist. */
  ratingAverage: number | null
  reviewCount: number
}

export type NewReview = {
  bookingId: string
  rating: number
  comment?: string
}

/** Reviews are public; signed-out visitors see the same list as guests. */
export function listReviews(propertyId: string | number) {
  return apiRequest<PropertyReview[]>(`/properties/${propertyId}/reviews`)
}

export async function createReview(propertyId: string | number, input: NewReview) {
  try {
    return await apiRequest<ReviewResult>(`/properties/${propertyId}/reviews`, {
      method: 'POST',
      body: input,
    })
  } finally {
    // The listing score is cached with the catalog; refresh it next time.
    invalidatePropertyCatalog()
  }
}
