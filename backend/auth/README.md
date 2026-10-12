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

- `POST /api/auth/register` creates a user and returns its public profile.
- `POST /api/auth/login` verifies credentials and returns the public profile.
- `GET /actuator/health` reports service health.

Passwords are stored as BCrypt hashes and are never included in API responses.
Token/session issuance will be added when the authentication contract is
defined.
