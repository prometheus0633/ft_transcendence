# Auth and Chat Services

Reference for the `auth` and `chat` Spring Boot services in this repository.

Last updated: 2026-10-26

---

## 1. Overview

| | Auth service | Chat service |
| :--- | :--- | :--- |
| Responsibility | Accounts, credentials, access/refresh tokens, profiles, identity lookups | Conversations, messages, read state, real-time delivery |
| HTTP port | `8081` (internal) | `8083` (internal) |
| gRPC port | `9091` (internal) | none |
| Public gateway prefix | `https://<host>:4430/api/v1/auth/*`, `/api/v1/users/*` | `https://<host>:4430/api/conversations/*`, `/api/chat/*`, `/api/v1/ws/chat` |
| Database | `users`, `refresh_tokens`, `password_reset_tokens`, `auth_exchange_codes` | `chat_conversations`, `chat_messages`, `chat_reads` |
| Unit tests | `mvn test` in `backend/auth` | `mvn test` in `backend/chat` |

Both services share PostgreSQL and the JWT signing secret, but own separate tables and Flyway
histories (`auth_flyway_schema_history`, `chat_flyway_schema_history`).

```
Browser / client
      |
      | HTTPS :4430
      v
   nginx gateway
      |                      gRPC :9091
      +--> auth :8081  <-------------------+
      |                                    |
      +--> chat :8083  --------------------+
      |         |
      +--> postgres :5432
```

- Auth is the source of truth for identity. It exposes an internal gRPC `IdentityService`.
- Chat stores only user UUIDs. It does not have a cross-service foreign key to `users`.
- Chat verifies access tokens locally with the shared JWT secret, and calls auth's gRPC service
  when it needs a display name or an authoritative token check.
- nginx terminates TLS; service ports are not published to the host in `docker-compose.yml`.

---

## 2. Shared conventions

- IDs are UUIDs.
- Timestamps are UTC `Instant`s and serialize as ISO-8601 strings.
- JSON is used for all REST bodies.
- Auth errors use `{ "code", "message", "fieldErrors" }`.
- Chat application errors use `{ "code", "message" }`. Framework-level chat errors such as malformed
  JSON use Spring Boot's default error body.
- Collection responses are either a plain array or a page object:
  `{ "items": [...], "total": n, "page": n, "pageSize": n }`.
- Protected REST endpoints expect `Authorization: Bearer <accessToken>`.
- Health endpoints are `/actuator/health` on each service. They are available inside the Docker
  network but are not routed by nginx.

---

## 3. Auth service

### 3.1 Responsibilities

- Register and authenticate users.
- Issue short-lived JWT access tokens and rotating refresh tokens.
- Manage the httpOnly refresh cookie.
- Manage profiles and passwords.
- Handle Google OAuth sign-in and exchange codes.
- Provide internal identity lookups over gRPC.
- Rate-limit unauthenticated auth endpoints.

### 3.2 Configuration

Key settings from `backend/auth/src/main/resources/application.yml`:

| Property / env var | Default | Meaning |
| :--- | :--- | :--- |
| `PORT` | `8081` | HTTP port |
| `AUTH_GRPC_PORT` | `9091` | gRPC identity port |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | local `booking` DB | PostgreSQL connection |
| `AUTH_JWT_SECRET` | dev-only fallback | HMAC signing secret; must be at least 32 bytes outside local dev |
| `AUTH_JWT_ISSUER` | `booking-auth` | JWT `iss` claim; must match chat |
| `AUTH_ACCESS_TTL_SECONDS` | `900` | Access-token lifetime (15 min) |
| `AUTH_REFRESH_TTL_SECONDS` | `1209600` | Refresh-token lifetime (14 days) |
| `AUTH_REFRESH_COOKIE_NAME` | `refresh_token` | Refresh cookie name |
| `AUTH_REFRESH_COOKIE_SECURE` | `false` | Add `Secure` to the refresh cookie |
| `AUTH_REFRESH_COOKIE_PATH` | `/api/v1/auth` | Cookie path scope |
| `AUTH_ENV` | `production` in compose | Environment label used by configuration validation |
| `AUTH_SMTP_*`, `SMTP_*` | compose-provided | Password-recovery email delivery |
| `AUTH_GMAIL_OAUTH_*`, `GOOGLE_*` | compose-provided | Google OAuth / Gmail delivery |
| `AUTH_PASSWORD_RESET_URL` | `https://localhost:4430/reset-password` | Base URL embedded in recovery emails |

In production, always set a strong `AUTH_JWT_SECRET`, a correct `AUTH_JWT_ISSUER`, and
`AUTH_REFRESH_COOKIE_SECURE=true` when the public origin is HTTPS.

### 3.3 Data model

| Table | Purpose | Important constraints |
| :--- | :--- | :--- |
| `users` | Account and profile | Unique lower-case email; unique lower-case display name (V5) |
| `refresh_tokens` | Rotating refresh tokens | Stores SHA-256 hash only, expiry, revocation time |
| `password_reset_tokens` | Single-use recovery tokens | Stores SHA-256 hash, expiry, used time |
| `auth_exchange_codes` | Short-lived OAuth handoff codes | Hashed, 120-second lifetime, single use |

`users` fields: `id`, `email`, `display_name`, `password_hash`, `role`, `google_subject`,
`avatar_url`, `created_at`, `updated_at`.

Roles are `CLIENT`, `OWNER`, `ADMIN`. Public registration accepts `CLIENT` only; the HTTP request
validation restricts the role, even though the persistence layer supports all three.

Passwords are hashed with BCrypt. Refresh and recovery tokens are 32 random bytes encoded
URL-safe; only their SHA-256 digest is stored.

### 3.4 REST API

Public gateway paths are shown. nginx strips `/v1` before forwarding to the service, so the
upstream paths are `/api/auth/*` and `/api/users/*`.

#### Registration

`POST /api/v1/auth/register`

```json
{
  "email": "alice@example.com",
  "password": "password123",
  "displayName": "Alice",
  "role": "CLIENT"
}
```

- `201 Created` with `AuthResponse` and `Set-Cookie: refresh_token=...`.
- Validation: email max 254; password 8–72; display name 3–80 **after trimming**.
- Duplicate email → `409 EMAIL_IN_USE`.
- Duplicate display name, case-insensitive → `409 DISPLAY_NAME_IN_USE`.
- Display name shorter than 3 after trimming → `400 INVALID_DISPLAY_NAME`.
- Rate-limited after too many attempts → `429 RATE_LIMITED`.

`AuthResponse`:

```json
{
  "accessToken": "<jwt>",
  "expiresIn": 900,
  "user": {
    "id": "uuid",
    "email": "alice@example.com",
    "displayName": "Alice",
    "role": "CLIENT",
    "avatarUrl": null,
    "createdAt": "2026-10-26T14:00:00Z"
  }
}
```

#### Login

`POST /api/v1/auth/login`

```json
{ "email": "alice@example.com", "password": "password123" }
```

- `200 OK` with `AuthResponse` and a new refresh cookie.
- Wrong email/password → `401 INVALID_CREDENTIALS`.
- Email is matched case-insensitively.

#### Refresh

`POST /api/v1/auth/refresh`

Requires the `refresh_token` cookie. Returns:

```json
{ "accessToken": "<new jwt>", "expiresIn": 900 }
```

The presented refresh token is revoked and a new one is set in the cookie. Reusing the old token
returns `401 INVALID_TOKEN`. Missing, expired, or revoked tokens return the same status.

#### Logout

`POST /api/v1/auth/logout`

Requires the refresh cookie. Revokes it and clears the cookie. Returns `204 No Content`.

#### Password recovery

`POST /api/v1/auth/recovery`

```json
{ "email": "alice@example.com" }
```

Always returns `202 Accepted`, whether or not the email exists, to avoid account enumeration.
For an existing account, a one-hour reset token is created and delivered through the configured
notifier (SMTP/Gmail OAuth). Rate-limited.

`POST /api/v1/auth/reset-password`

```json
{ "token": "<raw recovery token>", "newPassword": "newpassword123" }
```

Consumes the token, updates the password, and revokes all refresh tokens. Returns `204`; invalid
or expired tokens return `401 INVALID_TOKEN`.

#### Google OAuth

- `GET /api/v1/auth/google/authorize` redirects to Google's consent flow.
- Google redirects to `/login/oauth2/code/google`; the success handler creates a 120-second
  exchange code.
- `POST /api/v1/auth/google/exchange` with `{ "code": "..." }` returns `AuthResponse` and sets the
  refresh cookie. Invalid or used codes return `401 INVALID_TOKEN`.

Google OAuth requires `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and the configured callback URL.
It is not covered by the local automated tests.

#### Current profile

`GET /api/v1/users/me` → `200` with `UserResponse`; `401` without a valid access token.

`PATCH /api/v1/users/me` — partial update:

```json
{ "displayName": "New Name", "avatarUrl": "https://example.com/a.png" }
```

- Omitted or `null` fields are unchanged.
- Display names are trimmed and must be 3–80 characters after trimming.
- Duplicate display names (case-insensitive) → `409 DISPLAY_NAME_IN_USE`.
- A case-only change of the user's own name is allowed.
- A blank `avatarUrl` clears the avatar; max length 512.
- `400 INVALID_DISPLAY_NAME` for whitespace-only or too-short names.

`PUT /api/v1/users/me/password`

```json
{ "currentPassword": "oldpassword", "newPassword": "newpassword123" }
```

- `204 No Content` on success.
- Wrong current password → `401 INVALID_CREDENTIALS`.
- New password 8–72 characters.
- Revokes all refresh tokens. Existing access tokens remain valid until their expiry because JWTs
  are stateless.

### 3.5 Tokens and cookies

The access token is a signed JWT:

| Claim | Value |
| :--- | :--- |
| `iss` | `AUTH_JWT_ISSUER` / `booking-auth` |
| `sub` | User UUID |
| `email` | User email |
| `role` | `CLIENT`, `OWNER`, or `ADMIN` |
| `iat`, `exp` | Issued-at / expiry |

The algorithm is HMAC-based and selected from the secret strength by the JWT library. Chat uses
the same secret and issuer, so both services verify tokens without a database call.

The refresh token is **not** in the JSON body. It is delivered as a cookie:

- `HttpOnly`
- `SameSite=Strict`
- `Path=/api/v1/auth`
- `Secure` when `AUTH_REFRESH_COOKIE_SECURE=true`
- `Max-Age` = refresh TTL (14 days by default)

Refresh tokens rotate on every refresh. Reuse of a revoked token fails. Logout and password
changes revoke stored tokens.

### 3.6 Identity gRPC service

Auth starts a plaintext gRPC server on `AUTH_GRPC_PORT` (default `9091`) inside the Docker network.

Proto: `backend/auth/src/main/proto/identity.proto` (mirrored into chat).

| RPC | Request | Response |
| :--- | :--- | :--- |
| `ValidateAccessToken` | `access_token` | `valid`, plus `user_id`, `email`, `display_name`, `role` when valid |
| `GetUserByDisplayName` | `display_name` | `found`, plus user fields |
| `GetUserById` | `user_id` | `found`, plus user fields |

Behavior:

- `ValidateAccessToken` returns `valid=false` for invalid/expired tokens instead of a gRPC error.
- Display-name lookup trims the input and matches case-insensitively.
- An invalid UUID to `GetUserById` returns `found=false`.
- Avatar is returned as an empty string when unset.
- The server is internal-only; do not expose `9091` publicly.

### 3.7 Auth error handling

Auth returns a consistent JSON error body:

```json
{ "code": "VALIDATION_FAILED", "message": "Validation failed", "fieldErrors": { "password": "..." } }
```

| Status | Code | Typical cause |
| :--- | :--- | :--- |
| `400` | `VALIDATION_FAILED` | Bean-validation failure |
| `400` | `INVALID_DISPLAY_NAME` | Blank or too-short name after trimming |
| `400` | `MALFORMED_REQUEST` | Invalid JSON or wrong parameter type |
| `401` | `UNAUTHENTICATED` | Missing/invalid access token (security entry point) |
| `401` | `INVALID_CREDENTIALS` | Wrong login or password-change current password |
| `401` | `INVALID_TOKEN` | Refresh/reset/OAuth code invalid, expired, or reused |
| `404` | `NOT_FOUND` | Unknown route/resource |
| `405` | `METHOD_NOT_ALLOWED` | HTTP method not supported |
| `409` | `EMAIL_IN_USE` | Duplicate email |
| `409` | `DISPLAY_NAME_IN_USE` | Duplicate display name |
| `409` | `CONFLICT` | Other database uniqueness conflict (race backstop) |
| `415` | `UNSUPPORTED_MEDIA_TYPE` | Unsupported request content type |
| `429` | `RATE_LIMITED` | Too many auth attempts |
| `500` | `INTERNAL_ERROR` | Unexpected failure; logged with a stack trace |

Registration/login/recovery are rate-limited to **10 attempts per minute per operation and client
IP**. Counters are in memory and per instance, so they reset when auth restarts and are not shared
across replicas.

---

## 4. Chat service

### 4.1 Responsibilities

- Create and list one-to-one conversations, optionally scoped to a property.
- Persist messages and enforce ordering/validation.
- Deliver messages in real time over WebSocket.
- Track per-user read markers and unread counts.
- Authenticate REST/WebSocket clients with auth-issued access tokens.
- Resolve peer display names/avatars through auth's gRPC service.

### 4.2 Configuration

| Property / env var | Default | Meaning |
| :--- | :--- | :--- |
| `PORT` | `8083` | HTTP/WebSocket port |
| `DB_*` | local `booking` DB | PostgreSQL connection |
| `AUTH_JWT_SECRET` | dev-only fallback | Must match auth |
| `AUTH_JWT_ISSUER` | `booking-auth` | Must match auth |
| `CHAT_WS_TICKET_TTL_SECONDS` | `60` | WebSocket ticket lifetime |
| `AUTH_GRPC_TARGET` | `auth:9091` | host:port of auth's identity gRPC server |

Chat runs Flyway migrations from `classpath:db/migration` with its own history table and
`ddl-auto: validate`.

### 4.3 Data model

| Table | Purpose | Important constraints |
| :--- | :--- | :--- |
| `chat_conversations` | Thread between two users | Participants must differ; unique participant pair + property |
| `chat_messages` | Messages in a thread | Body 1–4000 chars; unique `(conversation, sender, clientMessageId)` when client ID is present |
| `chat_reads` | Last read timestamp | Primary key `(conversation_id, user_id)` |

`chat_conversations`: `id`, `participant_one`, `participant_two`, `property_id`, `created_at`.
`chat_messages`: `id`, `conversation_id`, `sender_id`, `body`, `client_message_id`, `created_at`.
`chat_reads`: `conversation_id`, `user_id`, `read_at`.

There is no cross-service foreign key from chat to `users`. If a user is deleted, existing
messages/conversations remain with that UUID; display names fall back to `User <uuid>` when the
gRPC lookup cannot resolve them.

### 4.4 REST API

These paths are already public through nginx; no `/v1` prefix on chat.

#### List conversations

`GET /api/conversations`

```json
{
  "items": [
    {
      "id": "uuid",
      "propertyId": null,
      "peerName": "Bob",
      "peerAvatarUrl": null,
      "lastMessage": "hello",
      "lastMessageAt": "2026-10-26T14:00:00Z",
      "unreadCount": 1
    }
  ],
  "total": 1,
  "page": 0,
  "pageSize": 1
}
```

The chat service currently returns all conversations in one page object; `page` is `0` and
`pageSize` is the item count.

#### Create or reuse a conversation

`POST /api/conversations`

```json
{ "participantId": "uuid", "propertyId": "uuid-or-null" }
```

or resolve the peer by display name:

```json
{ "displayName": "Bob", "propertyId": null }
```

- Exactly one of `participantId` / `displayName` is required in practice.
- `displayName` is resolved through auth's gRPC service, case-insensitively.
- Unknown display name → `404 NOT_FOUND`.
- Self-conversation or no participant → `400 BAD_REQUEST`.
- Reuses an existing thread for the same participant pair and property; otherwise creates one.
- Returns the same `Conversation` shape as the list items.

A different `propertyId` creates a separate thread for the same two users.

#### Messages

`GET /api/conversations/{id}/messages?page=0&size=50`

- Caller must be a participant; otherwise `404 NOT_FOUND`.
- `page` is clamped to `>= 0`; `size` is clamped to `1..100` (default 50).
- The page query selects newest-first; each page's contents are returned in chronological order.

```json
{
  "items": [
    {
      "id": "uuid",
      "conversationId": "uuid",
      "senderId": "uuid",
      "body": "hello",
      "createdAt": "2026-10-26T14:00:00Z",
      "clientMessageId": "client-1"
    }
  ],
  "total": 1,
  "page": 0,
  "pageSize": 50
}
```

#### Mark read

`POST /api/conversations/{id}/read`

- Caller must be a participant.
- Updates/creates the caller's `chat_reads` row to `now`.
- Returns `200` with an empty body.

Unread counting:

- No read row yet: all messages in the thread not sent by the caller.
- After a read: messages from the other participant created after `read_at`.

#### WebSocket ticket

`POST /api/chat/ws-ticket`

```json
{ "ticket": "opaque-token", "expiresIn": 60 }
```

- Requires a valid access token.
- Tickets are random, single-use, and expire after the configured TTL (default 60 seconds).
- Tickets and WebSocket sessions are held in memory, so chat is effectively single-instance.

### 4.5 WebSocket protocol

Connect to:

```
wss://<gateway>/api/v1/ws/chat?ticket=<ticket>
```

`/api/ws/chat` is also registered. The ticket is consumed during the handshake; a missing, expired,
or already-used ticket is rejected with HTTP `401`.

Client → server:

```json
{
  "type": "message",
  "conversationId": "uuid",
  "body": "hello",
  "clientMessageId": "optional-client-id"
}
```

- `type: "message"` is the only handled type; other types are ignored.
- `conversationId` must be a UUID.
- `body` is required, trimmed, and limited to 1–4000 characters.
- `clientMessageId` is optional, intended for idempotency/ack correlation; the database column is
  limited to 100 characters.

Server → both participants:

```json
{
  "type": "message",
  "conversationId": "uuid",
  "message": {
    "id": "uuid",
    "conversationId": "uuid",
    "senderId": "uuid",
    "body": "hello",
    "createdAt": "2026-10-26T14:00:00Z",
    "clientMessageId": "optional-client-id"
  }
}
```

The sender also receives its own message, plus an ack when a client message id was provided:

```json
{ "type": "ack", "clientMessageId": "optional-client-id" }
```

Errors are sent as frames; the socket remains open:

```json
{
  "type": "error",
  "code": "invalid_message",
  "message": "Message body must contain 1-4000 characters",
  "clientMessageId": "optional-client-id"
}
```

| Error code | Cause |
| :--- | :--- |
| `invalid_payload` | Payload is not valid JSON |
| `invalid_conversation` | `conversationId` is missing or not a UUID |
| `conversation_not_found` | No such conversation |
| `not_a_participant` | Caller is not one of the two participants |
| `invalid_message` | Blank/oversized body or other message validation failure |

Notes:

- Delivery is in-memory fan-out to sessions for the two participant UUIDs. Multiple sessions per
  user are supported.
- A duplicate `clientMessageId` returns/acks the existing message instead of storing a new row, but
  the existing message is broadcast again.
- There is no server heartbeat or replay; clients should reconnect with a fresh ticket and fetch
  history over REST after reconnecting.
- The server closes with `1003` only if a message arrives on a session without an authenticated
  user; invalid input normally produces an error frame instead.

### 4.6 Identity integration and auth

- Chat's `JwtAuthenticationFilter` verifies bearer tokens locally using the shared secret and issuer.
- If local verification fails, chat calls `ValidateAccessToken` over gRPC as a fallback.
- On `GET /api/conversations`, chat resolves each peer's display name and avatar via
  `GetUserById`.
- On `POST /api/conversations` with `displayName`, chat calls `GetUserByDisplayName`.
- If the identity service cannot be reached, name resolution falls back to `User <uuid>` and the
  conversation lookup by display name fails as “not found”. This makes auth a runtime dependency
  for name-based conversation creation and for best-effort peer labels.

REST authentication failures return `401` with:

```json
{ "code": "UNAUTHENTICATED", "message": "Authentication is required" }
```

Chat's security chain also permits error dispatches, so application `4xx` statuses are not rewritten
to `403`.

### 4.7 Chat error mapping

| Status | Meaning |
| :--- | :--- |
| `200` | Success |
| `400` | Invalid body/parameters, self-conversation, malformed JSON or UUID |
| `401` | Missing/invalid token, invalid WebSocket ticket |
| `404` | Unknown conversation or caller is not a participant; unknown route |
| `405` | Wrong HTTP method |
| `500` | Unexpected server failure |

Application errors use `{code, message}` via `ChatExceptionHandler`. Framework errors such as
malformed JSON use Spring Boot's default error body.

---

## 5. Running locally

```bash
docker compose up -d
docker compose ps
```

Expected services: `auth`, `chat`, `postgres`, `nginx` and the monitoring stack if enabled.
Health checks:

```bash
docker exec auth_container wget -qO- http://localhost:8081/actuator/health
docker exec chat_container wget -qO- http://localhost:8083/actuator/health
```

Public gateway: `https://localhost:4430` (self-signed certificate, so `curl -k`).

Important compose inputs include `AUTH_JWT_SECRET`, the PostgreSQL credentials, SMTP/Gmail
settings, and `AUTH_REFRESH_COOKIE_SECURE`. The secret must be identical for auth and chat; changing
it invalidates existing access tokens.

Rebuild after source changes:

```bash
docker compose build auth chat
docker compose up -d auth chat
```

---

## 6. Testing

### Auth

```bash
cd backend/auth
mvn test
```

### Chat

```bash
cd backend/chat
mvn test
```

### End-to-end chat smoke test

```bash
node scripts/chat-smoke-test.js
```

Creates throwaway users, checks REST + WebSocket behavior and error handling, and removes its data.
It covers 38 checks. Environment: `BASE_URL`, `WAIT_MS`, `KEEP_DATA=1`, `CHAT_CONTAINER`,
`DB_CONTAINER`, `DB_USER`, `DB_NAME`.

### Two-terminal manual chat

```bash
# terminal 1
node scripts/chat-client.js alice

# terminal 2
node scripts/chat-client.js bob
```

The first terminal creates a shared session and prints the command for the second. Type a message
to send it; use `/read`, `/list`, `/history`, `/status`, `/help`, `/quit`. The host deletes the test
users and conversation when it quits. Use `--fresh` to replace an existing session.

### Single-terminal two-client tester

```bash
node scripts/chat-two-clients.js
```

Drives both clients from one prompt using `a <message>` and `b <message>`.

---

## 7. Troubleshooting

| Symptom | Things to check |
| :--- | :--- |
| `401 UNAUTHENTICATED` on auth/chat REST | Expired access token; missing `Authorization` header; wrong issuer/secret between services |
| Refresh always fails | Cookie not sent: check `Path`, `Secure`, same origin, and `credentials: include` in the browser |
| Login works, chat rejects token | `AUTH_JWT_SECRET` or `AUTH_JWT_ISSUER` differs between auth and chat |
| WebSocket `401` | Ticket expired (60s), already used, or missing; request a new ticket per connection |
| WebSocket `error` frame | Read `code`: invalid payload, conversation id, membership, or message body |
| Chat shows `User <uuid>` | Auth gRPC lookup failed or the user no longer exists; check `AUTH_GRPC_TARGET` and auth health |
| `404` creating conversation by display name | Display name is case-insensitively unknown; the user may have renamed their profile |
| `409 DISPLAY_NAME_IN_USE` | Another account owns that display name |
| `429 RATE_LIMITED` | More than 10 attempts/minute per operation/IP; wait or restart auth in development |
| `500` on auth | Check auth logs; unexpected exceptions are now logged with stack traces |
| nginx `502` on `/api/...` | The corresponding upstream container is not running or not healthy |

---

## 8. Security notes

- Access tokens are bearer credentials; transport must be HTTPS. The local gateway uses a
  self-signed certificate for development only.
- The refresh token is httpOnly and SameSite=Strict; keep it out of JavaScript, logs, and local
  storage.
- Set `AUTH_REFRESH_COOKIE_SECURE=true` in any HTTPS deployment.
- The gRPC identity port is plaintext and internal; never publish it.
- Auth rate limiting is in-memory and per instance. Add gateway/distributed rate limiting for
  production.
- Chat WebSocket tickets and sessions are in-memory. A multi-replica deployment needs shared
  ticket/session storage or sticky routing and a shared fan-out mechanism.
- Chat stores user UUIDs, not foreign keys; account deletion does not cascade into chat data.
- Password recovery always returns `202` to avoid email enumeration.
- Refresh tokens rotate on every use; reuse is rejected. Password changes and logout revoke stored
  refresh tokens. Access tokens remain valid until expiry.

---

## 9. Quick API reference

### Auth (public gateway)

| Method | Path | Auth |
| :--- | :--- | :--- |
| POST | `/api/v1/auth/register` | none |
| POST | `/api/v1/auth/login` | none |
| POST | `/api/v1/auth/refresh` | refresh cookie |
| POST | `/api/v1/auth/logout` | refresh cookie |
| POST | `/api/v1/auth/recovery` | none |
| POST | `/api/v1/auth/reset-password` | recovery token in body |
| GET | `/api/v1/auth/google/authorize` | none |
| POST | `/api/v1/auth/google/exchange` | Google exchange code |
| GET | `/api/v1/users/me` | Bearer token |
| PATCH | `/api/v1/users/me` | Bearer token |
| PUT | `/api/v1/users/me/password` | Bearer token |

### Chat

| Method | Path | Auth |
| :--- | :--- | :--- |
| GET | `/api/conversations` | Bearer token |
| POST | `/api/conversations` | Bearer token |
| GET | `/api/conversations/{id}/messages` | Bearer token |
| POST | `/api/conversations/{id}/read` | Bearer token |
| POST | `/api/chat/ws-ticket` | Bearer token |
| WS | `/api/v1/ws/chat?ticket=...` | one-time ticket |
| WS | `/api/ws/chat?ticket=...` | one-time ticket |

---

## 10. Recent behavior fixes

These were fixed after an audit of both services:

- Auth now returns `400 MALFORMED_REQUEST` for malformed JSON, `404` for unknown routes, `405`
  for wrong methods, and `415` for unsupported media types instead of a generic `500`.
- Auth now validates display names after trimming on both registration and profile updates, and
  returns `409 DISPLAY_NAME_IN_USE` when a profile update would collide.
- Auth logs unexpected exceptions with stack traces.
- Chat now returns JSON `401` for missing/invalid tokens, keeps real `400/404/405` statuses instead of
  masking them as `403`, and sends WebSocket error frames without closing the connection for invalid
  input.
