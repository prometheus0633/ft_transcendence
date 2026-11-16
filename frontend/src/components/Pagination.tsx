import { useI18n } from '../i18n'
import Icon from './Icon'

/** Shared previous / page x of y / next control. */
function Pagination({
  page,
  totalPages,
  total,
  onChange,
}: {
  page: number
  totalPages: number
  total: number
  onChange: (page: number) => void
}) {
  const { t } = useI18n()
  return (
    <nav className="pagination" aria-label={t('pagination.aria')}>
      <button className="ghost-button" type="button" disabled={page <= 0} onClick={() => onChange(page - 1)}>
        <Icon name="chevronLeft" size={16} /> {t('pagination.previous')}
      </button>
      <span aria-live="polite">{t('pagination.status', { page: page + 1, pages: totalPages, total })}</span>
      <button
        className="ghost-button"
        type="button"
        disabled={page >= totalPages - 1}
        onClick={() => onChange(page + 1)}
      >
        {t('pagination.next')} <Icon name="chevronRight" size={16} />
      </button>
    </nav>
  )
}

export default Pagination
