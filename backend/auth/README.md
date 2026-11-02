# Auth service

Spring Boot service for authentication and identity. It listens on port `8081`
and exposes its readiness endpoint at `/actuator/health`.

## Package layout

```text
com.booking.auth
├── config       # Spring and application configuration
├── controller   # HTTP/API adapters
├── dto          # Request and response models
├── entity       # Persistence entities
├── exception    # Domain and API exception handling
├── repository   # Persistence access
├── security     # Authentication and authorization configuration
└── service      # Application use cases
```

## Local development

From this directory:

```sh
mvn spring-boot:run
```

The service expects PostgreSQL settings from `application.yml` or environment
variables. From the repository root, `docker compose up --build auth postgres`
starts the service with the shared development database.

## Endpoints

Public (no access token required):

- `POST /api/auth/register` — create a CLIENT account; OWNER accounts require
  approved onboarding. Returns an
  access token + public profile and sets the refresh cookie.
- `POST /api/auth/login` — verify credentials; returns an access token +
  public profile and sets the refresh cookie.
- `POST /api/auth/refresh` — rotate the refresh cookie and return a new access
  token.
- `POST /api/auth/logout` — revoke the current refresh token and clear the cookie.
- `POST /api/auth/recovery` — begin password recovery (always `202`, no account
  enumeration).
- `POST /api/auth/reset-password` — consume a recovery token and set a new
  password; revokes existing refresh sessions.
- `POST /api/auth/reset-password` — consume a reset token and set a new
  password; invalidates all refresh tokens for the account.

Authenticated (require `Authorization: Bearer <access token>`):

- `GET /api/users/me` — current user's profile.
- `PATCH /api/users/me` — update `displayName` / `avatarUrl`.
- `PUT /api/users/me/password` — change password (verifies the current one).
  Changing the password revokes all refresh tokens.

- `GET /actuator/health` reports service health.

Google sign-in is available at `GET /api/auth/google/authorize`; the backend
callback redirects to the frontend with a short-lived one-time code (never a
JWT). Exchange it with `POST /api/auth/google/exchange` and
`{"code":"..."}` to receive the normal response and refresh cookie. Configure
`GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` as deployment secrets and
register `https://<auth-host>/login/oauth2/code/google` with Google. Verified
accounts match by immutable subject or link by verified email. Codes are
SHA-256 hashed, expire after two minutes, and are single-use.

## Tokens

- Access tokens are stateless HS256 JWTs (subject = user id; `email` and `role`
  claims). Lifetime is configured by `auth.access-ttl-seconds` (default 15 min).
- Refresh tokens are opaque random values delivered as an httpOnly, SameSite
  cookie. Only their SHA-256 hash is stored, and they are **rotated** on every
  refresh — the presented token is revoked and a new one issued.
- Passwords are stored as BCrypt hashes and are never included in API responses.
- Recovery tokens are single-use, expire after one hour, and are delivered by
  email without being logged. Delivery happens after the transaction commits
  and a mail failure is only logged, so `/recovery` always answers `202`.
- Google sign-in returns a single-use, 2-minute code to the SPA, which
exchanges it for tokens at `/api/v1/auth/google/exchange`.

## Configuration

`auth.*` settings (see `application.yml`) are environment-overridable:
`AUTH_JWT_SECRET` (required in real deployments, min 32 bytes), `AUTH_JWT_ISSUER`,
`AUTH_ACCESS_TTL_SECONDS`, `AUTH_REFRESH_TTL_SECONDS`,
`AUTH_REFRESH_COOKIE_NAME`, `AUTH_REFRESH_COOKIE_SECURE`,
`AUTH_REFRESH_COOKIE_PATH`, `AUTH_MAIL_PROVIDER`, `AUTH_SMTP_FROM`, and
`AUTH_PASSWORD_RESET_URL`.

`AUTH_MAIL_PROVIDER` picks the recovery-mail transport: `none` (default;
nothing is sent), `smtp` (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`,
`SMTP_PASSWORD` — e.g. Gmail with an app password) or `gmail` (Gmail SMTP with
`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`).

Google sign-in uses the same `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`, with
`https://localhost:4430/login/oauth2/code/google` registered as the authorised
redirect URI. Credentials must be supplied through deployment secrets and must
not be committed to source control. See DOCUMENTATION.md §8.1 for the full
setup.

## Database

The service owns three tables, created by Flyway migrations under
`src/main/resources/db/migration` (applied automatically at startup):

- `users` — accounts (UUID id, case-insensitive unique email, nullable unique
  Google subject, role, bcrypt hash).
- `refresh_tokens` — rotating refresh tokens (hashed, revocable).
- `password_reset_tokens` — single-use reset tokens (hashed).
- `auth_exchange_codes` — short-lived, single-use OAuth handoffs (hashed).

Hibernate runs in `validate` mode: Flyway is the single source of truth for the
schema. Requires PostgreSQL (uses `gen_random_uuid()`, built into PostgreSQL 13+).
