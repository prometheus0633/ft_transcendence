/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { ar } from './messages/ar'
import { en, type Messages } from './messages/en'
import { fr } from './messages/fr'

export type Language = 'en' | 'fr' | 'ar'
export type Translate = (key: string, vars?: Record<string, string | number>) => string

export const LANGUAGES: Language[] = ['en', 'fr', 'ar']

// `ar-MA` keeps Western digits (as used in Morocco) while Arabic month names
// and currency wording still come from the Arabic locale data.
const LOCALES: Record<Language, string> = { en: 'en', fr: 'fr', ar: 'ar-MA' }
const DICTIONARIES: Record<Language, Messages> = { en, fr, ar }
const STORAGE_KEY = 'rent_language'

function isLanguage(value: unknown): value is Language {
  return value === 'en' || value === 'fr' || value === 'ar'
}

export function readStoredLanguage(): Language {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (isLanguage(stored)) return stored
  } catch {
    // Storage can be blocked; fall back to the browser preference.
  }
  const browserLanguage =
    typeof navigator === 'undefined' ? '' : navigator.language.slice(0, 2).toLowerCase()
  return isLanguage(browserLanguage) ? browserLanguage : 'en'
}

function applyDocumentLanguage(language: Language) {
  const root = document.documentElement
  root.lang = language
  root.dir = language === 'ar' ? 'rtl' : 'ltr'
}

// The current language also lives outside React so plain modules (date and
// money formatting, API error messages) can follow it too.
let activeLanguage: Language = readStoredLanguage()
applyDocumentLanguage(activeLanguage)

export function getLanguage(): Language {
  return activeLanguage
}

/** BCP 47 tag for Intl formatters, so dates and prices match the language. */
export function getLocale(): string {
  return LOCALES[activeLanguage]
}

function lookup(dictionary: unknown, path: string[]): unknown {
  let node = dictionary
  for (const part of path) {
    if (typeof node !== 'object' || node === null) return undefined
    node = (node as Record<string, unknown>)[part]
  }
  return node
}

function resolve(
  language: Language,
  key: string,
  vars?: Record<string, string | number>,
): string {
  const path = key.split('.')
  const node = lookup(DICTIONARIES[language], path) ?? lookup(en, path)

  if (node === undefined) {
    return key
  }
  if (typeof node === 'string') {
    return interpolate(node, vars)
  }

  // A plural group: pick the form for `count`, falling back through the
  // language's own `other` form and finally the English one.
  const group = node as Record<string, string>
  const count = vars?.count
  const category =
    typeof count === 'number' ? new Intl.PluralRules(LOCALES[language]).select(count) : 'other'
  const englishNode = lookup(en, path)
  const englishGroup =
    englishNode && typeof englishNode === 'object'
      ? (englishNode as Record<string, string>)
      : undefined
  const message =
    group[category] ?? englishGroup?.[category] ?? group.other ?? group.one ?? englishGroup?.other

  return message === undefined ? key : interpolate(message, vars)
}

function interpolate(message: string, vars?: Record<string, string | number>) {
  if (!vars) return message
  return message.replace(/\{\{(\w+)\}\}/g, (placeholder, name: string) => {
    const value = vars[name]
    return value === undefined ? placeholder : String(value)
  })
}

/** Translate outside React (service modules, utility formatters). */
export function translate(key: string, vars?: Record<string, string | number>) {
  return resolve(activeLanguage, key, vars)
}

/** Translate a booking status; unknown statuses are shown as the server sent them. */
export function bookingStatusText(status: string) {
  const key = `bookingStatus.${status}`
  const label = translate(key)
  return label === key ? status : label
}

type I18nValue = {
  language: Language
  locale: string
  setLanguage: (language: Language) => void
  t: Translate
}

const I18nContext = createContext<I18nValue | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(readStoredLanguage)

  const setLanguage = useCallback((next: Language) => {
    activeLanguage = next
    applyDocumentLanguage(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // The preference simply will not survive a reload.
    }
    setLanguageState(next)
  }, [])

  useEffect(() => {
    activeLanguage = language
    applyDocumentLanguage(language)
  }, [language])

  const t = useCallback<Translate>((key, vars) => resolve(language, key, vars), [language])

  const value = useMemo<I18nValue>(
    () => ({ language, locale: LOCALES[language], setLanguage, t }),
    [language, setLanguage, t],
  )

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n() {
  const value = useContext(I18nContext)
  if (!value) {
    throw new Error('useI18n must be used within an I18nProvider')
  }
  return value
}
