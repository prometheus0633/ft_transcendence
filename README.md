*This project has been created as part of the 42 curriculum by obouchou, hamel-yo, ayhakimi, soer-ret, zaakrab.*

# ft_transcendence — Rent Right

## Description

**Rent Right** is a property rental platform. Hosts publish listings, guests
search them on a map, book stays and chat with hosts in real time, and
administrators moderate listings and users.

Main features:

- Accounts with email/password or Google sign-in, JWT access tokens and
  refresh tokens, password reset by email.
- Roles: guest, host, moderator and admin (the admin account is seeded from `.env`).
- Property listings with images, availability, a map view (Leaflet) and reviews.
- Bookings with an accept/decline flow for hosts and a full status history.
- Real-time chat between guests and hosts over WebSockets, with notifications.
- Listing moderation: hosts submit, admins approve, decline or take down.
- Privacy (GDPR): users can export their data and delete their account
  (confirmed by email), across every service.
- Interface in English, French and Arabic (right-to-left).
- Observability: Prometheus, Grafana, Alertmanager, the ELK stack for logs,
  a status page, and automated database/Grafana backups with a restore script.
- Privacy Policy (`/privacy`) and Terms of Service (`/terms`), linked from the
  footer of every screen and from the sign-up form, in all three languages.

## Instructions

### Prerequisites

- Docker with the Compose plugin (`docker compose`)
- `make`
- About 8 GB of free RAM (the ELK stack is the heaviest part)

### Run

```bash
make
```

On the first run this copies `.env.example` to `.env`, replaces every
password and secret placeholder with a random value
(`infrastructure/scripts/init-env.sh`) and starts every container. The
services refuse to start without their secrets: there are no fallback values
in the code. Then open **https://localhost:4430**. The certificate is
self-signed, so the browser asks you to accept it.

Edit `.env` to set real values before relying on these features:

| Variables | Needed for |
| --- | --- |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google sign-in |
| `SMTP_*` (optional) | By default every email (password reset, account deletion) is caught by the local Mailpit container. Point `SMTP_*` at a real server, or set `AUTH_GMAIL_OAUTH_ENABLED` + `GOOGLE_REFRESH_TOKEN`, to send real mail |
| `MAILPIT_UI_PASSWORD` | Login for the Mailpit inbox (`MAILPIT_UI_USER`, default `admin`) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` (12+ chars) | The seeded admin account. `make` sets `admin@rentright.local` and a random password on the first run |
| `AUTH_JWT_SECRET`, `INTERNAL_EVENTS_SECRET`, all `*_PASSWORD` | Replace every placeholder secret |

`.env` is ignored by Git and must never be committed.

### Useful commands

| Command | Effect |
| --- | --- |
| `make` / `make up` | Start the stack |
| `make up-d` | Rebuild images and start |
| `make down` | Stop the stack |
| `make logs` | Follow the logs |
| `make ps` | Container and health status |
| `make backup` | Take a backup now |
| `make status` | Status page API |
| `make fclean` | Stop and remove containers, volumes and dangling images |
| `make re` | `fclean` then start again |

### Admin and monitoring pages (through the gateway)

| URL | What |
| --- | --- |
| https://localhost:4430/admin | Admin dashboard (sign in as the seeded admin) |
| https://localhost:4430/grafana/ | Grafana dashboards (`GRAFANA_ADMIN_*` in `.env`) |
| https://localhost:4430/kibana/ | Kibana logs |
| https://localhost:4430/status/ | Status page |
| https://localhost:4430/mail/ | Mailpit inbox: every email the app sends, including password-reset and account-deletion links (`MAILPIT_UI_*` in `.env`) |

More detail: [Docs/Devops_docs/admin-and-observability.md](Docs/Devops_docs/admin-and-observability.md).

### Tests

The same checks run in GitHub Actions ([.github/workflows/ci.yml](.github/workflows/ci.yml)):

```bash
cd frontend && npm ci && npm run lint && npm run build
```

```bash
for s in auth booking chat property; do (cd backend/$s && mvn -B -ntp test) || break; done
```

## Technical stack

| Part | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, Leaflet |
| Backend | Java Spring Boot 3 microservices: `auth`, `property`, `booking`, `chat` (Spring Security, Spring Data JPA / Hibernate, Bean Validation, WebSocket, gRPC between chat and auth) |
| Database | PostgreSQL 17, schema managed with Flyway migrations |
| Gateway | Nginx (HTTPS, reverse proxy, WebSocket upgrade) |
| Monitoring | Prometheus, Alertmanager, Grafana, cAdvisor, node and postgres exporters |
| Logs | Elasticsearch, Logstash, Kibana |
| Operations | Status page, backup sidecar, Docker Compose healthchecks, Mailpit (local mail catcher) |
| CI | GitHub Actions |

Why this stack:

- **Spring Boot** gives each microservice a mature, batteries-included base:
  Spring Security for JWT and OAuth 2.0, Bean Validation for server-side input
  checks, Spring Data JPA (Hibernate) as the ORM, and Actuator/Micrometer for
  Prometheus metrics. Every service is built and deployed independently.
- **React + TypeScript + Vite**: typed components catch API mismatches at build
  time and Vite keeps the development loop fast.
- **Tailwind CSS 4** for utility styling, mapped onto the app's own design
  tokens (`frontend/src/tailwind.css`) so utilities follow the light/dark theme.
  The older screens still use the hand-written component stylesheet (`App.css`).
- **PostgreSQL + Flyway**: relational data (users, listings, bookings) with
  versioned, reviewable migrations per service.
- **Nginx** as the single HTTPS entry point: TLS termination, reverse proxy and
  WebSocket upgrade. Backend services are not published on the host; they are
  only reachable through the gateway on the internal Docker network.
- **Prometheus/Grafana and ELK**: the standard open-source tools for metrics and
  centralised logs, so the services can be operated and debugged as a whole.

### Architecture

```
browser ──HTTPS──► nginx :4430 ─┬─► frontend (React SPA)
                                ├─► auth      ─┐
                                ├─► property   │
                                ├─► booking    ├─► PostgreSQL
                                ├─► chat (WS) ─┘
                                └─► grafana / kibana / status page
```

## Database schema

One PostgreSQL instance. Each service owns its own tables:

| Service | Tables |
| --- | --- |
| auth | `users`, `refresh_tokens`, `password_reset_tokens`, `auth_exchange_codes`, `account_deletion_tokens` |
| property | `properties`, `property_images`, `property_booking_blocks`, `property_reviews` |
| booking | `bookings`, `booking_status_history`, `property_availability` |
| chat | `chat_conversations`, `chat_messages`, `chat_reads`, `notifications` |

Main relations (foreign keys inside each service):

- `users` 1─n `refresh_tokens`, `password_reset_tokens`, `auth_exchange_codes`, `account_deletion_tokens`
- `properties` 1─n `property_images`, `property_booking_blocks`, `property_reviews`
- `bookings` 1─n `booking_status_history`
- `chat_conversations` 1─n `chat_messages`, `chat_reads`

Across services, rows reference each other by id only (for example
`properties.owner_id`, `bookings.guest_id` → `users.id`, `bookings.property_id`
→ `properties.id`). Services never join each other's tables; they call each
other's APIs instead, so each one can evolve its schema on its own.

Passwords are stored as salted BCrypt hashes (`BCryptPasswordEncoder`), never
in plain text.

Migrations: `backend/<service>/src/main/resources/db/migration/`.

## Modules

Major modules are worth 2 points and minor modules 1 point.

| Module | Type | Points | Where / why | Members |
| --- | --- | --- | --- | --- |
| Use a framework for both frontend and backend | Major | 2 | React (frontend) and Spring Boot (backend) | obouchou, soer-ret, hamel-yo |
| Real-time features with WebSockets | Major | 2 | Live chat, typing/read state and live notifications (`backend/chat`, ticket-based WS auth) | obouchou |
| Advanced permissions system | Major | 2 | Guest / host / moderator / admin roles, admin user management, role-specific views and API rules | obouchou, zaakrab |
| Backend as microservices | Major | 2 | `auth`, `property`, `booking`, `chat`, each with its own database tables, talking over REST, gRPC and internal events | obouchou, hamel-yo, zaakrab |
| Log management with ELK | Major | 2 | Elasticsearch, Logstash, Kibana with retention and snapshots (`infrastructure/elk`) | ayhakimi |
| Use an ORM | Minor | 1 | Spring Data JPA / Hibernate in every service | zaakrab, hamel-yo, obouchou |
| Notification system | Minor | 1 | Booking, listing and moderation events produce stored and pushed notifications | obouchou |
| Advanced search | Minor | 1 | `GET /properties/search`: text, price range, guests and dates filters, sorting and pagination | obouchou, hamel-yo |
| File upload and management | Minor | 1 | Listing photos: upload with preview, limits and delete | obouchou |
| Multiple languages | Minor | 1 | English, French, Arabic (`frontend/src/i18n`) | obouchou, soer-ret |
| Right-to-left languages | Minor | 1 | Arabic switches the whole layout to RTL | obouchou, soer-ret |
| Remote authentication (OAuth 2.0) | Minor | 1 | Google sign-in | obouchou |
| Monitoring with Prometheus and Grafana | Minor | 1 | Metrics from every service, dashboards and alerts (`infrastructure/monitoring`) | ayhakimi, zaakrab |
| Health checks, status page and backups | Minor | 1 | Docker healthchecks, `/status/`, scheduled backups and restore script | soer-ret, zaakrab, obouchou |
| GDPR compliance | Minor | 1 | Data export, account deletion confirmed by email, across all services | obouchou |
| **Total** | | **20** | 14 required, the rest counts as bonus | |


## Team information

| Login | Role(s) | Responsibilities |
| --- | --- | --- |
| obouchou | Product Owner, Architect (Tech Lead) | Product vision and priorities, overall architecture (microservices, gateway, Docker setup), most of the backend services and the frontend integration |
| hamel-yo | Project Manager, Developer | Planning and follow-up of tasks between meetings, property and booking services |
| ayhakimi | Developer | DevOps: ELK stack (logs, dashboards, retention), Prometheus alerts and Grafana dashboards |
| soer-ret | Developer | Frontend screens and UI, status page and backups |
| zaakrab | Developer | Database design and Flyway migrations for every service, monitoring and status page |

## Project management

- **Split by feature.** Each member owned features end to end and touched
  several layers (frontend, backend, database, DevOps) instead of staying in one.
- **Meetings twice a week.** At each meeting the team reviewed progress, made
  the technical decisions, and set the tasks that had to be done before the
  next meeting.
- **Written design docs.** Each member wrote a document for their part: its
  architecture and what they needed from the others (API contracts, database
  tables, environment variables). Follow-up reports listed what had to be fixed.
- **Git workflow.** One branch per feature (`feat/backend-auth`,
  `feat/frontend`, `feat/devops`, …) merged into `main`, with GitHub Actions
  running the lint, build and tests.

## Individual contributions

- **obouchou**: initial project structure, `docker-compose.yml`, Makefile and
  the Nginx HTTPS gateway; the auth service (JWT, refresh tokens, Google
  OAuth 2.0, password reset); the chat service (WebSockets, notifications,
  gRPC call to auth); GDPR data export and account deletion across services;
  most of the React integration, roles/permissions and i18n (EN/FR/AR, RTL).
- **hamel-yo**: the property service and its tests (listings, images, search)
  and the first version of the booking service; merged the booking,
  property and auth services together.
- **ayhakimi**: the ELK stack (Elasticsearch, Logstash, Kibana with security,
  ILM and snapshot policies, auth service dashboards and automatic Kibana
  dashboard import), Prometheus alert rules and the infrastructure dashboard.
- **soer-ret**: frontend screens and UI work (layout, icons, booking
  messages), plus parts of the status page and the backup setup.
- **zaakrab**: database schema and Flyway migrations for auth, booking and
  chat (roles, cross-service alignment, documented in
  `backend/auth/src/main/resources/db/migration/DOC.md`), plus monitoring and
  status page work.

## Resources

- [Spring Boot reference](https://docs.spring.io/spring-boot/)
- [React documentation](https://react.dev/)
- [Vite guide](https://vite.dev/guide/)
- [PostgreSQL documentation](https://www.postgresql.org/docs/)
- [Prometheus](https://prometheus.io/docs/) and [Grafana](https://grafana.com/docs/) documentation
- [Elastic stack documentation](https://www.elastic.co/docs)

### Use of AI

AI tools were used to explain concepts and documentation, to help write and
run tests, to understand and fix errors, and to review code. Every piece of
code was read, understood and tested by the team member responsible for that
part.
