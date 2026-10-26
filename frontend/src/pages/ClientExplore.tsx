import { useMemo, useState } from 'react'
import '../App.css'

type Experience = {
  title: string
  host: string
  category: string
  date: string
  location: string
  price: string
  color: string
  icon: string
}

const experiences: Experience[] = [
  {
    title: 'Sunset Kayaking',
    host: 'Maya’s Outdoor Club',
    category: 'Outdoors',
    date: 'Sat, Jun 15 · 5:30 PM',
    location: 'Marina Bay',
    price: '$35',
    color: 'blue',
    icon: '◒',
  },
  {
    title: 'Street Food Tour',
    host: 'Taste the City',
    category: 'Food & drink',
    date: 'Sun, Jun 16 · 12:00 PM',
    location: 'Downtown',
    price: '$28',
    color: 'orange',
    icon: '✦',
  },
  {
    title: 'Beginner Pottery',
    host: 'Clay House Studio',
    category: 'Creative',
    date: 'Wed, Jun 19 · 6:00 PM',
    location: 'Arts District',
    price: '$42',
    color: 'purple',
    icon: '◉',
  },
  {
    title: 'Rooftop Yoga',
    host: 'Breathe Together',
    category: 'Wellness',
    date: 'Fri, Jun 21 · 8:00 AM',
    location: 'North Terrace',
    price: '$20',
    color: 'green',
    icon: '✿',
  },
]

const categories = ['All experiences', 'Outdoors', 'Food & drink', 'Creative', 'Wellness']

function ClientExplore() {
  const [activeCategory, setActiveCategory] = useState('All experiences')
  const [search, setSearch] = useState('')
  const [saved, setSaved] = useState<string[]>([])
  const [notice, setNotice] = useState('')

  const visibleExperiences = useMemo(() => {
    const query = search.trim().toLowerCase()
    return experiences.filter((experience) => {
      const matchesCategory =
        activeCategory === 'All experiences' || experience.category === activeCategory
      const matchesSearch =
        !query ||
        `${experience.title} ${experience.host} ${experience.location}`
          .toLowerCase()
          .includes(query)
      return matchesCategory && matchesSearch
    })
  }, [activeCategory, search])

  function toggleSaved(title: string) {
    setSaved((current) =>
      current.includes(title)
        ? current.filter((item) => item !== title)
        : [...current, title],
    )
  }

  return (
    <div className="explore-page">
      <aside className="explore-sidebar">
        <a className="explore-logo" href="#" aria-label="Gather home">
          <span className="explore-logo-mark">✦</span>
          <span>gather</span>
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
        </nav>

        <div className="sidebar-bottom">
          <a className="nav-item" href="#help">
            <span>?</span> Help center
          </a>
          <button className="profile-button" type="button">
            <span className="avatar">JD</span>
            <span>
              <strong>Jamie Davis</strong>
              <small>View profile</small>
            </span>
            <span className="profile-chevron">⌄</span>
          </button>
        </div>
      </aside>

      <main className="explore-main" id="explore">
        <header className="explore-header">
          <div className="mobile-logo">
            <span className="explore-logo-mark">✦</span> gather
          </div>
          <div className="header-actions">
            <button className="icon-button" type="button" aria-label="Notifications">
              ♧
            </button>
            <button className="header-avatar" type="button" aria-label="Open profile">
              JD
            </button>
          </div>
        </header>

        <section className="explore-content">
          <div className="welcome-row">
            <div>
              <p className="explore-eyebrow">DISCOVER SOMETHING NEW</p>
              <h1>Make room for <em>memories.</em></h1>
              <p className="explore-intro">
                Find experiences, meet people, and do more of what you love.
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
              placeholder="Search experiences, places, or hosts"
              aria-label="Search experiences"
            />
            <kbd>⌘ K</kbd>
          </label>

          <div className="category-row" aria-label="Experience categories">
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
              <h2>Popular near you</h2>
            </div>
            <button
              className="see-all"
              type="button"
              onClick={() => {
                setActiveCategory('All experiences')
                setSearch('')
                setNotice('Showing all experiences')
              }}
            >
              See all <span>→</span>
            </button>
          </section>

          {visibleExperiences.length > 0 ? (
            <div className="experience-grid">
              {visibleExperiences.map((experience) => {
                const isSaved = saved.includes(experience.title)
                return (
                  <article className="experience-card" key={experience.title}>
                    <div className={`experience-art ${experience.color}`}>
                      <span className="art-icon">{experience.icon}</span>
                      <button
                        className={isSaved ? 'save-button saved' : 'save-button'}
                        type="button"
                        aria-label={isSaved ? `Remove ${experience.title} from saved` : `Save ${experience.title}`}
                        onClick={() => toggleSaved(experience.title)}
                      >
                        {isSaved ? '♥' : '♡'}
                      </button>
                    </div>
                    <div className="experience-details">
                      <p className="card-category">{experience.category}</p>
                      <h3>{experience.title}</h3>
                      <p className="card-host">with {experience.host}</p>
                      <div className="card-meta">
                        <span>◷ {experience.date}</span>
                        <span>⌖ {experience.location}</span>
                      </div>
                      <div className="card-footer">
                        <strong>{experience.price} <small>/ person</small></strong>
                        <button
                          className="book-button"
                          type="button"
                          onClick={() => setNotice(`${experience.title} is ready to book`)}
                        >
                          Book now
                        </button>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          ) : (
            <div className="empty-state">
              <span>⌕</span>
              <h3>No experiences found</h3>
              <p>Try a different search or browse all experiences.</p>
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