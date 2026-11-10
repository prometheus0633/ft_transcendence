import { useDeferredValue, useMemo, useState } from 'react'
import AppShell, { type ShellSection } from '../components/AppShell'
import BenguerirMap from '../components/BenguerirMap'
import PropertyCard, { PropertyCardSkeleton } from '../components/PropertyCard'
import { useLiveResource } from '../hooks/useLiveResource'
import { listProperties, type Property } from '../services/propertyService'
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

type Filter = 'All stays' | 'Budget friendly' | 'Family ready' | 'Available today'
type ExploreView = 'list' | 'map'
type SortOrder = 'newest' | 'price-low' | 'price-high' | 'guests'

const filters: Filter[] = ['All stays', 'Budget friendly', 'Family ready', 'Available today']

const sortLabels: Record<SortOrder, string> = {
  newest: 'Newest first',
  'price-low': 'Price: low to high',
  'price-high': 'Price: high to low',
  guests: 'Most guests',
}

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
  // The catalog refreshes in the background, so a stay published or booked
  // by someone else appears without reloading the page.
  const {
    data,
    error,
    isLoading,
    reload,
  } = useLiveResource(() => listProperties({ fresh: true }), {
    intervalMs: 60_000,
    fallbackError: 'Unable to load stays right now. Please try again in a moment.',
  })
  const properties = useMemo(() => data ?? [], [data])

  const [search, setSearch] = useState('')
  const [activeFilter, setActiveFilter] = useState<Filter>('All stays')
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest')
  const [isDateFilterOpen, setIsDateFilterOpen] = useState(false)
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [appliedDates, setAppliedDates] = useState({ from: '', to: '' })
  const [exploreView, setExploreView] = useState<ExploreView>('list')
  const today = todayInputValue()
  // Typing stays responsive while a long list re-filters.
  const deferredSearch = useDeferredValue(search)

  // "Budget friendly" follows the catalog: the cheaper half of what is listed.
  const budgetLimit = useMemo(() => medianPrice(properties), [properties])

  const visibleProperties = useMemo(() => {
    const query = deferredSearch.trim().toLowerCase()

    const matches = properties.filter((property) => {
      const matchesSearch =
        !query ||
        `${property.title} ${property.address} ${property.description ?? ''}`
          .toLowerCase()
          .includes(query)
      if (!matchesSearch) return false

      const availability = getPropertyAvailability(property)
      if (appliedDates.from && !coversRange(availability, appliedDates.from, appliedDates.to)) {
        return false
      }

      if (activeFilter === 'Budget friendly') return getPricePerNight(property) <= budgetLimit
      if (activeFilter === 'Family ready') return property.maxGuests >= 3
      if (activeFilter === 'Available today') {
        return availability.some((range) => range.startDate <= today && range.endDate > today)
      }
      return true
    })

    const sorted = [...matches]
    if (sortOrder === 'price-low') {
      sorted.sort((a, b) => getPricePerNight(a) - getPricePerNight(b))
    } else if (sortOrder === 'price-high') {
      sorted.sort((a, b) => getPricePerNight(b) - getPricePerNight(a))
    } else if (sortOrder === 'guests') {
      sorted.sort((a, b) => b.maxGuests - a.maxGuests)
    } else {
      sorted.sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')))
    }
    return sorted
  }, [properties, deferredSearch, activeFilter, appliedDates, sortOrder, budgetLimit, today])

  const hasActiveFilters =
    Boolean(search.trim()) || activeFilter !== 'All stays' || Boolean(appliedDates.from)

  const dateError =
    dateFrom && dateTo && dateTo <= dateFrom
      ? 'The end date must be after the start date.'
      : dateFrom && dateFrom < today
        ? 'Choose today or a later start date.'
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
    setActiveFilter('All stays')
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
        <div className="welcome-row">
          <div>
            <p className="explore-eyebrow">FIND YOUR NEXT STAY</p>
            <h1>
              Make room for <em>living.</em>
            </h1>
            <p className="explore-intro">
              Discover apartments from verified hosts and book your next stay with confidence.
            </p>
          </div>
          <div className="welcome-sparkle" aria-hidden="true">
            ✦
          </div>
        </div>

        <label className="explore-search">
          <span aria-hidden="true">⌕</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by title, city or street"
            aria-label="Search stays"
          />
          {search && (
            <button className="search-clear" type="button" onClick={() => setSearch('')}>
              Clear
            </button>
          )}
        </label>

        <div className="filter-row">
          <div className="category-row" aria-label="Stay filters">
            {filters.map((filter) => (
              <button
                className={activeFilter === filter ? 'category active' : 'category'}
                key={filter}
                type="button"
                aria-pressed={activeFilter === filter}
                title={
                  filter === 'Budget friendly' && budgetLimit > 0
                    ? `${formatMoney(budgetLimit)} per night or less`
                    : undefined
                }
                onClick={() => setActiveFilter(filter)}
              >
                {filter}
              </button>
            ))}
          </div>
          <button
            className={appliedDates.from ? 'date-filter-button active' : 'date-filter-button'}
            type="button"
            aria-expanded={isDateFilterOpen}
            onClick={() => setIsDateFilterOpen((open) => !open)}
          >
            ◫{' '}
            {appliedDates.from
              ? `${formatDate(appliedDates.from)} → ${formatDate(appliedDates.to)}`
              : 'Dates'}
          </button>
        </div>

        {isDateFilterOpen && (
          <div className="date-filter-panel">
            <label>
              Check in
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
              Check out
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
                Apply dates
              </button>
              <button className="availability-clear" type="button" onClick={clearDates}>
                Clear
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
            <p className="explore-eyebrow">CURATED FOR YOU</p>
            <h2>{activeFilter === 'All stays' ? 'Popular stays' : activeFilter}</h2>
          </div>
          <div className="results-toolbar">
            <span className="results-count" aria-live="polite">
              {isLoading
                ? 'Loading…'
                : `${visibleProperties.length} ${visibleProperties.length === 1 ? 'stay' : 'stays'}`}
            </span>
            <label className="sort-select">
              <span className="sr-only">Sort stays</span>
              <select
                value={sortOrder}
                onChange={(event) => setSortOrder(event.target.value as SortOrder)}
              >
                {(Object.keys(sortLabels) as SortOrder[]).map((order) => (
                  <option value={order} key={order}>
                    {sortLabels[order]}
                  </option>
                ))}
              </select>
            </label>
            <div className="view-switcher" aria-label="Choose results view">
              <button
                className={exploreView === 'list' ? 'view-switch active' : 'view-switch'}
                type="button"
                aria-pressed={exploreView === 'list'}
                onClick={() => setExploreView('list')}
              >
                List
              </button>
              <button
                className={exploreView === 'map' ? 'view-switch active' : 'view-switch'}
                type="button"
                aria-pressed={exploreView === 'map'}
                onClick={() => setExploreView('map')}
              >
                Map
              </button>
            </div>
          </div>
        </section>

        {isLoading ? (
          <div className="experience-grid" aria-busy="true" aria-label="Loading stays">
            {Array.from({ length: 8 }, (_, index) => (
              <PropertyCardSkeleton key={index} />
            ))}
          </div>
        ) : error ? (
          <div className="empty-state">
            <span aria-hidden="true">!</span>
            <h3>Stays could not be loaded</h3>
            <p>{error}</p>
            <button
              className="host-button empty-state-action"
              type="button"
              onClick={() => void reload()}
            >
              Try again
            </button>
          </div>
        ) : visibleProperties.length > 0 ? (
          exploreView === 'map' ? (
            <BenguerirMap properties={visibleProperties} onOpenProperty={onOpenProperty} />
          ) : (
            <div className="experience-grid">
              {visibleProperties.map((property, index) => (
                <PropertyCard
                  key={property.id}
                  property={property}
                  index={index}
                  saved={savedIds.includes(String(property.id))}
                  onOpen={() => onOpenProperty(String(property.id))}
                  onToggleSave={() => onToggleSaved(property.id)}
                />
              ))}
            </div>
          )
        ) : hasActiveFilters ? (
          <div className="empty-state">
            <span aria-hidden="true">⌕</span>
            <h3>No stays match those filters</h3>
            <p>Try another search, a different filter or clear the dates.</p>
            <button className="host-button empty-state-action" type="button" onClick={resetFilters}>
              Reset filters
            </button>
          </div>
        ) : (
          <div className="empty-state">
            <span aria-hidden="true">⌂</span>
            <h3>No stays are published yet</h3>
            <p>Be the first host in Benguerir — it takes about a minute to list a place.</p>
            <button
              className="host-button empty-state-action"
              type="button"
              onClick={() => onNavigate('host')}
            >
              List your place
            </button>
          </div>
        )}
      </section>
    </AppShell>
  )
}

export default ClientExplore
