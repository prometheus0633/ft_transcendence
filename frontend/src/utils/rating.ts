/** Listing scores arrive as numbers or decimal strings, or not at all. */
export function toRating(value: unknown): number | null {
  const number = typeof value === 'string' ? Number(value) : value
  return typeof number === 'number' && Number.isFinite(number) && number > 0 ? number : null
}

export function formatRating(value: number) {
  return value.toFixed(value >= 9.95 ? 0 : 1)
}
