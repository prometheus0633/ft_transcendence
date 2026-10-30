# Backups and disaster recovery

Automated backups of the stateful parts of the stack, plus the procedures to
bring the platform back after a failure.

```
                      ┌──────────────────────────────┐
  postgres ──────────►│ backup sidecar (backup.sh)   │──► ./backups/<timestamp>/
  grafana_data ──────►│  every BACKUP_INTERVAL       │      postgres.dump
  alertmanager_data ─►│  retention BACKUP_RETENTION  │      grafana.db
                      └──────────────────────────────┘      alertmanager/
                                                             SHA256SUMS
                                                             manifest.json
```

## What is backed up

| Data | How | Why it matters |
|---|---|---|
| PostgreSQL (`POSTGRES_DB`) | `pg_dump -Fc`, validated with `pg_restore --list` | users, sessions, properties, bookings, chat history, Flyway history |
| Grafana (`grafana_data` volume) | SQLite online backup (`.backup`, retried with `.timeout`) | dashboards edited in the UI, users, API keys, annotations |
| Alertmanager (`alertmanager_data` volume) | plain copy of `silences.json` / `nflog` | active silences survive a rebuild |
| Not backed up: Prometheus TSDB, container images, `.env` secrets | metrics are regenerable inside the retention window; secrets must come from your secret store | |

## Schedule and retention

Configured in `docker-compose.yml` and read from `.env`:

| Variable | Default | Meaning |
|---|---|---|
| `BACKUP_INTERVAL_SECONDS` | `86400` | delay between backup cycles (daily) |
| `BACKUP_RETENTION_DAYS` | `7` | bundles older than this are pruned; the two newest are always kept |
| `BACKUP_MIN_FREE_MB` | `256` | refuse to start a dump below this free space |

The sidecar runs `--loop` (scheduler, touches `/tmp/heartbeat` every 30 s for its
healthcheck). A single run is `--once`.

```bash
make backup                                  # same as the line below
docker compose run --rm backup --once
docker compose logs -f backup                # what the scheduler is doing
```

Bundles live in `./backups` on the host — a git-ignored bind mount, so they
survive `docker compose down -v`. Each bundle contains `manifest.json`
(commit, database, server version, sizes, hashes) and `SHA256SUMS`.

`./backups/state/` holds `last_attempt`, `last_success`, `last_error`, read by the
status page. If the newest `last_success` is older than 26 h the status page
turns the "Database backups" row to **warn**, at 50 h to **down**.

## Restore

Restore is destructive: it drops and recreates every object in the database.
Always restore into a stopped application.

```bash
# 1. Stop the writers (the restore refuses to run without an explicit --yes).
docker compose stop auth chat

# 2. Inspect what you are about to restore.
ls -la backups/ && cat backups/latest/manifest.json

# 3. Restore the database only.
docker compose run --rm --entrypoint restore.sh backup /backups/latest --yes

# 4. Restore Grafana too (only when Grafana is stopped).
docker compose stop grafana
docker compose run --rm --entrypoint restore.sh backup /backups/latest --yes --with-grafana
docker compose start grafana

# 5. Start the applications and verify.
docker compose start auth chat
curl -ks https://localhost:4430/status/api/status
```

Safety properties enforced by `restore.sh`:

* every file is checked against `SHA256SUMS` **before** anything is dropped — a
  corrupted bundle is rejected with exit code `1`;
* without `--yes` (or `RESTORE_CONFIRM=yes`) it prints what it would destroy and
  exits with `3`;
* the previous Grafana database is kept as `grafana.db.before-restore`;
* stale `grafana.db-wal` / `grafana.db-shm` files are removed so the old
  write-ahead log cannot be replayed into the restored database;
* the restored Grafana file is handed back to uid `472` — without that, Grafana
  fails with `attempt to write a readonly database`.

A specific bundle can be restored by naming its directory instead of `latest`.

## Disaster scenarios

| Scenario | Recovery |
|---|---|
| **Bad migration / accidental `DELETE`** | stop `auth`/`chat`, restore the newest bundle, start them. Data loss = everything after that backup (RPO = one interval). |
| **`postgres_data` volume lost or corrupted** | `docker compose down`, remove the volume, `docker compose up -d postgres`, wait for healthy, then run the restore above. The empty volume is re-created on boot, and Flyway is satisfied by the restored schema. |
| **Grafana volume lost** | `docker compose stop grafana`, `restore.sh <bundle> --yes --with-grafana`, `docker compose start grafana`. Provisioned dashboards come back from Git regardless. |
| **Host lost / new machine** | clone the repo, restore `.env` from your secret store, `docker compose up -d postgres`, copy `./backups` from the offsite copy, restore, then `docker compose up -d`. |
| **Single container crash** | not a DR event: `restart: unless-stopped` and the healthchecks handle it. |
| **Prometheus data lost** | nothing to restore: targets are re-scraped within a minute; only history inside `PROMETHEUS_RETENTION` is lost. |

Targets for this project: **RPO ≤ 24 h** (one backup interval), **RTO ≈ 15 min**
for a database restore on the same host, longer if images have to be rebuilt.

## Verifying a backup (drill)

Run this after changing the backup scripts and before a demo. It was executed on
2026-10-30 against the full stack and is the evidence the numbers above rely on.

The `reliability` job in [devops-ci.yml](../../.github/workflows/devops-ci.yml)
runs the same drill automatically on every infrastructure change, against
throwaway volumes: it seeds a marker row, backs up, drops the table, checks that
restore refuses without `--yes`, restores, and verifies the row came back.

```bash
# 1. Seed something recognisable.
docker compose exec postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  -c "CREATE TABLE dr_drill_marker (id int primary key, note text);
      INSERT INTO dr_drill_marker VALUES (1, 'drill');"

# 2. Back it up.
docker compose run --rm backup --once

# 3. Simulate the disaster.
docker compose stop auth chat
docker compose exec postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  -c "DROP TABLE dr_drill_marker;"

# 4. Prove the guard rails.
docker compose run --rm --entrypoint restore.sh backup /backups/latest
#   -> prints the warning, exits 3

# 5. Restore and verify.
docker compose run --rm --entrypoint restore.sh backup /backups/latest --yes
docker compose exec postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  -c "SELECT * FROM dr_drill_marker;"
#   -> 1 | drill

# 6. Clean up.
docker compose exec postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  -c "DROP TABLE dr_drill_marker;"
docker compose start auth chat
```

Corruption check (run inside the container, where the bundle is writable):

```bash
docker compose run --rm --entrypoint sh backup -c \
  'cp -aL /backups/latest /backups/tampercheck && printf corrupted >> /backups/tampercheck/postgres.dump'
docker compose run --rm --entrypoint restore.sh backup /backups/tampercheck --yes
#   -> sha256sum: ./postgres.dump: FAILED, "refusing to restore a corrupted backup", exit 1
docker compose run --rm --entrypoint sh backup -c 'rm -rf /backups/tampercheck'
```

> `cp -aL` is deliberate: `latest` is a symlink, and a plain `cp -a` copies the
> link, so appending to the "copy" would modify the real bundle.

## Offsite copies

`./backups` protects against container and volume loss, not against losing the
host. For the student setup, copy the newest bundle off the machine after each
run — for example from cron on the host:

```bash
tar -C backups -czf - "$(readlink backups/latest)" | age -p > ~/backups-$(date +%F).tar.gz.age
```

Use your own storage target (object storage, a NAS, an external disk) and keep
its credentials in your secret store, never in this repository. Encrypt before
uploading: the dumps contain user data and password hashes.

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `database is locked` in the backup log | Grafana was mid-write; the script retries three times with a 20 s busy timeout. Repeated failures mean an external process holds the file. |
| `pg_dump: error: connection ... failed` | the `backup` service starts only after `postgres` is healthy; check `docker compose logs postgres` and the `PG*` variables. |
| Restore exits `3` | confirmation missing — add `--yes`. |
| Restore exits `1` with `FAILED` checksums | the bundle is corrupt; use the previous timestamped bundle. |
| Grafana restarts with `readonly database` | ownership of `grafana.db` is not `472:472`; re-run the restore (it chowns) or `docker compose run --rm --entrypoint chown backup 472:472 /grafana/grafana.db`. |
| Status page shows backups stale | `docker compose logs backup`, then `docker compose run --rm backup --once`. |
| Cannot delete old bundles from the host | they are written by a root container but handed back to the mount owner; if you hit `Permission denied`, remove them with `docker run --rm -v "$PWD/backups":/b alpine rm -rf /b/<dir>`. |
