# API Gateway & Frontend Endpoints Specification

This document defines the complete catalog of API endpoints exposed to the frontend client through the Nginx reverse-proxy and TLS gateway (`https://localhost:4430`).

> 📁 **Interactive Whiteboard Diagram**: Open [`frontend-endpoints.tldr`](file:///home/diablo/Desktop/work/Docs/Devops_docs/frontend-endpoints.tldr) in VS Code (with the tldraw extension) or on [tldraw.com](https://www.tldraw.com).
> 
> 🖼️ **Vector Architecture Diagram**: View [`frontend-endpoints.svg`](file:///home/diablo/Desktop/work/Docs/Devops_docs/frontend-endpoints.svg) in any web browser.

---

## 1. Architectural Overview

![Architecture Diagram](./frontend-endpoints.svg)

```
                      +-----------------------------+
                      |       Frontend Client       |
                      | (Browser / Next.js / Vite)  |
                      +--------------+--------------+
                                     |
                                HTTPS (4430)
                                     v
                 +---------------------------------------+
                 |       Nginx TLS Gateway (4430)        |
                 |  - TLS termination (cert.pem/key.pem) |
                 |  - Dynamic DNS resolver (127.0.0.11)  |
                 |  - Prefix rewriting & WebSocket proxy |
                 +---+---------------+---------------+---+
                     |               |               |
       /api/v1/auth/ |  /api/v1/users|  /api/... /ws |  / (fallback)
                     v               v               v        v
              +-------------+  +-----------+  +-----------+  +---------------+
              |    Auth     |  |  Booking  |  |   Chat    |  |   Frontend    |
              |   Service   |  |  Service  |  |  Service  |  |  Application  |
              | (Port 8081) |  | (Port 8082|  | (Port 8083|  |  (Port 3000)  |
              +------+------+  +-----+-----+  +-----+-----+  +---------------+
                     |               |              |
                     +---------------+--------------+
                                     v
                       +---------------------------+
                       |    PostgreSQL Database    |
                       |        (Port 5432)        |
                       +---------------------------+
```

---

## 2. Authentication Endpoints (`/api/v1/auth/*`)

Nginx routes all `/api/v1/auth/*` traffic to the Auth Service (`http://auth:8081/api/auth/*`), stripping the `/v1` segment before proxying.

| Method | Public Gateway URL | Upstream Service Target | Authentication | Description | Payload / Response |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/register` | `/api/auth/register` | None (Public) | Registers a new user account | **Body:** `{ email, password, displayName, role: "CLIENT" }`<br>**Returns:** `201 Created` + user info + sets `refresh_token` httpOnly cookie |
| `POST` | `/api/v1/auth/login` | `/api/auth/login` | None (Public) | Authenticates existing user | **Body:** `{ email, password }`<br>**Returns:** `200 OK` + `{ accessToken, expiresIn, user }` + sets `refresh_token` httpOnly cookie |
| `POST` | `/api/v1/auth/refresh` | `/api/auth/refresh` | Cookie (`refresh_token`) | Rotates refresh token | **Cookie:** `refresh_token`<br>**Returns:** `200 OK` + fresh `{ accessToken, expiresIn }` |
| `POST` | `/api/v1/auth/logout` | `/api/auth/logout` | Cookie (`refresh_token`) | Logs out and revokes token | **Cookie:** `refresh_token`<br>**Returns:** `204 No Content` + clears cookie |
| `POST` | `/api/v1/auth/recovery` | `/api/auth/recovery` | None (Public) | Initiates password reset | **Body:** `{ email }`<br>**Returns:** `202 Accepted` |
| `POST` | `/api/v1/auth/reset-password` | `/api/auth/reset-password` | Token-based | Completes password reset | **Body:** `{ token, newPassword }`<br>**Returns:** `204 No Content` |

---

## 3. User & Profile Endpoints (`/api/v1/users/*`)

Nginx routes `/api/v1/users/*` traffic to `http://auth:8081/api/users/*`.

| Method | Public Gateway URL | Upstream Service Target | Authentication | Description | Payload / Response |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/users/me` | `/api/users/me` | `Bearer <JWT>` | Retrieves current user profile | **Headers:** `Authorization: Bearer <accessToken>`<br>**Returns:** `200 OK` + `{ id, email, displayName, role, avatarUrl, createdAt }` |
| `PATCH` | `/api/v1/users/me` | `/api/users/me` | `Bearer <JWT>` | Updates profile attributes | **Body:** `{ displayName?, avatarUrl? }`<br>**Returns:** `200 OK` + updated user |
| `PUT` | `/api/v1/users/me/password` | `/api/users/me/password` | `Bearer <JWT>` | Changes account password | **Body:** `{ currentPassword, newPassword }`<br>**Returns:** `204 No Content` |

---

## 4. Google OAuth2 Integration

Handled by the Spring Security OAuth2 module on `auth:8081`:

| Method | Public Gateway URL | Purpose |
| :--- | :--- | :--- |
| `GET` | `/oauth2/authorization/google` | Triggers browser redirect to Google login consent screen. |
| `GET` | `/login/oauth2/code/google` | OAuth2 callback redirect handler when Google approves authentication. |

---

## 5. Downstream Backend Services

These routes are forwarded to their respective microservices across the internal Docker network.

### 5.1 Booking Service (`booking:8082`)
- **Base Route:** `/api/booking/` or `/api/v1/booking/`
- **Responsibilities:**
  - Room / Hotel searches and listings.
  - Creating, viewing, and modifying reservations.
  - Payment status checks and checkout completion.

### 5.2 Chat Service & WebSockets (`chat:8083`)
- **REST API:** `/api/chat/*`
  - Chat channels, channel membership, historical chat logs.
- **WebSocket Gateway:** `/api/v1/ws/chat` or `/ws/*`
  - Real-time bidirectional messaging.
  - Handled in Nginx via `Connection: Upgrade` and `Upgrade: $http_upgrade`.

### 5.3 Notification Service (`notification:8084`)
- **REST API:** `/api/notification/*`
  - Real-time in-app alerts and notifications.
  - Email notification event delivery.

---

## 6. Frontend Application Delivery (`/`)

Any non-API route is served by the Next.js / Vite client:
- **Route:** `location /` -> `http://frontend:3000`
- **Features:** Single-Page Application (SPA) asset delivery, client-side routing, and development HMR (Hot Module Replacement) WebSocket.

---

## 7. Security Boundary (Internal Services)

The following ports and endpoints **must remain private** inside the Docker network (`main_network`) and must never be exposed to the public internet:

| Component | Port | Reason for Isolation |
| :--- | :--- | :--- |
| **PostgreSQL** | `5432` | Raw database access. Only accessed by application services and exporter. |
| **Auth Internal Port** | `8081` | Direct HTTP access bypassed TLS and security headers. Must go via Nginx (4430). |
| **Booking Internal Port** | `8082` | Microservice port. Only accessible via gateway. |
| **Chat Internal Port** | `8083` | Microservice port. Only accessible via gateway. |
| **Notification Internal Port**| `8084` | Microservice port. Only accessible via gateway. |
| **Node Exporter** | `9100` | Exposes sensitive host operating system metrics. |
| **cAdvisor** | `8080` | Exposes internal Docker container runtime metrics. |
| **Postgres Exporter** | `9187` | Exposes internal database query performance metrics. |
| **Prometheus** | `9090` | Internal metrics engine. Only accessible via Grafana or loopback. |
| **Actuator Admin Endpoints** | `/actuator/env`, `/actuator/beans` | Internal Spring Boot application internals. |

