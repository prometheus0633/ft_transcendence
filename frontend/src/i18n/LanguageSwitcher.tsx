import { useId } from 'react'
import Icon from '../components/Icon'
import { LANGUAGES, useI18n, type Language } from './index'

type LanguageSwitcherProps = {
  /** Extra class names, e.g. to vary placement between the shell and auth pages. */
  className?: string
}

// A native select keeps the control accessible and familiar on every device.
// The choice is stored locally, so it survives reloads and new tabs.
function LanguageSwitcher({ className }: LanguageSwitcherProps) {
  const { language, setLanguage, t } = useI18n()
  const selectId = useId()
  const classes = className ? `language-switcher ${className}` : 'language-switcher'

  return (
    <div className={classes}>
      <span className="language-switcher-icon" aria-hidden="true">
        <Icon name="globe" size={15} />
      </span>
      <label className="sr-only" htmlFor={selectId}>
        {t('language.label')}
      </label>
      <select
        id={selectId}
        value={language}
        onChange={(event) => setLanguage(event.target.value as Language)}
      >
        {LANGUAGES.map((code) => (
          <option value={code} key={code}>
            {t(`language.${code}`)}
          </option>
        ))}
      </select>
    </div>
  )
}

export default LanguageSwitcher
