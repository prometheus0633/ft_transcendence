*This project has been created as part of the 42 curriculum by TODO_login1, TODO_login2, TODO_login3, TODO_login4, TODO_login5.*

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

## Instructions

### Prerequisites

- Docker with the Compose plugin (`docker compose`)
- `make`
- About 8 GB of free RAM (the ELK stack is the heaviest part)

### Run

```bash
make
```

On the first run this copies `.env.example` to `.env` and starts every
container. Then open **https://localhost:4430**. The certificate is
self-signed, so the browser asks you to accept it.

Edit `.env` to set real values before relying on these features:

| Variables | Needed for |
| --- | --- |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google sign-in |
| `AUTH_SMTP_ENABLED` + `SMTP_*`, or `AUTH_GMAIL_OAUTH_ENABLED` + `GOOGLE_REFRESH_TOKEN` | Password reset and account deletion emails |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` (12+ chars) | The seeded admin account |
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
| Frontend | React 19, TypeScript, Vite, Leaflet |
| Backend | Java Spring Boot microservices: `auth`, `property`, `booking`, `chat` |
| Database | PostgreSQL 17, schema managed with Flyway migrations |
| Gateway | Nginx (HTTPS, reverse proxy, WebSocket upgrade) |
| Monitoring | Prometheus, Alertmanager, Grafana, cAdvisor, node and postgres exporters |
| Logs | Elasticsearch, Logstash, Kibana |
| Operations | Status page, backup sidecar, Docker Compose healthchecks |
| CI | GitHub Actions |

Why this stack: TODO — explain your choices (for example Spring Boot for
service separation and security, React + Vite for a fast typed frontend).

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

Migrations: `backend/<service>/src/main/resources/db/migration/`.

## Modules

TODO — list every module you claim, its type (major/minor), its points, and
who worked on it. Check each against the subject. Example layout:

| Module | Type | Points | Members |
| --- | --- | --- | --- |
| TODO | Major | 2 | TODO |

## Team information

| Login | Role(s) | Responsibilities |
| --- | --- | --- |
| TODO_login1 | TODO (Product Owner / Project Manager / Tech Lead / Developer) | TODO |
| TODO_login2 | TODO | TODO |
| TODO_login3 | TODO | TODO |
| TODO_login4 | TODO | TODO |
| TODO_login5 | TODO | TODO |

## Project management

TODO — how you split the work, how often you met, which tools you used
(for example GitHub issues and pull requests, Discord).

## Individual contributions

TODO — what each member built, and the problems they ran into and solved.

## Resources

- [Spring Boot reference](https://docs.spring.io/spring-boot/)
- [React documentation](https://react.dev/)
- [Vite guide](https://vite.dev/guide/)
- [PostgreSQL documentation](https://www.postgresql.org/docs/)
- [Prometheus](https://prometheus.io/docs/) and [Grafana](https://grafana.com/docs/) documentation
- [Elastic stack documentation](https://www.elastic.co/docs)
- TODO — add the articles and tutorials you used

### Use of AI

TODO — describe honestly which tasks AI tools were used for (for example
code review, debugging, CI setup, writing tests or documentation) and which
parts of the project.
