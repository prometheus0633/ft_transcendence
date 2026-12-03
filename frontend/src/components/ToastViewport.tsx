import { useSyncExternalStore } from 'react'
import { useI18n } from '../i18n'
import { dismissToast, getToasts, subscribeToToasts } from '../services/toastService'

const icons = { success: '✓', error: '!', info: 'i' } as const

function ToastViewport() {
  const { t } = useI18n()
  const toasts = useSyncExternalStore(subscribeToToasts, getToasts)

  return (
    <div className="toast-viewport" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => (
        <div className={`toast toast-${toast.kind}`} key={toast.id} role="status">
          <span className="toast-icon" aria-hidden="true">
            {icons[toast.kind]}
          </span>
          <span className="toast-message">{toast.message}</span>
          <button
            className="toast-close"
            type="button"
            aria-label={t('toast.dismiss')}
            onClick={() => dismissToast(toast.id)}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  )
}

export default ToastViewport
