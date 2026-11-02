# Auth Service — Full Documentation

Authentication and identity service for the booking platform. This document is
the complete reference for the service: architecture, request lifecycle, data
model, configuration, the full API, the token/security model, error handling,
build/run/test instructions, and known gaps.

> Source of truth: everything below is derived from the code under
> `backend/auth/src`. When the code and this doc disagree, the code wins —
> please update this file in the same change.

---

## 1. Overview

| Property            | Value                                                        |
| ------------------- | ------------------------------------------------------------ |
| Name                | `auth`                                                       |
| Responsibility      | Registration, login, token issuance/rotation, logout, password recovery, and current-user profile/credential management |
| Framework           | Spring Boot 3.3.4 (Java 17)                                  |
| Internal port       | `8081`                                                       |
| Base path (service) | `/api/auth/*`, `/api/users/*`                                |
| Base path (browser) | `/api/v1/auth/*`, `/api/v1/users/*` (via the Nginx gateway)  |
| Datastore           | PostgreSQL (owns 3 tables; Flyway-managed schema)            |
| Auth model          | Stateless HS256 JWT access tokens + rotating opaque refresh tokens (httpOnly cookie) |
| Health              | `GET /actuator/health`                                       |

The service is **stateless** for request authorization: a valid access token
carries the user id, email, and role as signed claims, so protected endpoints
authorize without a database lookup. Only token *rotation* and profile
mutations touch the database.

---

## 2. Technology stack & dependencies

Declared in `pom.xml`:

- `spring-boot-starter-web` — REST controllers.
- `spring-boot-starter-security` — filter chain, `BCryptPasswordEncoder`.
- `spring-boot-starter-validation` — Jakarta Bean Validation on request DTOs.
- `spring-boot-starter-data-jpa` — repositories and entities.
- `spring-boot-starter-actuator` — `/actuator/health`, `/actuator/info`.
- `io.jsonwebtoken:jjwt-{api,impl,jackson}` 0.12.6 — JWT signing/parsing.
- `flyway-core` + `flyway-database-postgresql` — versioned schema migrations.
- `postgresql` (runtime) — JDBC driver.
- Test: `spring-boot-starter-test`, `spring-security-test`.

---

## 3. Package layout

```text
com.booking.auth
├── AuthApplication            # @SpringBootApplication entry point
├── config
│   ├── AuthProperties         # binds auth.* (JWT + cookie settings)
│   ├── SmtpProperties         # binds auth.smtp.* (mail provider, From, reset URL)
│   ├── GmailOAuthProperties   # binds auth.gmail.* (XOAUTH2 credentials)
│   ├── SmtpConfigurationValidator  # fails fast on a half-configured mailer
│   ├── GoogleOAuthConfig      # OAuth2 authorization-request repository
│   ├── PasswordConfig         # BCryptPasswordEncoder bean
│   └── SecurityConfig         # stateless filter chain + public routes
├── controller
│   ├── AuthController         # /api/auth/*  (register, login, refresh, logout, recovery, reset, google)
│   └── UserController         # /api/users/* (me, update profile, change password)
├── dto                        # request/response records + role validation
├── entity                     # User, RefreshToken, PasswordResetToken, AuthExchangeCode, Role
├── exception                  # ApiError + ApiException hierarchy + handler
├── notification               # PasswordResetNotifier + SMTP and Gmail XOAUTH2 adapters
├── repository                 # Spring Data JPA repositories
├── security                   # JwtService, filter, cookie factory, token hasher, Google success handler
└── service                    # AuthService, UserService, GoogleOAuthService (use cases)
```

Responsibility boundaries:

- Controllers are thin HTTP adapters — no business logic.
- Services (`AuthService`, `UserService`) hold the use cases and own
  transactions (`@Transactional`).
- `security.*` is cross-cutting: issuing/verifying JWTs, hashing opaque tokens,
  building the refresh cookie, and the request filter + 401 entry point.

---

## 4. Request lifecycle

Every request passes through the Spring Security filter chain configured in
`SecurityConfig`:

1. `JwtAuthenticationFilter` (a `OncePerRequestFilter`) runs before
   `UsernamePasswordAuthenticationFilter`. If an `Authorization: Bearer <jwt>`
   header is present and the context is not yet authenticated, it parses and
   verifies the token via `JwtService.parse(...)`.
   - On success it builds a `UsernamePasswordAuthenticationToken` whose
     principal is an `AuthenticatedUser(id, email, role)` and whose single
     authority is `ROLE_<role>` (e.g. `ROLE_CLIENT`).
   - On failure (`JwtException` / `IllegalArgumentException`) it clears the
     context and continues as anonymous — it never short-circuits with a 500.
2. Authorization rules decide the outcome:
   - The six `POST /api/auth/*` endpoints and the actuator health/info
     endpoints are `permitAll()`.
   - Every other request requires authentication (`anyRequest().authenticated()`).
3. Unauthenticated access to a protected route is handled by
   `RestAuthenticationEntryPoint`, which writes a JSON `401` body
   (`{"code":"UNAUTHENTICATED","message":"Authentication is required"}`).
4. Session management is `STATELESS` — no `HttpSession` is created.
5. CSRF and CORS are **disabled**: the API is token-based (no
   cookie-authenticated state-changing requests), and the browser talks to the
   service same-origin through the Nginx gateway. The refresh cookie is only
   read by the explicit `/auth/refresh` and `/auth/logout` endpoints.

---

## 5. Data model

Schema is created by Flyway (`src/main/resources/db/migration/V1__init.sql`)
and applied automatically at startup. Hibernate runs in `ddl-auto: validate`,
so Flyway is the single source of truth; the entity mappings are only validated
against it. Requires PostgreSQL 13+ (`gen_random_uuid()` is core in 13+; the
project runs PostgreSQL 17).

### 5.1 `users`

| Column          | Type           | Notes                                        |
| --------------- | -------------- | -------------------------------------------- |
| `id`            | `UUID` PK      | default `gen_random_uuid()`                  |
| `email`         | `VARCHAR(254)` | not null                                     |
| `display_name`  | `VARCHAR(80)`  | not null                                     |
| `password_hash` | `VARCHAR(100)` | not null; BCrypt hash                        |
| `role`          | `VARCHAR(20)`  | not null; `CLIENT` or `OWNER` in practice    |
| `avatar_url`    | `VARCHAR(512)` | nullable                                     |
| `created_at`    | `TIMESTAMPTZ`  | not null, default `now()`                    |
| `updated_at`    | `TIMESTAMPTZ`  | not null, default `now()`                    |

- Unique index `ux_users_email_lower` on `lower(email)` → one account per email
  regardless of casing. All lookups normalize the email to lowercase first.
- Entity: `entity/User.java`. Timestamps are managed by Hibernate
  `@CreationTimestamp` / `@UpdateTimestamp`.

### 5.2 `refresh_tokens`

| Column       | Type          | Notes                                   |
| ------------ | ------------- | --------------------------------------- |
| `id`         | `UUID` PK     | default `gen_random_uuid()`             |
| `user_id`    | `UUID`        | not null, FK → `users(id)` ON DELETE CASCADE |
| `token_hash` | `VARCHAR(64)` | not null; **SHA-256 hex of the raw token** |
| `expires_at` | `TIMESTAMPTZ` | not null                                |
| `created_at` | `TIMESTAMPTZ` | not null, default `now()`               |
| `revoked_at` | `TIMESTAMPTZ` | nullable; set when rotated/revoked      |

- Unique index `ux_refresh_tokens_hash` on `token_hash`; index
  `ix_refresh_tokens_user` on `user_id`.
- Only the hash is stored — a database leak cannot be replayed as a token.
- `RefreshToken.isActive(now)` ⇔ `revoked_at IS NULL AND expires_at > now`.

### 5.3 `password_reset_tokens`

| Column       | Type          | Notes                                   |
| ------------ | ------------- | --------------------------------------- |
| `id`         | `UUID` PK     | default `gen_random_uuid()`             |
| `user_id`    | `UUID`        | not null, FK → `users(id)` ON DELETE CASCADE |
| `token_hash` | `VARCHAR(64)` | not null; SHA-256 hex of the raw token  |
| `expires_at` | `TIMESTAMPTZ` | not null                                |
| `used_at`    | `TIMESTAMPTZ` | nullable; single-use marker             |
| `created_at` | `TIMESTAMPTZ` | not null, default `now()`               |

- Unique index `ux_password_reset_hash`; index `ix_password_reset_user`.
- `PasswordResetToken.isUsable(now)` ⇔ `used_at IS NULL AND expires_at > now`.
- TTL is 1 hour (`AuthService.RESET_TTL_SECONDS = 3600`).

### 5.4 `Role` enum

`VISITOR`, `CLIENT`, `OWNER`. `VISITOR` is the frontend's anonymous role and is
**never persisted**; public registration only accepts `CLIENT`; OWNER accounts require approved
onboarding.

---

## 6. API reference

Paths below are the **service-internal** paths (`/api/...`). Through the Nginx
gateway the browser uses the `/api/v1/...` prefix; the gateway strips `/v1`
before proxying (e.g. browser `POST /api/v1/auth/login` → service
`POST /api/auth/login`).

All request and response bodies are JSON (`Content-Type: application/json`).

### 6.1 Authentication endpoints (`AuthController`, public)

#### `POST /api/auth/register`

Create a new account, issue tokens, and set the refresh cookie.

Request body (`RegisterRequest`):

| Field         | Rules                                              |
| ------------- | -------------------------------------------------- |
| `email`       | required, valid email, ≤ 254 chars                 |
| `password`    | required, 8–72 chars                               |
| `displayName` | required, 3–80 chars                               |
| `role`        | required, `CLIENT` for public registration (`VISITOR` and `OWNER` rejected) |

```json
{
  "email": "ada@example.com",
  "password": "correct horse battery",
  "displayName": "Ada Lovelace",
  "role": "CLIENT"
}
```

Response `201 Created` (`AuthResponse`) + `Set-Cookie: refresh_token=...`:

```json
{
  "accessToken": "<jwt>",
  "expiresIn": 900,
  "user": {
    "id": "7b2e...",
    "email": "ada@example.com",
    "displayName": "Ada Lovelace",
    "role": "CLIENT",
    "avatarUrl": null,
    "createdAt": "2026-10-12T00:00:00Z"
  }
}
```

Errors: `409 EMAIL_IN_USE` (duplicate email), `400 VALIDATION_FAILED`.

#### `POST /api/auth/login`

Verify credentials, issue tokens, set the refresh cookie.

Request body (`LoginRequest`): `email` (required, valid email), `password`
(required).

Response `200 OK` — same `AuthResponse` shape as register, plus the refresh
cookie.

Errors: `401 INVALID_CREDENTIALS` (unknown email **or** wrong password — the
same response for both, to avoid revealing which emails exist),
`400 VALIDATION_FAILED`.

#### `POST /api/auth/refresh`

Rotate the refresh token and mint a new access token. Reads the refresh token
from the httpOnly cookie (`@CookieValue`, name from `auth.cookie-name`); no
request body.

Behavior: the presented refresh token is looked up by its hash, checked for
active status, **revoked**, and a brand-new refresh token is issued (new
`Set-Cookie`) alongside a fresh access token.

Response `200 OK` (`RefreshResponse`) + new refresh cookie:

```json
{ "accessToken": "<new-jwt>", "expiresIn": 900 }
```

Errors: `401 INVALID_TOKEN` (missing, unknown, expired, or already-rotated
token).

#### `POST /api/auth/logout`

Revoke the current refresh token and clear the cookie. Reads the refresh cookie;
no request body. Idempotent — a missing/blank cookie is a no-op.

Response `204 No Content` + `Set-Cookie` clearing the refresh cookie (max-age 0).

#### `POST /api/auth/recovery`

Begin password recovery. Request body (`RecoveryRequest`): `email` (required,
valid email).

Always responds `202 Accepted` whether or not the email is registered (no
account enumeration). When the account exists, any prior reset tokens are
invalidated and a new single-use token (1-hour TTL) is stored (hashed), then a
recovery email is sent through the configured provider (`AUTH_MAIL_PROVIDER`,
see §8.1) containing a link to `<AUTH_PASSWORD_RESET_URL>?token=<raw token>`.
The mail is sent *after* the transaction commits and a delivery failure is only
logged, so a mail outage never changes the response or rolls back the token.

Errors: `400 VALIDATION_FAILED` (e.g. malformed email).

#### `POST /api/auth/reset-password`

Consumes a single-use recovery token and sets the replacement password.

```json
{ "token": "<raw-reset-token>", "newPassword": "new-password" }
```

Response `204 No Content`. The token is marked used and all refresh tokens for
the account are revoked. Expired, unknown, or already-used tokens return
`401 INVALID_TOKEN`.

The SPA page at `/reset-password?token=…` (frontend `reset_password.tsx`) is the
target of the emailed link and calls this endpoint.

#### `GET /api/auth/google/authorize`

Starts the Google OAuth2 handshake. Responds `302` to
`/oauth2/authorization/google`, which redirects to Google with
`redirect_uri=<origin>/login/oauth2/code/google`.

#### `POST /api/auth/google/exchange`

Exchanges the single-use code handed to the SPA after a successful Google
login for tokens.

```json
{ "code": "<code from /auth/callback?code=...>" }
```

Response `200` with the same `AuthResponse` body as `/login` plus the refresh
cookie. Codes are hashed at rest, expire after 2 minutes and are single-use, so
a replayed code returns `401 INVALID_TOKEN`.

### 6.2 User endpoints (`UserController`, authenticated)

All require `Authorization: Bearer <access token>`. The user is resolved from
the token's subject, so there is no path/body user id to tamper with.

#### `GET /api/users/me`

Return the current user's profile (`UserResponse`).

```json
{
  "id": "7b2e...",
  "email": "ada@example.com",
  "displayName": "Ada Lovelace",
  "role": "CLIENT",
  "avatarUrl": null,
  "createdAt": "2026-10-12T00:00:00Z"
}
```

Errors: `401 UNAUTHENTICATED` (no/invalid token).

#### `PATCH /api/users/me`

Partial profile update (`UpdateProfileRequest`). Both fields optional; a `null`
field is left unchanged. A blank `avatarUrl` clears it to `null`.

| Field         | Rules                   |
| ------------- | ----------------------- |
| `displayName` | optional, 3–80 chars    |
| `avatarUrl`   | optional, ≤ 512 chars   |

Response `200 OK` with the updated `UserResponse`.

Errors: `400 VALIDATION_FAILED`, `401 UNAUTHENTICATED`.

#### `PUT /api/users/me/password`

Change password (`ChangePasswordRequest`). Verifies the current password first.

| Field             | Rules                 |
| ----------------- | --------------------- |
| `currentPassword` | required              |
| `newPassword`     | required, 8–72 chars  |

Response `204 No Content`.

Errors: `401 INVALID_CREDENTIALS` (wrong current password),
`400 VALIDATION_FAILED`, `401 UNAUTHENTICATED`.

Changing the password revokes all existing refresh tokens for the account.

### 6.3 Operational endpoints

- `GET /actuator/health` — liveness/readiness (Kubernetes-style probes enabled).
  Used by the Docker Compose healthcheck.
- `GET /actuator/info` — build/info (public).


---

## 7. Token & security model

### 7.1 Access token (stateless JWT)

- Produced by `JwtService.generateAccessToken(user)`.
- Algorithm: **HS256** (HMAC-SHA-256), signed with the `auth.secret` key
  (`Keys.hmacShaKeyFor(secret.getBytes(UTF-8))` — the secret must be ≥ 32 bytes
  for HS256).
- Claims:
  - `iss` — the configured issuer (`auth.issuer`, default `booking-auth`).
  - `sub` — the user id (UUID string).
  - `email` — the user's email.
  - `role` — `CLIENT` / `OWNER`.
  - `iat` / `exp` — issued-at and expiry; lifetime = `auth.access-ttl-seconds`
    (default 900 s = 15 min).
- Verified by `JwtService.parse(...)`, which checks the signature **and**
  requires the issuer to match, then returns an `AuthenticatedUser`.
- Downstream services can authorize purely from the signed claims (same shared
  secret), with no database round-trip.

### 7.2 Refresh token (opaque, rotating)

- Generated by `TokenHasher.generateToken()` — 32 bytes from `SecureRandom`,
  URL-safe Base64, no padding. The raw value is **never stored**.
- Stored as a SHA-256 hex digest (`TokenHasher.hash(...)`) in `refresh_tokens`.
- Delivered to the browser as an httpOnly cookie built by
  `RefreshCookieFactory`:
  - `HttpOnly` — not readable from JavaScript.
  - `Secure` — controlled by `auth.cookie-secure` (true behind the TLS gateway).
  - `SameSite=Strict`.
  - `Path` — `auth.cookie-path` (default `/api/v1/auth`), so the browser only
    replays it to the auth endpoints.
  - `Max-Age` — `auth.refresh-ttl-seconds` (default 1209600 s = 14 days);
    logout sends the same cookie with Max-Age 0 to clear it.
- **Rotation**: on every `/auth/refresh`, the presented token is revoked
  (`revoked_at` set) and a replacement is issued. A token can therefore be used
  at most once; replaying a rotated/stolen token fails with `401 INVALID_TOKEN`.

### 7.3 Password reset token

- Same opaque-random + SHA-256-at-rest scheme as refresh tokens, stored in
  `password_reset_tokens`, single-use (`used_at`), 1-hour TTL.
- Requesting recovery invalidates all of the user's prior unused reset tokens
  first (`invalidateAllForUser`).
- The raw token is passed only to the SMTP notifier; it is never logged or
  persisted.

### 7.4 Passwords

- Hashed with `BCryptPasswordEncoder` (`PasswordConfig`).
- The 72-char max on password inputs reflects BCrypt's input limit.
- `password_hash` is never serialized — `UserResponse` has no such field.

### 7.5 Secret management

- `auth.secret` defaults to a dev-only placeholder in `application.yml` and is
  overridden via `AUTH_JWT_SECRET` in Docker Compose. **It must be replaced
  with a real ≥ 32-byte secret in any real deployment.**
- Rotating the secret invalidates all outstanding access tokens (and makes
  existing refresh flows mint tokens under the new key).


---

## 8. Configuration

Bound into `AuthProperties` from the `auth.*` namespace (`application.yml`),
each overridable by an environment variable:

| Property               | Env var                      | Default                              | Meaning                               |
| ---------------------- | ---------------------------- | ------------------------------------ | ------------------------------------- |
| `auth.issuer`          | `AUTH_JWT_ISSUER`            | `booking-auth`                       | JWT `iss` claim (and required on parse) |
| `auth.secret`          | `AUTH_JWT_SECRET`            | dev-only placeholder                 | HS256 signing key (≥ 32 bytes)        |
| `auth.access-ttl-seconds`  | `AUTH_ACCESS_TTL_SECONDS`  | `900` (15 min)                     | Access-token lifetime                 |
| `auth.refresh-ttl-seconds` | `AUTH_REFRESH_TTL_SECONDS` | `1209600` (14 days)                | Refresh-token lifetime                |
| `auth.cookie-name`     | `AUTH_REFRESH_COOKIE_NAME`   | `refresh_token`                      | Refresh cookie name                   |
| `auth.cookie-secure`   | `AUTH_REFRESH_COOKIE_SECURE` | `false` (yml) / `true` (compose)     | `Secure` flag on the refresh cookie   |
| `auth.cookie-path`     | `AUTH_REFRESH_COOKIE_PATH`   | `/api/v1/auth`                       | Path scope of the refresh cookie      |

Datasource (also env-overridable):

| Property                     | Env vars                                                 | Default                                     |
| ---------------------------- | -------------------------------------------------------- | ------------------------------------------- |
| `spring.datasource.url`      | `SPRING_DATASOURCE_URL` / `DB_HOST`, `DB_PORT`, `DB_NAME` | `jdbc:postgresql://localhost:5432/booking` |
| `spring.datasource.username` | `SPRING_DATASOURCE_USERNAME` / `DB_USER`                 | `booking_user`                              |
| `spring.datasource.password` | `SPRING_DATASOURCE_PASSWORD` / `DB_PASSWORD`             | `password`                                  |
| `server.port`                | `PORT`                                                   | `8081`                                      |

Other fixed settings: `spring.jpa.open-in-view: false`,
`spring.jpa.hibernate.ddl-auto: validate`, Hibernate JDBC time zone `UTC`,
Flyway enabled at `classpath:db/migration`, and actuator (`health,prometheus`)
on the separate management port 9001 so metrics are never public.

In `docker-compose.yml` the service receives `DB_HOST/DB_PORT/DB_NAME/DB_USER/
DB_PASSWORD`, `AUTH_JWT_SECRET`, `AUTH_REFRESH_COOKIE_SECURE`, the Google
credentials and the mail settings from the project `.env`, and depends on
`postgres` being healthy.

### 8.1 Google sign-in and password-recovery delivery

Both features are configured entirely from `.env`.

**Google sign-in**

1. In the Google Cloud console create an OAuth 2.0 *Web application* client.
2. Authorised JavaScript origin: `https://localhost:4430`.
3. Authorised redirect URI: `https://localhost:4430/login/oauth2/code/google`
   (the callback is derived from the gateway origin via `X-Forwarded-*`).
4. Put the client id/secret in `.env` as `GOOGLE_CLIENT_ID` /
   `GOOGLE_CLIENT_SECRET`.
5. Optional: set `AUTH_GOOGLE_CALLBACK_URL` if the SPA is served somewhere
   other than `https://localhost:4430/auth/callback`.

The SPA's "Continue with Google" button opens `/api/v1/auth/google/authorize`;
after consent Google returns to the auth service, which redirects to
`/auth/callback?code=…`, and the SPA exchanges that code at
`/api/v1/auth/google/exchange`. Existing local accounts with the same verified
email are linked to the Google subject.

**Recovery mail** — `AUTH_MAIL_PROVIDER` selects the transport:

| Value  | Meaning | Required settings |
| ------ | ------- | ----------------- |
| `none` | Recovery is disabled; requests still return `202` and a warning is logged | — |
| `smtp` | SMTP with a username/password (Gmail + app password) | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_AUTH=true`, `SMTP_STARTTLS=true` |
| `gmail` | Gmail SMTP authenticated with an OAuth2 refresh token (XOAUTH2) | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` |

Gmail with an app password (simplest, no Google Cloud project needed beyond
enabling 2-Step Verification):

```sh
AUTH_MAIL_PROVIDER=smtp
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USERNAME=you@gmail.com
SMTP_PASSWORD=<16-character Google app password>
SMTP_AUTH=true
SMTP_STARTTLS=true
AUTH_SMTP_FROM=you@gmail.com                 # must match the Gmail account
AUTH_PASSWORD_RESET_URL=https://localhost:4430/reset-password
```

`SmtpConfigurationValidator` refuses to start the service when the selected
provider is only half-configured, instead of failing per request.

---

## 9. Error handling

Handled centrally by `GlobalExceptionHandler` (`@RestControllerAdvice`). All
errors share the `ApiError` JSON shape:

```json
{ "code": "STRING_CODE", "message": "Human readable", "fieldErrors": { "field": "msg" } }
```

`fieldErrors` is present only for validation failures (omitted/null otherwise).

| Scenario                                  | HTTP | `code`               | Source                              |
| ----------------------------------------- | ---- | -------------------- | ----------------------------------- |
| Duplicate email on register               | 409  | `EMAIL_IN_USE`       | `EmailAlreadyUsedException`         |
| Bad login / wrong current password        | 401  | `INVALID_CREDENTIALS`| `InvalidCredentialsException`       |
| Missing/expired/rotated refresh token     | 401  | `INVALID_TOKEN`      | `InvalidTokenException`             |
| Bean-validation failure on a request body | 400  | `VALIDATION_FAILED`  | `MethodArgumentNotValidException`   |
| Unauthenticated access to protected route | 401  | `UNAUTHENTICATED`    | `RestAuthenticationEntryPoint`      |
| Any uncaught exception                    | 500  | `INTERNAL_ERROR`     | generic handler (details not leaked)|

Domain exceptions extend `ApiException(status, code, message[, fieldErrors])`.
This shape matches the frontend's `ApiErrorBody` contract, so the client can
surface `fieldErrors` directly on form fields.


---

## 10. Known gaps / future work

These are intentional current limitations, visible in the code:

- **Recovery delivery needs an external mail account** (see §8.1). With
  `AUTH_MAIL_PROVIDER=none` the endpoint still answers `202` and logs a warning
  but sends nothing. Credentials must be supplied through deployment secrets
  and must not be committed.
- **Google is the only OAuth2 provider.** The success handler validates
  `email_verified` and links accounts by verified email; other providers would
  need their own registration block plus a handler branch.
- **Rate limiting is local-memory** (10 attempts per minute per client IP for
  registration, login, and recovery). A distributed deployment must also
  enforce limits at the gateway or with shared storage.

---

## 11. Build, run & test

### Local (Maven)

From `backend/auth`:

```sh
mvn spring-boot:run          # run against the datasource in application.yml
mvn test                     # unit tests
mvn package                  # build the executable jar (target/*.jar)
```

### Docker (service only)

Multi-stage build (`Dockerfile`): Maven + Temurin 17 to build, Temurin 17 JRE
to run as a non-root `spring` user, exposing `8081`.

### Docker Compose (recommended)

From the repository root:

```sh
docker compose up --build auth postgres   # auth + its database
docker compose up -d --build              # whole stack incl. gateway
```

Through the gateway the endpoints are reachable at
`https://localhost:4430/api/v1/auth/*` and `.../api/v1/users/*`.

### Tests in the codebase

- `JwtServiceTest` — token round-trip, rejection of a token signed with a
  different secret, and rejection of an expired token.
- `AuthServiceTest` — duplicate-email rejection, token issuance on
  register/login, wrong-password rejection, refresh rotation, expired/missing
  refresh rejection, and silent recovery for unknown emails.

### Quick manual smoke test (through the gateway)

```sh
# Register (also stores the refresh cookie in cookies.txt)
curl -sk -c cookies.txt -X POST https://localhost:4430/api/v1/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"ada@example.com","password":"password123","displayName":"Ada","role":"CLIENT"}'

# Call an authenticated endpoint with the returned access token
curl -sk https://localhost:4430/api/v1/users/me -H "Authorization: Bearer <accessToken>"

# Rotate using the refresh cookie
curl -sk -b cookies.txt -c cookies.txt -X POST https://localhost:4430/api/v1/auth/refresh
```
