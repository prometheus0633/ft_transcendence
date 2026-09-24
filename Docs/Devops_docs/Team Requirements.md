# DevOps — Team Requirements

DevOps needs the following information from each application owner to containerize, integrate, and deploy their work.

## Frontend — React / Next.js

```text
[ ] package.json
[ ] package-lock.json
[ ] tsconfig.json
[ ] next.config.*
[ ] Port
[ ] Dev command
[ ] Build command
[ ] Start command
[ ] Environment variables
[ ] API / WebSocket endpoints
```

Example:

```text
Dev:   npm run dev
Build: npm run build
Start: npm start
Port:  3000
```

## Auth Service

```text
[ ] package.json
[ ] package-lock.json
[ ] tsconfig.json
[ ] Port
[ ] Build command
[ ] Start command
[ ] Environment variables
[ ] API endpoints
[ ] Database requirements
[ ] Service dependencies
[ ] /health endpoint
```

## Booking Service

```text
[ ] package.json
[ ] package-lock.json
[ ] tsconfig.json
[ ] Port
[ ] Build command
[ ] Start command
[ ] Environment variables
[ ] API endpoints
[ ] Database requirements
[ ] Service dependencies
[ ] /health endpoint
```

## Chat Service

```text
[ ] package.json
[ ] package-lock.json
[ ] tsconfig.json
[ ] Port
[ ] Build command
[ ] Start command
[ ] Environment variables
[ ] WebSocket endpoint
[ ] WebSocket authentication
[ ] Database requirements
[ ] /health endpoint
```

## Notification Service

```text
[ ] package.json
[ ] package-lock.json
[ ] tsconfig.json
[ ] Port
[ ] Build command
[ ] Start command
[ ] Environment variables
[ ] API / event format
[ ] Service dependencies
[ ] /health endpoint
```

## Database / API

```text
[ ] PostgreSQL version
[ ] Database name
[ ] Schema
[ ] Tables / relationships
[ ] Migrations
[ ] Migration command
[ ] Required extensions
[ ] Services requiring database access
```

## DevOps Owns

```text
[ ] Dockerfiles
[ ] Docker Compose
[ ] Docker networking
[ ] PostgreSQL container + volumes
[ ] NGINX + HTTPS
[ ] CI/CD
[ ] ELK
[ ] Prometheus + Grafana
[ ] Backups + restore
[ ] Deployment
[ ] Disaster recovery
```

## Rule

Developers provide **application requirements**.

DevOps provides **containerization, infrastructure, deployment, and operations**.

```text
Developer
    ↓
Code + commands + configuration requirements
    ↓
DevOps
    ↓
Docker + Networking + CI/CD + Monitoring + Deployment
```