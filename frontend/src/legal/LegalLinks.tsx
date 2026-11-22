import type { MouseEvent } from 'react'
import { NAVIGATE_EVENT } from '../components/NotificationBell'
import { useI18n } from '../i18n'
import { LEGAL_CONTENT } from './content'

export const PRIVACY_PATH = '/privacy'
export const TERMS_PATH = '/terms'

type LegalLinksProps = {
  onNavigate?: (path: string) => void
  className?: string
}

/** Footer links to the Privacy Policy and Terms of Service, shown on every screen. */
function LegalLinks({ onNavigate, className = '' }: LegalLinksProps) {
  const { language } = useI18n()
  const labels = LEGAL_CONTENT[language].labels

  function follow(event: MouseEvent<HTMLAnchorElement>, path: string) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
    event.preventDefault()
    if (onNavigate) onNavigate(path)
    else window.dispatchEvent(new CustomEvent(NAVIGATE_EVENT, { detail: path }))
  }

  return (
    <nav aria-label={`${labels.privacy} · ${labels.terms}`} className={`flex flex-wrap items-center gap-x-4 gap-y-1 ${className}`}>
      <a
        href={PRIVACY_PATH}
        onClick={(event) => follow(event, PRIVACY_PATH)}
        className="text-muted underline-offset-4 hover:text-ink hover:underline"
      >
        {labels.privacy}
      </a>
      <a
        href={TERMS_PATH}
        onClick={(event) => follow(event, TERMS_PATH)}
        className="text-muted underline-offset-4 hover:text-ink hover:underline"
      >
        {labels.terms}
      </a>
    </nav>
  )
}

export default LegalLinks
