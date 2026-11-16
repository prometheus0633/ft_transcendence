import type { PointerEvent } from 'react'
import { useI18n } from '../i18n'
import { LogoMark } from './Icon'
import { Stars } from './Rating'

function track(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== 'mouse') return
  const rect = event.currentTarget.getBoundingClientRect()
  event.currentTarget.style.setProperty('--hero-x', ((event.clientX - rect.left) / rect.width - 0.5).toFixed(3))
  event.currentTarget.style.setProperty('--hero-y', ((event.clientY - rect.top) / rect.height - 0.5).toFixed(3))
}

/** The brand panel beside every sign-in form; collapses on narrow screens. */
function AuthAside() {
  const { t } = useI18n()

  return (
    <aside
      className="auth-aside"
      onPointerMove={track}
      onPointerLeave={(event) => {
        event.currentTarget.style.setProperty('--hero-x', '0')
        event.currentTarget.style.setProperty('--hero-y', '0')
      }}
    >
      <div className="auth-aside-brand">
        <LogoMark size={30} />
        <span>Rent Right</span>
      </div>

      <div className="auth-aside-copy">
        <p className="auth-aside-title">{t('auth.asideTitle')}</p>
        <p className="auth-aside-body">{t('auth.asideBody')}</p>
      </div>

      {/* A purely decorative sketch of the product, drawn with placeholders. */}
      <div className="auth-preview" aria-hidden="true">
        <div className="auth-preview-card back">
          <span className="auth-preview-photo" />
          <span className="auth-preview-line" />
          <span className="auth-preview-line short" />
        </div>
        <div className="auth-preview-card front">
          <span className="auth-preview-photo" />
          <div className="auth-preview-row">
            <span className="auth-preview-line" />
            <Stars value={5} size={11} />
          </div>
          <span className="auth-preview-line short" />
          <div className="auth-preview-row">
            <span className="auth-preview-pill" />
            <span className="auth-preview-button" />
          </div>
        </div>
      </div>
    </aside>
  )
}

export default AuthAside
