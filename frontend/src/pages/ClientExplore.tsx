import { useEffect, useMemo, useState } from 'react'
import { logout } from '../services/authService'
import { listProperties, type Property } from '../services/propertyService'
import { listConversations, type Conversation } from '../services/chatService'
import NotificationBell from '../components/NotificationBell'
import '../App.css'
import propertyPlaceholder from '../assets/hero.png'
import type { AuthUser } from '../services/authService'

type Apartment = {
  id: string | number
  title: string
  category: string
  location: string
  price: string
  image: string
  images: string[]
  availability: Array<{ startDate: string; endDate: string }>
  ownerUsername: string
  description?: string
}

const categories = ['All apartments', 'City stays', 'Coastal stays', 'Budget stays']

const demoConversations: Conversation[] = [
  {
    id: 'demo-maria-home',
    peerName: 'maria_home',
    lastMessage: 'The apartment is available this weekend.',
    lastMessageAt: new Date().toISOString(),
    unreadCount: 2,
  },
  {
    id: 'demo-ocean-host',
    peerName: 'ocean_host',
    lastMessage: 'Thank you for your interest in the apartment.',
    lastMessageAt: new Date().toISOString(),
    unreadCount: 0,
  },
  {
    id: 'demo-medina-living',
    peerName: 'medina_living',
    lastMessage: 'I can answer any questions about the property.',
    lastMessageAt: new Date().toISOString(),
    unreadCount: 1,
  },
]

function getPropertyImage(property: Property) {
  return getPropertyImages(property)[0] ?? ''
}

function getPropertyImages(property: Property) {
  return (property.images ?? []).flatMap((image) => {
    if (typeof image === 'string') return [image]
    if (typeof image === 'object' && image !== null) {
      const value = image as { url?: unknown; imageUrl?: unknown }
      if (typeof value.url === 'string') return [value.url]
      if (typeof value.imageUrl === 'string') return [value.imageUrl]
    }
    return []
  })
}

function apartmentAvailability(apartment: Apartment) {
  return apartment.availability
}

function toApartment(property: Property): Apartment {
  const images = getPropertyImages(property)
  return {
    id: property.id,
    title: property.title,
    category: 'Apartments',
    location: property.address,
    price: `$${property.pricePerNight}`,
    image: getPropertyImage(property) || propertyPlaceholder,
    images: images.length > 0 ? images : [propertyPlaceholder],
    availability: (property.availability ?? []).flatMap((entry) => {
      if (typeof entry !== 'object' || entry === null) return []
      const value = entry as {
        availableFrom?: unknown
        availableTo?: unknown
      }
      return typeof value.availableFrom === 'string' && typeof value.availableTo === 'string'
        ? [{ startDate: value.availableFrom, endDate: value.availableTo }]
        : []
    }),
    ownerUsername: String(property.ownerId ?? property.hostId ?? 'property host'),
    description: property.description,
  }
}

function formatDateInput(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function getTodayInputValue() {
  return formatDateInput(new Date())
}

function getTomorrowInputValue() {
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  return formatDateInput(tomorrow)
}

function getNextDateInputValue(value: string) {
  const nextDate = new Date(`${value}T12:00:00`)
  nextDate.setDate(nextDate.getDate() + 1)
  return formatDateInput(nextDate)
}

function limitDateYear(value: string) {
  const [year, month, day] = value.split('-')
  if (!month || !day) {
    return value.slice(0, 4)
  }
  return `${year.slice(0, 4)}-${month}-${day}`
}

type ClientExploreProps = {
  user: AuthUser | null
  onLogout: () => void
  onProfile: () => void
  onProperty: (property: Apartment) => void
}

function ClientExplore({ user, onLogout, onProfile, onProperty }: ClientExploreProps) {
  const [activeCategory, setActiveCategory] = useState('All apartments')
  const [search, setSearch] = useState('')
  const [saved, setSaved] = useState<Array<string | number>>([])
  const [notice, setNotice] = useState('')
  const [isAvailabilityFilterOpen, setIsAvailabilityFilterOpen] = useState(false)
  const [availabilityStart, setAvailabilityStart] = useState('')
  const [availabilityEnd, setAvailabilityEnd] = useState('')
  const [appliedAvailability, setAppliedAvailability] = useState({ start: '', end: '' })
  const [apartments, setApartments] = useState<Apartment[]>([])
  const [isLoadingProperties, setIsLoadingProperties] = useState(true)
  const [propertyError, setPropertyError] = useState('')
  const [isChatOpen, setIsChatOpen] = useState(false)
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [isLoadingChats, setIsLoadingChats] = useState(false)
  const [chatError, setChatError] = useState('')
  const displayName = user?.displayName ?? user?.username ?? user?.email ?? 'Your profile'
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')

  useEffect(() => {
    let isMounted = true
    listProperties()
      .then((properties) => {
        if (isMounted) setApartments(properties.map(toApartment))
      })
      .catch(() => {
        if (isMounted) setPropertyError('Unable to load properties right now.')
      })
      .finally(() => {
        if (isMounted) setIsLoadingProperties(false)
      })
    return () => {
      isMounted = false
    }
  }, [])
  const availabilityDateError =
    (availabilityStart && availabilityStart < getTodayInputValue()) ||
    (availabilityEnd &&
      (availabilityEnd < getTodayInputValue() ||
        (availabilityStart && availabilityEnd <= availabilityStart)))
      ? 'Invalid date. Choose today or later, with an end date after the start date.'
      : ''

  const visibleExperiences = useMemo(() => {
    const query = search.trim().toLowerCase()
    return apartments.filter((apartment) => {
      const matchesCategory =
        activeCategory === 'All apartments' ||
        (activeCategory === 'City stays' && apartment.location.includes('Casablanca')) ||
        (activeCategory === 'Coastal stays' && apartment.location.includes('Agadir')) ||
        (activeCategory === 'Budget stays' && Number(apartment.price.slice(1)) < 90)
      const matchesSearch =
        !query ||
        `${apartment.title} ${apartment.location}`
          .toLowerCase()
          .includes(query)
      const matchesAvailability =
        !appliedAvailability.start ||
        (apartmentAvailability(apartment).some(({ startDate, endDate }) =>
          startDate <= appliedAvailability.start && endDate >= appliedAvailability.end,
        ))
      return matchesCategory && matchesSearch && matchesAvailability
    })
  }, [activeCategory, apartments, appliedAvailability, search])

  function toggleSaved(id: string | number) {
    setSaved((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    )
  }

  function applyAvailabilityFilter() {
    const today = getTodayInputValue()
    if (
      !availabilityStart ||
      !availabilityEnd ||
      availabilityStart < today ||
      availabilityEnd <= availabilityStart
    ) {
      setNotice('Choose a start date today or later, and an end date after it.')
      return
    }

    setAppliedAvailability({ start: availabilityStart, end: availabilityEnd })
    setIsAvailabilityFilterOpen(false)
    setNotice(`Showing apartments available from ${availabilityStart} to ${availabilityEnd}.`)
  }

  function clearAvailabilityFilter() {
    setAvailabilityStart('')
    setAvailabilityEnd('')
    setAppliedAvailability({ start: '', end: '' })
    setIsAvailabilityFilterOpen(false)
    setNotice('Showing all apartments.')
  }

  async function toggleChat() {
    const willOpen = !isChatOpen
    setIsChatOpen(willOpen)
    if (!willOpen || conversations.length > 0) return

    setIsLoadingChats(true)
    setChatError('')
    try {
      const response = await listConversations()
      setConversations(response.items.length > 0 ? response.items : demoConversations)
    } catch {
      setConversations(demoConversations)
      setChatError('Demo conversations are shown because the chat service is unavailable.')
    } finally {
      setIsLoadingChats(false)
    }
  }

  return (
    <div className="explore-page">
      <NotificationBell />
      <aside className="explore-sidebar">
        <a className="explore-logo" href="#" aria-label="Rent Right home">
          <span className="explore-logo-mark">✦</span>
          <span>Rent Right</span>
        </a>

        <nav className="explore-nav" aria-label="Main navigation">
          <a className="nav-item active" href="#explore">
            <span>⌕</span> Explore
          </a>
          <a className="nav-item" href="#bookings">
            <span>▣</span> My bookings
          </a>
          <a className="nav-item" href="#saved">
            <span>♡</span> Saved
            {saved.length > 0 && <small>{saved.length}</small>}
          </a>
          <button
            className={appliedAvailability.start ? 'nav-item nav-button active' : 'nav-item nav-button'}
            type="button"
            onClick={() => setIsAvailabilityFilterOpen((current) => !current)}
            aria-expanded={isAvailabilityFilterOpen}
          >
            <span>◫</span> Available dates
          </button>
          <button
            className={isChatOpen ? 'nav-item nav-button active' : 'nav-item nav-button'}
            type="button"
            onClick={toggleChat}
            aria-expanded={isChatOpen}
          >
            <span>◌</span> Chat
          </button>
          {isChatOpen && (
            <div className="chat-popover" role="dialog" aria-label="Your conversations">
              <strong>Conversations</strong>
              {isLoadingChats ? (
                <p className="chat-empty">Loading chats…</p>
              ) : chatError ? (
                <p className="chat-error" role="alert">{chatError}</p>
              ) : conversations.length === 0 ? (
                <p className="chat-empty">You have not talked with an owner yet.</p>
              ) : (
                <div className="chat-list">
                  {conversations.map((conversation) => (
                    <button className="chat-item" type="button" key={conversation.id}>
                      <span className="chat-avatar">
                        {conversation.peerName.slice(0, 1).toUpperCase()}
                      </span>
                      <span className="chat-item-content">
                        <strong>{conversation.peerName}</strong>
                        <small>{conversation.lastMessage || 'No messages yet'}</small>
                      </span>
                      {conversation.unreadCount > 0 && (
                        <em>{conversation.unreadCount}</em>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {isAvailabilityFilterOpen && (
            <div className="availability-filter">
              <label>
                Start date
                <input
                  type="date"
                  value={availabilityStart}
                  min={getTodayInputValue()}
                  onChange={(event) => {
                    const value = limitDateYear(event.target.value)
                    setAvailabilityStart(value)
                    if (availabilityEnd && value >= availabilityEnd) {
                      setAvailabilityEnd('')
                    }
                  }}
                />
              </label>
              <label>
                End date
                <input
                  type="date"
                  value={availabilityEnd}
                  min={availabilityStart ? getNextDateInputValue(availabilityStart) : getTomorrowInputValue()}
                  onChange={(event) => setAvailabilityEnd(limitDateYear(event.target.value))}
                />
              </label>
              {availabilityDateError && (
                <p className="date-error" role="alert">{availabilityDateError}</p>
              )}
              <button className="availability-apply" type="button" onClick={applyAvailabilityFilter}>
                Show available
              </button>
              {appliedAvailability.start && (
                <button className="availability-clear" type="button" onClick={clearAvailabilityFilter}>
                  Clear dates
                </button>
              )}
            </div>
          )}
        </nav>

        <div className="sidebar-bottom">
          <a className="nav-item" href="#help">
            <span>?</span> Help center
          </a>
          <button className="profile-button" type="button" onClick={onProfile}>
            <span className="avatar">{initials}</span>
            <span>
              <strong>{displayName}</strong>
              <small>View profile</small>
            </span>
            <span className="profile-chevron">⌄</span>
          </button>
          <button
            className="logout-button"
            type="button"
            onClick={async () => {
              try {
                await logout()
              } finally {
                onLogout()
              }
            }}
          >
            <span aria-hidden="true">↪</span> Log out
          </button>
        </div>
      </aside>

      <main className="explore-main" id="explore">
        <section className="explore-content">
          <div className="welcome-row">
            <div>
              <p className="explore-eyebrow">FIND YOUR NEXT STAY</p>
              <h1>Make room for <em>living.</em></h1>
              <p className="explore-intro">
                Discover comfortable apartments and book your next stay with confidence.
              </p>
            </div>
            <div className="welcome-sparkle" aria-hidden="true">✦</div>
          </div>

          <label className="explore-search">
            <span aria-hidden="true">⌕</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search apartments or locations"
              aria-label="Search apartments"
            />
            <kbd>⌘ K</kbd>
          </label>

          <div className="category-row" aria-label="Apartment categories">
            {categories.map((category) => (
              <button
                className={activeCategory === category ? 'category active' : 'category'}
                key={category}
                type="button"
                onClick={() => setActiveCategory(category)}
              >
                {category}
              </button>
            ))}
          </div>

          <section className="section-heading">
            <div>
              <p className="explore-eyebrow">CURATED FOR YOU</p>
              <h2>Popular apartments</h2>
            </div>
            <button
              className="see-all"
              type="button"
              onClick={() => {
                setActiveCategory('All apartments')
                setSearch('')
                setNotice('Showing all apartments')
              }}
            >
              See all <span>→</span>
            </button>
          </section>

          {isLoadingProperties ? (
            <div className="empty-state"><p>Loading apartments…</p></div>
          ) : propertyError ? (
            <p className="error-message" role="alert">{propertyError}</p>
          ) : visibleExperiences.length > 0 ? (
            <div className="experience-grid">
              {visibleExperiences.map((apartment) => {
                const isSaved = saved.includes(apartment.id)
                return (
                  <article className="experience-card" key={apartment.id}>
                    <div className="experience-art">
                      <button
                        className="property-image-button"
                        type="button"
                        onClick={() => onProperty(apartment)}
                        aria-label={`View details for ${apartment.title}`}
                      >
                        <img src={apartment.image} alt={apartment.title} />
                      </button>
                      <button
                        className={isSaved ? 'save-button saved' : 'save-button'}
                        type="button"
                        aria-label={isSaved ? `Remove ${apartment.title} from saved` : `Save ${apartment.title}`}
                        onClick={() => toggleSaved(apartment.id)}
                      >
                        {isSaved ? '♥' : '♡'}
                      </button>
                    </div>
                    <div className="experience-details">
                      <p className="card-category">{apartment.category}</p>
                      <h3>{apartment.title}</h3>
                      <div className="card-meta">
                        <span>⌖ {apartment.location}</span>
                        <span>★ Entire apartment</span>
                      </div>
                      <div className="card-footer">
                        <strong>{apartment.price} <small>/ night</small></strong>
                        <div className="card-actions">
                          <button
                            className="card-icon-button"
                            type="button"
                            aria-label={`Chat about ${apartment.title}`}
                            title="Chat with host"
                            onClick={() => setNotice(`Chat for ${apartment.title} will open here.`)}
                          >
                            ◌
                          </button>
                          <button
                            className="book-button"
                            type="button"
                            onClick={() => onProperty(apartment)}
                          >
                            Rent now
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          ) : (
            <div className="empty-state">
              <span>⌕</span>
              <h3>No apartments found</h3>
              <p>Try a different search or browse all apartments.</p>
            </div>
          )}

          {notice && (
            <p className="explore-notice" role="status">
              {notice}
            </p>
          )}
        </section>
      </main>
    </div>
  )
}

export default ClientExplore