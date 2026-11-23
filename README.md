*This project has been created as part of the 42 curriculum by obouchou, hamel-yo, ayhakimi, soer-ret, zaakrab.*

# ft_transcendence — Rent Right

## Description

**Rent Right** is a property rental platform. Hosts publish listings, guests
search them on a map, book stays and chat with hosts in real time, and
administrators moderate listings and users.

Key features: email/password and Google sign-in, four roles (guest, host,
moderator, admin), listings with photos and a map, bookings with a host
accept/decline flow, real-time chat and notifications, listing moderation,
GDPR data export and deletion, three languages including right-to-left Arabic,
and full observability (metrics, logs, status page, backups). The complete
list, with who built each feature, is in [Features](#features).

## Instructions

### Prerequisites

- Docker Engine 24 or newer with the Compose v2 plugin (`docker compose`);
  tested with Docker 29.10 and Compose 5.8
- GNU `make`
- Free port 4430 on the host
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

## Features

| Feature | What it does | Members |
| --- | --- | --- |
| Sign-up and login | Email and password (BCrypt), JWT access tokens with rotating refresh tokens, password reset by email | obouchou, zaakrab (users schema) |
| Google sign-in | OAuth 2.0 authorization-code flow with Google | obouchou |
| Roles and permissions | Guest, host, moderator, admin; role-based API rules and screens; admins edit roles and delete users | obouchou, zaakrab |
| Listings | Hosts create, edit, publish and delete listings with photos, price, guests and availability | hamel-yo, obouchou |
| Moderation | Hosts submit listings; moderators and admins approve, decline with a reason, or take them down | obouchou |
| Search and map | Text, price, guests and date filters, sorting, pagination; Leaflet map of Benguerir | obouchou, hamel-yo |
| Bookings | Guests request stays; hosts accept or decline; cancellations; full status history | hamel-yo, obouchou, zaakrab |
| Reviews | Guests rate and review a stay after it ends; average rating on each listing | obouchou |
| Real-time chat | Guest–host conversations over WebSockets with typing and read state | obouchou |
| Notifications | Every create, update and delete event is stored and pushed live to the people concerned | obouchou |
| Profiles | View and edit display name, change password, recent activity | obouchou, soer-ret |
| GDPR | Export all personal data from every service; account deletion confirmed by an emailed link; confirmation emails | obouchou |
| Languages | English, French, Arabic with full right-to-left layout; light and dark themes | obouchou, soer-ret |
| Responsive UI | Desktop sidebar, phone top bar; Tailwind CSS utilities on the design tokens | soer-ret, obouchou |
| Legal pages | Privacy Policy and Terms of Service in three languages, linked from every footer and the sign-up form | obouchou |
| HTTPS gateway | Single Nginx entry point with TLS, reverse proxy and WebSocket upgrade | obouchou |
| Logs | ELK stack with dashboards, retention and snapshots | ayhakimi |
| Metrics and alerts | Prometheus, exporters, Grafana dashboards, Alertmanager rules | ayhakimi, zaakrab |
| Status page and backups | Live component status, daily verified backups, restore procedure | soer-ret, zaakrab, obouchou |
| CI | GitHub Actions: lint, build and tests for every part | obouchou |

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

Key fields and types (all ids are `uuid`, all timestamps `timestamptz`):

| Table | Key fields |
| --- | --- |
| `users` | `id`, `email` (unique), `display_name`, `password_hash` (BCrypt), `role` (`CLIENT`, `OWNER`, `MODERATOR`, `ADMIN`), `google_subject`, `created_at` |
| `properties` | `id`, `owner_id`, `title`, `description` (text), `address`, `price_per_night` (numeric), `max_guests` (int), `status` (`DRAFT`, `PENDING_REVIEW`, `PUBLISHED`, `REJECTED`), `rating_average`, `review_count`, `moderation_note`, `version` (optimistic locking) |
| `property_images` | `id`, `property_id` → `properties`, `image_url` (text), `display_order` (int) |
| `property_reviews` | `id`, `property_id` → `properties`, `booking_id`, `guest_id`, `rating` (int 1–5), `comment` (text) |
| `bookings` | `id`, `property_id`, `guest_id`, `check_in` / `check_out` (date), `guest_count` (int), `total_amount` (numeric), `currency`, `status` |
| `booking_status_history` | `id`, `booking_id` → `bookings`, `old_status`, `new_status`, `changed_by`, `created_at` |
| `chat_conversations` | `id`, `participant_one`, `participant_two`, `property_id` |
| `chat_messages` | `id`, `conversation_id` → `chat_conversations`, `sender_id`, `body` (≤ 4000 chars), `client_message_id` |
| `notifications` | `id`, `user_id`, `type`, `data` (JSON text), `read_at` |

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

Major modules are worth 2 points and minor modules 1 point (module names as in
the subject, version 21.2).

| Module | Type | Pts | Why we chose it | How it is implemented | Members |
| --- | --- | --- | --- | --- | --- |
| Use a framework for both the frontend and backend | Major | 2 | A rental platform has many screens and services; frameworks give routing, security and data access out of the box | React 19 + TypeScript (Vite) frontend; Spring Boot 3 in every backend service | obouchou, soer-ret, hamel-yo |
| Real-time features using WebSockets | Major | 2 | Guests and hosts must see messages, bookings and moderation decisions instantly | `chat` service WebSocket endpoint; single-use tickets for auth; pushes messages, typing/read state, notifications and live listing updates; the client reconnects and shows a banner while offline | obouchou |
| Advanced permissions system | Major | 2 | A marketplace has clearly different actors | Roles guest/host/moderator/admin in the JWT; Spring Security rules in every service plus ownership checks; admin screen to view, edit roles and delete users; role-specific navigation | obouchou, zaakrab |
| Backend as microservices | Major | 2 | Accounts, listings, bookings and chat change at different speeds and scale differently | Four Spring Boot services with their own tables and a single responsibility; REST between them, gRPC from chat to auth, internal events protected by a shared secret | obouchou, hamel-yo, zaakrab |
| Infrastructure for log management using ELK | Major | 2 | Four services are impossible to debug from separate container logs | Logstash collects JSON logs from every service into Elasticsearch; Kibana dashboards; `app-logs-policy` deletes logs after 7 days and `daily-snapshots` archives them for 30; every component needs a login | ayhakimi |
| Monitoring system with Prometheus and Grafana | Major | 2 | We need to see load, errors and resource use before users do | Prometheus scrapes the services, cAdvisor, node and Postgres exporters; 6 custom Grafana dashboards; 9 alert rules sent to Alertmanager; Grafana behind a login | ayhakimi, zaakrab |
| Use an ORM for the database | Minor | 1 | Safe, typed data access and fewer hand-written queries | Spring Data JPA / Hibernate entities and repositories in every service; Flyway migrations | zaakrab, hamel-yo, obouchou |
| A complete notification system | Minor | 1 | Users must know when something that concerns them is created, changed or deleted | Services publish events for every create/update/delete (users, listings, photos, availability, reviews, bookings, messages); `chat` stores them per user and pushes them live; bell with unread count, mark-as-read and clear | obouchou |
| Advanced search | Minor | 1 | Guests must find a stay quickly | `GET /properties/search` with text, price range, guests and dates filters, five sort orders and pagination | obouchou, hamel-yo |
| File upload and management | Minor | 1 | Listings need photos | Multi-photo upload with previews, client and server validation (image type, size, count), owner-only access, delete; images only, see [Known limitations](#known-limitations) | obouchou |
| Support for multiple languages | Minor | 1 | Users in Morocco read French, Arabic and English | i18n system with English, French and Arabic dictionaries for every UI string, including the legal pages; language switcher | obouchou, soer-ret |
| Right-to-left (RTL) language support | Minor | 1 | Arabic is read right to left | Switching to Arabic sets `dir="rtl"`; logical CSS properties mirror the whole layout | obouchou, soer-ret |
| Remote authentication with OAuth 2.0 | Minor | 1 | Faster sign-up without a new password | Google OAuth 2.0 authorization-code flow in the `auth` service, exchanged for our own tokens | obouchou |
| Health check and status page system with automated backups and disaster recovery | Minor | 1 | The platform must stay observable and recoverable | Healthchecks on every container; status page at `/status/`; daily checksummed backups; restore procedure in [infrastructure/backup/README.md](infrastructure/backup/README.md) | soer-ret, zaakrab, obouchou |
| GDPR compliance features | Minor | 1 | Users own their personal data | Data export gathered from every service as readable JSON; account deletion confirmed by an emailed link; confirmation emails for exports and deletions | obouchou |
| **Total** | | **21** | 14 required; the extra points count as bonus (maximum 5) | | |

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
- **Tools.** GitHub (repository, feature branches, pull requests, Actions),
  shared design documents per part, and the follow-up reports.
- **Communication.** In-person meetings twice a week for decisions and task
  planning; the shared design documents and reports between meetings.

## Individual contributions

- **obouchou**: initial project structure, `docker-compose.yml`, Makefile and
  the Nginx HTTPS gateway; the auth service (JWT, refresh tokens, Google
  OAuth 2.0, password reset); the chat service (WebSockets, notifications,
  gRPC call to auth); GDPR data export and account deletion across services;
  most of the React integration, roles/permissions and i18n (EN/FR/AR, RTL).
  *Challenges:* authenticating WebSockets without putting the JWT in the URL
  (solved with short-lived single-use tickets); the gRPC link between chat and
  auth; deleting a user consistently in four services (each service exposes an
  internal erase endpoint and auth coordinates them).
- **hamel-yo**: the property service and its tests (listings, images, search)
  and the first version of the booking service; merged the booking,
  property and auth services together.
  *Challenges:* services written separately did not agree on ids and payloads;
  merging them meant aligning the API contracts and the shared user ids.
- **ayhakimi**: the ELK stack (Elasticsearch, Logstash, Kibana with security,
  ILM and snapshot policies, auth service dashboards and automatic Kibana
  dashboard import), Prometheus alert rules and the infrastructure dashboard.
  *Challenges:* enabling Elasticsearch security (separate users for Kibana and
  Logstash) and making the dashboards import automatically on a fresh start.
- **soer-ret**: frontend screens and UI work (layout, icons, booking
  messages), plus parts of the status page and the backup setup.
  *Challenges:* keeping the layout consistent across screen sizes and in the
  right-to-left Arabic version.
- **zaakrab**: database schema and Flyway migrations for auth, booking and
  chat (roles, cross-service alignment, documented in
  `backend/auth/src/main/resources/db/migration/DOC.md`), plus monitoring and
  status page work.
  *Challenges:* the role values in the auth migrations did not match the code
  (an extra `client` role) and the booking tables were missing columns other
  services needed; both were fixed with new migrations (for example
  `V6__align_cross_service_schema.sql`) instead of editing old ones.

## Known limitations

- File upload accepts images only (PNG, JPEG, WebP, GIF), stored in the
  database; documents are not supported.
- The TLS certificate is self-signed, so the browser shows a warning on the
  first visit.
- Google sign-in needs real `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` values
  in `.env`; they are never committed.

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
