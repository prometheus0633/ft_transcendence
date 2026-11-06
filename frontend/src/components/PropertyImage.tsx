import { useState } from 'react'

type PropertyImageProps = {
  src?: string
  alt: string
}

// Renders a property photo and degrades to a calm placeholder instead of a
// broken-image icon when a listing has no photos or a stored URL is unusable.
function PropertyImage({ src, alt }: PropertyImageProps) {
  // Remember which source failed instead of resetting state in an effect, so a
  // new photo for the same card retries automatically.
  const [failedSource, setFailedSource] = useState<string | null>(null)

  if (!src || failedSource === src) {
    return (
      <span className="property-image-fallback" role="img" aria-label={`${alt} — no photo available`}>
        <span aria-hidden="true">⌂</span>
      </span>
    )
  }

  return <img src={src} alt={alt} loading="lazy" onError={() => setFailedSource(src)} />
}

export default PropertyImage
