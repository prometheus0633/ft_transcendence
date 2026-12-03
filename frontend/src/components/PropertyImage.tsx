import { useState } from 'react'
import { useI18n } from '../i18n'
import Icon from './Icon'

type PropertyImageProps = {
  src?: string
  alt: string
}

function PropertyImage({ src, alt }: PropertyImageProps) {
  const { t } = useI18n()
  const [failedSource, setFailedSource] = useState<string | null>(null)

  if (!src || failedSource === src) {
    return (
      <span
        className="property-image-fallback"
        role="img"
        aria-label={t('card.noPhoto', { title: alt })}
      >
        <Icon name="arch" size={34} />
      </span>
    )
  }

  return <img src={src} alt={alt} loading="lazy" onError={() => setFailedSource(src)} />
}

export default PropertyImage
