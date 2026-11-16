# Admin account, listing review and observability

## Admin account

The auth service creates the platform administrator at startup from `.env`:

| Variable | Meaning |
| --- | --- |
| `ADMIN_EMAIL` | Login email. Empty disables seeding. |
| `ADMIN_PASSWORD` | At least 12 characters. Change it and restart `auth` to rotate it. |
| `ADMIN_NAME` | Display name (default `Platform admin`). |

If an account with that email already exists it is promoted to `ADMIN` and its
password is synced. Nobody can register as `ADMIN` through the API.

Sign in on the normal login page. Admins get an **Admin** entry in the sidebar
(`/admin`).

## Listing review

```
host: Submit for review ──► PENDING_REVIEW ──admin approves──► PUBLISHED
                                   │                               │
                            admin declines                  admin takes down
                                   ▼                               ▼
                               REJECTED ◄──────────────────────────┘
                     (reason shown to the host; edit and resubmit)
```

- Hosts can withdraw a submission (back to `DRAFT`).
- Listings that were `PUBLISHED` before migration `V6__property_moderation.sql`
  stay live.
- API (ADMIN role, enforced in each service):
  - `GET /api/v1/admin/properties[?status=PENDING_REVIEW]`
  - `POST /api/v1/admin/properties/{id}/approve`
  - `POST /api/v1/admin/properties/{id}/decline` `{ "reason": "…" }` (5–500 chars)
  - `GET /api/v1/admin/bookings`

## Admin dashboard

| Tab | What it shows |
| --- | --- |
| Review queue | Submitted listings with photos, host, price and facts; approve or decline with a reason. |
| Listings | Every listing with status filters, search, decline notes and take-down. |
| Reservations | Every booking: listing, guest, host, dates, total, status. |
| Operations | Live health from the status page (`/status/api/status`, every 15 s) and links to every Grafana dashboard. |

Grafana has its own login (`GRAFANA_ADMIN_USER` / `GRAFANA_ADMIN_PASSWORD`).

## Metrics

All four Spring services expose `/actuator/prometheus` on the unpublished
management port `9001`; Prometheus scrapes them as `spring-auth`, `spring-chat`,
`spring-property` and `spring-booking`, so they appear in **Application
Services** and the existing HTTP/JVM alerts.

Business metrics (dashboard **Rent Right — Business**, uid `ft-business`):

| Metric | Type | Labels |
| --- | --- | --- |
| `rentright_properties` | gauge | `status` |
| `rentright_property_submissions_total` | counter | |
| `rentright_property_moderation_total` | counter | `decision` = approved / rejected |
| `rentright_reviews_posted_total` | counter | |
| `rentright_bookings` | gauge | `status` |
| `rentright_booking_events_total` | counter | `event` = created / accepted / declined / cancelled |

Alert `ListingReviewBacklog` fires when more than 10 listings wait over 2 hours.

## Logs (ELK)

- The Spring services (auth, chat, property, booking) write to the console and
  also ship every event as JSON over TCP to **Logstash**
  (`logstash-logback-encoder`, see `backend/*/src/main/resources/logback-spring.xml`).
- Logstash normalises `service` / `level` / `message`, tags exceptions and
  redacts bearer tokens and passwords, then writes to **Elasticsearch**
  (`app-logs-YYYY.MM.dd`).
- **Kibana** at `https://localhost:4430/kibana/` (login `elastic` /
  `ELASTIC_PASSWORD`) has the **Application logs** and **Errors** dashboards;
  Discover for free-form search, e.g. `service:property and message:property_rejected`.
- Retention: ILM deletes indices after `ELK_LOG_RETENTION` (7d). Archiving: a
  daily snapshot of `app-logs-*` kept `ELK_SNAPSHOT_RETENTION` (30d).
- The services log moderation and booking events as `key=value` lines
  (`property_submitted`, `property_approved`, `property_rejected`,
  `booking_created`, `booking_accepted`, …) so they are easy to filter.
- Details: `infrastructure/elk/README.md`. The status page checks all three.
