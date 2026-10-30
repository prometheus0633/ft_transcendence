# Status page

A single dependency-free container that answers "is everything up right now?"
for humans and scripts. It complements Prometheus: Prometheus owns history,
alerting and dashboards; this page owns a fast, human-readable summary of the
current state, including things Prometheus cannot see (backup freshness).

## Endpoints

| Path (through the gateway) | Purpose |
|---|---|
| `https://localhost:4430/status/` | HTML page, auto-refreshes every 15 s |
| `https://localhost:4430/status/api/status` | JSON for scripts, CI and smoke tests |
| `http://status_page:8080/healthz` | the container's own healthcheck (internal) |

`/status` (no trailing slash) redirects to `/status/`. nginx proxies the page and
strips the prefix; Prometheus, the exporters and port 8080 stay internal.

## What is checked

`targets.json`, grouped by area:

| Group | Check | Probe |
|---|---|---|
| Edge | API gateway | HTTPS `GET /healthz` on nginx (self-signed cert accepted) |
| Edge | Frontend | `GET /` on `frontend:3000` |
| Applications | Auth service | `/actuator/health`, body must contain `"status":"UP"` |
| Applications | Chat service | same |
| Data and monitoring | PostgreSQL | TCP connect to `postgres:5432` |
| Data and monitoring | Prometheus | `/-/ready` |
| Data and monitoring | Alertmanager | `/-/healthy` |
| Data and monitoring | Grafana | `/api/health`, database must be `ok` |
| Operations | Database backups | age of `/backups/state/last_success` |

Each row reports status, a short detail, latency and uptime since the container
started. Overall state is `operational` (all up), `degraded` (some down) or
`outage` (all down).

## Adding or changing a check

Edit `targets.json`, then `docker compose up -d --build status_page`.

```json
{
  "name": "Booking service",
  "description": "Spring Boot Actuator health",
  "type": "http",
  "url": "http://booking:9001/actuator/health",
  "body_contains": ["\"status\":\"UP\""]
}
```

Supported probe types:

* `http` — optional `method`, `expect_status`, `body_contains` (list of
  substrings) and `insecure_tls` for self-signed gateway certificates;
* `tcp` — `host`, `port`;
* `file_age` — `path`, `max_age_seconds` (warn), `fail_age_seconds` (down).

When the booking and notification services land, add them to the
`Applications` group with their management port (`9001`, internal only).

## Configuration

| Environment variable | Default | Meaning |
|---|---|---|
| `STATUS_CONFIG` | `/app/targets.json` | probe definitions |
| `STATUS_PORT` | `8080` | internal listen port |
| `STATUS_LOG_REQUESTS` | unset | set to `1` to log every request |

No secrets are read, nothing is written to disk (read-only root filesystem,
64 MB memory cap), and the page is served unprivileged as uid `65534`.

## Security notes

The page is intentionally public inside the TLS gateway and shows only component
names, statuses and ages — no hostnames of internal services, no tokens, no
configuration values. It is read-only; there is no endpoint that changes state.
