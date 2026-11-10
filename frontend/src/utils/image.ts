// Property photos are stored inline in the property service as data URLs, so
// they are downscaled in the browser before upload. Large camera photos used to
// produce multi-megabyte request bodies that the gateway rejected.
import { translate } from '../i18n'

const MAX_EDGE = 1600
const WEBP_QUALITY = 0.82

export function fileToPropertyPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const image = new Image()

    image.onload = () => {
      URL.revokeObjectURL(objectUrl)
      const scale = Math.min(1, MAX_EDGE / Math.max(image.naturalWidth, image.naturalHeight))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))

      const context = canvas.getContext('2d')
      if (!context) {
        reject(new Error(translate('errors.imageProcess', { name: file.name })))
        return
      }

      try {
        context.drawImage(image, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/webp', WEBP_QUALITY))
      } catch {
        reject(new Error(translate('errors.imageConvert', { name: file.name })))
      }
    }

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error(translate('errors.imageLoad', { name: file.name })))
    }

    image.src = objectUrl
  })
}
