import { useEffect } from 'react'
import Icon, { LogoMark } from '../components/Icon'
import ThemeToggle from '../components/ThemeToggle'
import { getLocale, useI18n } from '../i18n'
import LanguageSwitcher from '../i18n/LanguageSwitcher'
import LegalLinks from './LegalLinks'
import { LEGAL_CONTENT, LEGAL_LAST_UPDATED, type LegalDocumentId } from './content'

type LegalPageProps = {
  document: LegalDocumentId
  onBack: () => void
  onNavigate: (path: string) => void
}

function LegalPage({ document: documentId, onBack, onNavigate }: LegalPageProps) {
  const { language } = useI18n()
  const catalog = LEGAL_CONTENT[language]
  const doc = catalog[documentId]
  const updated = new Intl.DateTimeFormat(getLocale(), { dateStyle: 'long' }).format(
    new Date(`${LEGAL_LAST_UPDATED}T00:00:00`),
  )

  useEffect(() => {
    document.title = `${doc.title} · Rent Right`
    window.scrollTo({ top: 0 })
    return () => {
      document.title = 'Rent Right'
    }
  }, [doc.title])

  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="sticky top-0 z-10 border-b border-line bg-surface/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm font-medium text-ink transition-colors hover:bg-paper-2"
          >
            <Icon name="chevronLeft" size={16} />
            {catalog.labels.back}
          </button>
          <span className="hidden items-center gap-2 font-semibold sm:inline-flex">
            <LogoMark size={22} /> Rent Right
          </span>
          <div className="flex items-center gap-2">
            <ThemeToggle variant="compact" />
            <LanguageSwitcher />
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-5xl gap-8 px-4 py-8 sm:px-6 sm:py-12 lg:grid-cols-[220px_1fr]">
        <nav aria-label={catalog.labels.contents} className="hidden lg:block">
          <div className="sticky top-24">
            <p className="mb-3 text-xs font-semibold tracking-wide text-muted uppercase">
              {catalog.labels.contents}
            </p>
            <ol className="m-0 list-none space-y-2 p-0 text-sm">
              {doc.sections.map((section, index) => (
                <li key={section.heading}>
                  <a className="text-muted no-underline hover:text-accent" href={`#section-${index + 1}`}>
                    {section.heading}
                  </a>
                </li>
              ))}
            </ol>
          </div>
        </nav>

        <article className="min-w-0 rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-10">
          <p className="m-0 text-sm text-muted">
            {catalog.labels.lastUpdated}: <time dateTime={LEGAL_LAST_UPDATED}>{updated}</time>
          </p>
          <h1 className="mt-2 mb-4 text-3xl font-bold tracking-tight sm:text-4xl">{doc.title}</h1>
          <p className="m-0 text-base leading-relaxed text-ink-2">{doc.intro}</p>

          {doc.sections.map((section, index) => (
            <section
              key={section.heading}
              id={`section-${index + 1}`}
              className="scroll-mt-24 border-t border-line pt-6 mt-8"
            >
              <h2 className="m-0 mb-3 flex items-baseline gap-3 text-xl font-semibold">
                <span className="text-sm font-medium text-accent tabular-nums">
                  {String(index + 1).padStart(2, '0')}
                </span>
                {section.heading}
              </h2>
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph} className="m-0 mb-3 leading-relaxed text-ink-2">
                  {paragraph}
                </p>
              ))}
              {section.items && (
                <ul className="m-0 list-disc space-y-2 ps-6 leading-relaxed text-ink-2 marker:text-accent">
                  {section.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </article>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-muted sm:px-6">
          <span className="inline-flex items-center gap-2 font-semibold text-ink">
            <LogoMark size={18} /> Rent Right
          </span>
          <LegalLinks onNavigate={onNavigate} />
        </div>
      </footer>
    </div>
  )
}

export default LegalPage
