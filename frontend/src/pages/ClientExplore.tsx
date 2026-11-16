import { Suspense, lazy, useDeferredValue, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import AppShell, { type ShellSection } from '../components/AppShell'
import HeroStats from '../components/HeroStats'
import NeighbourhoodStrip from '../components/NeighbourhoodStrip'
import { usePlaces } from '../hooks/usePlaces'
import Icon from '../components/Icon'
import { toRating } from '../utils/rating'
import PropertyCard, { PropertyCardSkeleton } from '../components/PropertyCard'
import { useLiveResource } from '../hooks/useLiveResource'
import { useSlidingIndicator } from '../hooks/useSlidingIndicator'
import { useI18n } from '../i18n'
import {
  listProperties,
  searchProperties,
  type Property,
  type SearchSort,
} from '../services/propertyService'
import Pagination from '../components/Pagination'
import type { AuthUser } from '../services/authService'
import {
  coversRange,
  formatDate,
  formatMoney,
  getPricePerNight,
  getPropertyAvailability,
  todayInputValue,
} from '../utils/property'
import '../App.css'

type Filter = 'all' | 'budget' | 'family' | 'today'
// Leaflet only downloads when someone opens the map view.
const BenguerirMap = lazy(() => import('../components/BenguerirMap'))

type ExploreView = 'list' | 'map'

const PAGE_SIZE = 12
const SERVER_SORT: Record<SortOrder, SearchSort> = {
  newest: 'newest',
  rating: 'rating',
  'price-low': 'price_asc',
  'price-high': 'price_desc',
  guests: 'guests',
}

/** A whole, non-negative number from a text input, or undefined when empty/invalid. */
function parseAmount(value: string) {
  if (!value.trim()) return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : undefined
}
type SortOrder = 'newest' | 'rating' | 'price-low' | 'price-high' | 'guests'

const filters: Array<{ value: Filter; labelKey: string }> = [
  { value: 'all', labelKey: 'explore.filterAll' },
  { value: 'budget', labelKey: 'explore.filterBudget' },
  { value: 'family', labelKey: 'explore.filterFamily' },
  { value: 'today', labelKey: 'explore.filterToday' },
]

const sortOptions: Array<{ value: SortOrder; labelKey: string }> = [
  { value: 'newest', labelKey: 'explore.sortNewest' },
  { value: 'rating', labelKey: 'explore.sortRating' },
  { value: 'price-low', labelKey: 'explore.sortPriceLow' },
  { value: 'price-high', labelKey: 'explore.sortPriceHigh' },
  { value: 'guests', labelKey: 'explore.sortGuests' },
]

type ClientExploreProps = {
  user: AuthUser | null
  savedIds: string[]
  onToggleSaved: (propertyId: string | number) => void
  onOpenProperty: (propertyId: string) => void
  onNavigate: (section: ShellSection) => void
  onLogout: () => void
}

function medianPrice(properties: Property[]) {
  const prices = properties.map(getPricePerNight).sort((a, b) => a - b)
  if (prices.length === 0) return 0
  const middle = Math.floor(prices.length / 2)
  return prices.length % 2 === 0 ? (prices[middle - 1] + prices[middle]) / 2 : prices[middle]
}

function ClientExplore({
  user,
  savedIds,
  onToggleSaved,
  onOpenProperty,
  onNavigate,
  onLogout,
}: ClientExploreProps) {
  const { t } = useI18n()
  // The catalog refreshes in the background, so a stay published or booked
  // by someone else appears without reloading the page.
  const {
    data,
    error,
    isLoading,
    reload,
  } = useLiveResource(() => listProperties({ fresh: true }), {
    intervalMs: 60_000,
    // Approved or withdrawn stays appear/disappear for everyone without a reload.
    liveEvents: ['property.approved', 'property.rejected', 'property.unpublished'],
    fallbackError: t('explore.loadFailed'),
  })
  const properties = useMemo(() => data ?? [], [data])

  const [search, setSearch] = useState('')
  const [activeFilter, setActiveFilter] = useState<Filter>('all')
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest')
  const [isDateFilterOpen, setIsDateFilterOpen] = useState(false)
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [appliedDates, setAppliedDates] = useState({ from: '', to: '' })
  const [exploreView, setExploreView] = useState<ExploreView>('list')
  const [isMoreFiltersOpen, setIsMoreFiltersOpen] = useState(false)
  const [minPriceInput, setMinPriceInput] = useState('')
  const [maxPriceInput, setMaxPriceInput] = useState('')
  const [guestsInput, setGuestsInput] = useState('')
  const [page, setPage] = useState(0)
  const [serverQuery, setServerQuery] = useState('')
  const today = todayInputValue()
  // Typing stays responsive while a long list re-filters.
  const deferredSearch = useDeferredValue(search)
  const filterRowRef = useSlidingIndicator<HTMLDivElement>(`${activeFilter}-${t('explore.filterAll')}`)
  const viewSwitchRef = useSlidingIndicator<HTMLDivElement>(`${exploreView}-${isLoading}`)

  // The hero sparkle drifts after the pointer, a small sign the page is alive.
  function handleHeroMove(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse') return
    const rect = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - rect.left) / rect.width - 0.5
    const y = (event.clientY - rect.top) / rect.height - 0.5
    event.currentTarget.style.setProperty('--hero-x', x.toFixed(3))
    event.currentTarget.style.setProperty('--hero-y', y.toFixed(3))
  }

  const places = usePlaces(properties)
  const [areaFilter, setAreaFilter] = useState<string | null>(null)

  // "Budget friendly" follows the catalog: the cheaper half of what is listed.
  const budgetLimit = useMemo(() => medianPrice(properties), [properties])

  const minPrice = parseAmount(minPriceInput)
  const maxPrice = parseAmount(maxPriceInput)
  const guestsValue = parseAmount(guestsInput)
  const minGuests = guestsValue && guestsValue > 0 ? guestsValue : undefined
  const priceError =
    minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice ? t('explore.priceRangeError') : ''

  const visibleProperties = useMemo(() => {
    const query = deferredSearch.trim().toLowerCase()

    const matches = properties.filter((property) => {
      const matchesSearch =
        !query ||
        `${property.title} ${property.address} ${property.description ?? ''}`
          .toLowerCase()
          .includes(query)
      if (!matchesSearch) return false

      if (areaFilter) {
        const state = places[String(property.id)]
        if (state?.status !== 'found' || state.place.area !== areaFilter) return false
      }

      const availability = getPropertyAvailability(property)
      if (appliedDates.from && !coversRange(availability, appliedDates.from, appliedDates.to)) {
        return false
      }

      const price = getPricePerNight(property)
      if (minPrice !== undefined && price < minPrice) return false
      if (maxPrice !== undefined && price > maxPrice) return false
      if (minGuests !== undefined && property.maxGuests < minGuests) return false

      if (activeFilter === 'budget') return price <= budgetLimit
      if (activeFilter === 'family') return property.maxGuests >= 3
      if (activeFilter === 'today') {
        return availability.some((range) => range.startDate <= today && range.endDate > today)
      }
      return true
    })

    const sorted = [...matches]
    if (sortOrder === 'price-low') {
      sorted.sort((a, b) => getPricePerNight(a) - getPricePerNight(b))
    } else if (sortOrder === 'price-high') {
      sorted.sort((a, b) => getPricePerNight(b) - getPricePerNight(a))
    } else if (sortOrder === 'rating') {
      // Unrated stays go last; ties prefer the stay with more reviews.
      sorted.sort(
        (a, b) =>
          (toRating(b.ratingAverage) ?? 0) - (toRating(a.ratingAverage) ?? 0) ||
          Number(b.reviewCount ?? 0) - Number(a.reviewCount ?? 0),
      )
    } else if (sortOrder === 'guests') {
      sorted.sort((a, b) => b.maxGuests - a.maxGuests)
    } else {
      sorted.sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')))
    }
    return sorted
  }, [properties, deferredSearch, activeFilter, appliedDates, sortOrder, budgetLimit, today, areaFilter, places, minPrice, maxPrice, minGuests])

  const hasActiveFilters =
    Boolean(search.trim()) ||
    activeFilter !== 'all' ||
    Boolean(appliedDates.from) ||
    Boolean(areaFilter) ||
    minPrice !== undefined ||
    maxPrice !== undefined ||
    minGuests !== undefined

  // --- Server-side search for the list view -------------------------------
  // Neighbourhoods come from client-side geocoding, so picking one (and the
  // map, which shows everything at once) filters the loaded catalogue instead.
  const isServerSearch = exploreView === 'list' && !areaFilter

  // Typing waits for a pause before asking the server.
  useEffect(() => {
    const timer = window.setTimeout(() => setServerQuery(search.trim()), 300)
    return () => window.clearTimeout(timer)
  }, [search])

  const searchParams = {
    q: serverQuery || undefined,
    minPrice: priceError ? undefined : minPrice,
    maxPrice: priceError
      ? undefined
      : activeFilter === 'budget' && budgetLimit > 0
        ? Math.min(maxPrice ?? Infinity, Math.floor(budgetLimit))
        : maxPrice,
    guests: Math.max(minGuests ?? 0, activeFilter === 'family' ? 3 : 0) || undefined,
    checkIn: appliedDates.from || undefined,
    checkOut: appliedDates.to || undefined,
    availableOn: activeFilter === 'today' && !appliedDates.from ? today : undefined,
    sort: SERVER_SORT[sortOrder],
    size: PAGE_SIZE,
  }
  const filterKey = JSON.stringify(searchParams)

  // Any new filter starts again from the first page (reset during render,
  // React's recommended pattern for state derived from changing inputs).
  const [pageFilterKey, setPageFilterKey] = useState(filterKey)
  if (pageFilterKey !== filterKey) {
    setPageFilterKey(filterKey)
    setPage(0)
  }

  const searchResource = useLiveResource(
    () => (isServerSearch ? searchProperties({ ...searchParams, page }) : Promise.resolve(null)),
    {
      liveEvents: ['property.approved', 'property.rejected', 'property.unpublished', 'property.updated', 'availability.changed'],
      fallbackError: t('explore.loadFailed'),
    },
  )
  const reloadSearch = searchResource.reload
  // The resource loads once on mount; afterwards, reload when the query changes.
  const searchQueryKey = `${filterKey}|${page}|${isServerSearch}`
  const loadedSearchKey = useRef(searchQueryKey)
  useEffect(() => {
    if (loadedSearchKey.current === searchQueryKey) return
    loadedSearchKey.current = searchQueryKey
    void reloadSearch()
  }, [searchQueryKey, reloadSearch])

  const searchPage = isServerSearch ? searchResource.data : null
  const shownProperties = isServerSearch ? searchPage?.items ?? [] : visibleProperties
  const shownCount = isServerSearch ? searchPage?.total ?? 0 : visibleProperties.length
  const isShownLoading = isServerSearch ? searchResource.isLoading && !searchPage : isLoading
  const shownError = isServerSearch ? searchResource.error : error

  const dateError =
    dateFrom && dateTo && dateTo <= dateFrom
      ? t('explore.endAfterStart')
      : dateFrom && dateFrom < today
        ? t('explore.startNotPast')
        : ''

  function applyDates() {
    if (!dateFrom || !dateTo || dateError) return
    setAppliedDates({ from: dateFrom, to: dateTo })
    setIsDateFilterOpen(false)
  }

  function clearDates() {
    setDateFrom('')
    setDateTo('')
    setAppliedDates({ from: '', to: '' })
    setIsDateFilterOpen(false)
  }

  function resetFilters() {
    setSearch('')
    setActiveFilter('all')
    setAreaFilter(null)
    setMinPriceInput('')
    setMaxPriceInput('')
    setGuestsInput('')
    clearDates()
  }

  return (
    <AppShell
      active="explore"
      user={user}
      savedCount={savedIds.length}
      onNavigate={onNavigate}
      onLogout={onLogout}
    >
      <section className="explore-content">
        <div
          className="welcome-row"
          onPointerMove={handleHeroMove}
          onPointerLeave={(event) => {
            event.currentTarget.style.setProperty('--hero-x', '0')
            event.currentTarget.style.setProperty('--hero-y', '0')
          }}
        >
          <div>
            <p className="explore-eyebrow">{t('explore.eyebrow')}</p>
            <h1>
              {t('explore.heroLead')} <em>{t('explore.heroAccent')}</em>
            </h1>
            <p className="explore-intro">{t('explore.intro')}</p>
          </div>
          <HeroStats properties={properties} isLoading={isLoading} />
        </div>

        <label className="explore-search">
          <Icon name="search" size={20} />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('explore.searchPlaceholder')}
            aria-label={t('explore.searchAria')}
            aria-keyshortcuts="/"
          />
          {!search && (
            <kbd className="search-shortcut" title={t('common.searchShortcut')}>
              /
            </kbd>
          )}
          {search && (
            <button className="search-clear" type="button" onClick={() => setSearch('')}>
              {t('common.clear')}
            </button>
          )}
        </label>

        <div className="filter-row">
          <div className="category-row sliding-group" ref={filterRowRef} aria-label={t('explore.filtersAria')}>
            {filters.map((filter) => (
              <button
                className={activeFilter === filter.value ? 'category active' : 'category'}
                key={filter.value}
                type="button"
                aria-pressed={activeFilter === filter.value}
                title={
                  filter.value === 'budget' && budgetLimit > 0
                    ? t('explore.budgetTitle', { price: formatMoney(budgetLimit) })
                    : undefined
                }
                onClick={() => setActiveFilter(filter.value)}
              >
                {t(filter.labelKey)}
              </button>
            ))}
          </div>
          <button
            className={appliedDates.from ? 'date-filter-button active' : 'date-filter-button'}
            type="button"
            aria-expanded={isDateFilterOpen}
            onClick={() => setIsDateFilterOpen((open) => !open)}
          >
            <Icon name="calendar" size={16} />{' '}
            {appliedDates.from
              ? `${formatDate(appliedDates.from)} ${t('common.rangeArrow')} ${formatDate(appliedDates.to)}`
              : t('explore.dates')}
          </button>
          <button
            className={
              minPrice !== undefined || maxPrice !== undefined || minGuests !== undefined
                ? 'date-filter-button active'
                : 'date-filter-button'
            }
            type="button"
            aria-expanded={isMoreFiltersOpen}
            aria-controls="more-filters"
            onClick={() => setIsMoreFiltersOpen((open) => !open)}
          >
            <Icon name="layers" size={16} /> {t('explore.moreFilters')}
          </button>
        </div>

        {isMoreFiltersOpen && (
          <div className="date-filter-panel more-filters-panel" id="more-filters">
            <label>
              {t('explore.minPrice')}
              <input
                type="number"
                inputMode="numeric"
                min={0}
                step={10}
                value={minPriceInput}
                placeholder="0"
                onChange={(event) => setMinPriceInput(event.target.value)}
              />
            </label>
            <label>
              {t('explore.maxPrice')}
              <input
                type="number"
                inputMode="numeric"
                min={0}
                step={10}
                value={maxPriceInput}
                placeholder={t('explore.anyPrice')}
                onChange={(event) => setMaxPriceInput(event.target.value)}
              />
            </label>
            <label>
              {t('explore.minGuests')}
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={20}
                value={guestsInput}
                placeholder="1"
                onChange={(event) => setGuestsInput(event.target.value)}
              />
            </label>
            <div className="date-filter-actions">
              <button
                className="availability-clear"
                type="button"
                onClick={() => {
                  setMinPriceInput('')
                  setMaxPriceInput('')
                  setGuestsInput('')
                }}
              >
                {t('common.clear')}
              </button>
            </div>
            {priceError && (
              <p className="date-error" role="alert">
                {priceError}
              </p>
            )}
          </div>
        )}

        <NeighbourhoodStrip
          properties={properties}
          places={places}
          active={areaFilter}
          onPick={setAreaFilter}
        />

        {isDateFilterOpen && (
          <div className="date-filter-panel">
            <label>
              {t('explore.checkIn')}
              <input
                type="date"
                value={dateFrom}
                min={today}
                onChange={(event) => {
                  setDateFrom(event.target.value)
                  if (dateTo && dateTo <= event.target.value) setDateTo('')
                }}
              />
            </label>
            <label>
              {t('explore.checkOut')}
              <input
                type="date"
                value={dateTo}
                min={dateFrom || today}
                onChange={(event) => setDateTo(event.target.value)}
              />
            </label>
            <div className="date-filter-actions">
              <button
                className="availability-apply"
                type="button"
                onClick={applyDates}
                disabled={!dateFrom || !dateTo || Boolean(dateError)}
              >
                {t('explore.applyDates')}
              </button>
              <button className="availability-clear" type="button" onClick={clearDates}>
                {t('common.clear')}
              </button>
            </div>
            {dateError && (
              <p className="date-error" role="alert">
                {dateError}
              </p>
            )}
          </div>
        )}

        <section className="section-heading">
          <div>
            <p className="explore-eyebrow">{t('explore.curated')}</p>
            <h2>
              {activeFilter === 'all'
                ? t('explore.popular')
                : t(filters.find((filter) => filter.value === activeFilter)?.labelKey ?? 'explore.filterAll')}
            </h2>
          </div>
          <div className="results-toolbar">
            <span className="results-count" aria-live="polite">
              {isShownLoading ? t('common.loading') : t('explore.results', { count: shownCount })}
            </span>
            <label className="sort-select">
              <span className="sr-only">{t('explore.sortAria')}</span>
              <select
                value={sortOrder}
                onChange={(event) => setSortOrder(event.target.value as SortOrder)}
              >
                {sortOptions.map((option) => (
                  <option value={option.value} key={option.value}>
                    {t(option.labelKey)}
                  </option>
                ))}
              </select>
            </label>
            <div className="view-switcher sliding-group" ref={viewSwitchRef} aria-label={t('explore.viewAria')}>
              <button
                className={exploreView === 'list' ? 'view-switch active' : 'view-switch'}
                type="button"
                aria-pressed={exploreView === 'list'}
                onClick={() => setExploreView('list')}
              >
                {t('explore.list')}
              </button>
              <button
                className={exploreView === 'map' ? 'view-switch active' : 'view-switch'}
                type="button"
                aria-pressed={exploreView === 'map'}
                onClick={() => setExploreView('map')}
              >
                {t('explore.map')}
              </button>
            </div>
          </div>
        </section>

        {isShownLoading ? (
          <div className="experience-grid" aria-busy="true" aria-label={t('explore.loadingAria')}>
            {Array.from({ length: 8 }, (_, index) => (
              <PropertyCardSkeleton key={index} />
            ))}
          </div>
        ) : shownError ? (
          <div className="empty-state">
            <span aria-hidden="true"><Icon name="alert" size={26} /></span>
            <h3>{t('explore.loadFailedTitle')}</h3>
            <p>{shownError}</p>
            <button
              className="host-button empty-state-action"
              type="button"
              onClick={() => void (isServerSearch ? reloadSearch() : reload())}
            >
              {t('common.tryAgain')}
            </button>
          </div>
        ) : shownProperties.length > 0 ? (
          exploreView === 'map' ? (
            <Suspense fallback={<div className="location-map-layout map-loading" aria-busy="true" />}>
              <BenguerirMap properties={visibleProperties} onOpenProperty={onOpenProperty} />
            </Suspense>
          ) : (
            <>
            <div className="experience-grid">
              {shownProperties.map((property, index) => (
                <PropertyCard
                  key={property.id}
                  property={property}
                  index={index}
                  saved={savedIds.includes(String(property.id))}
                  onOpen={() => onOpenProperty(String(property.id))}
                  onToggleSave={() => onToggleSaved(property.id)}
                  place={places[String(property.id)]}
                />
              ))}
            </div>
            {isServerSearch && searchPage && searchPage.totalPages > 1 && (
              <Pagination
                page={searchPage.page}
                totalPages={searchPage.totalPages}
                total={searchPage.total}
                onChange={(next) => {
                  setPage(next)
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
              />
            )}
            </>
          )
        ) : hasActiveFilters ? (
          <div className="empty-state">
            <span aria-hidden="true"><Icon name="search" size={26} /></span>
            <h3>{t('explore.noMatchesTitle')}</h3>
            <p>{t('explore.noMatchesBody')}</p>
            <button className="host-button empty-state-action" type="button" onClick={resetFilters}>
              {t('explore.resetFilters')}
            </button>
          </div>
        ) : (
          <div className="empty-state">
            <span aria-hidden="true"><Icon name="arch" size={26} /></span>
            <h3>{t('explore.noStaysTitle')}</h3>
            <p>{t('explore.noStaysBody')}</p>
            <button
              className="host-button empty-state-action"
              type="button"
              onClick={() => onNavigate('host')}
            >
              {t('explore.listPlace')}
            </button>
          </div>
        )}
      </section>
    </AppShell>
  )
}

export default ClientExplore
