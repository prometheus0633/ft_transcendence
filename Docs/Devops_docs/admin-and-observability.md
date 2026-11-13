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

## Logs

- **Alloy** (`grafana/alloy`) reads every container's stdout/stderr through the
  read-only Docker socket and labels it with `service` (Compose service name),
  `container` and `level`.
- **Loki** (`grafana/loki`) stores it on the `loki_data` volume for
  `LOKI_RETENTION` (default `168h`).
- Grafana has a provisioned `loki` datasource and a **Logs** dashboard
  (uid `ft-logs`): volume by level, errors per service, and a searchable log
  stream. Free-form queries: Grafana → Explore → loki, e.g.
  `{service="property"} |= "property_rejected"`.
- The services log moderation and booking events as `key=value` lines
  (`property_submitted`, `property_approved`, `property_rejected`,
  `booking_created`, `booking_accepted`, …) so they are easy to filter.
- The status page also checks Loki (`/ready`) and Alloy (`/-/ready`).
