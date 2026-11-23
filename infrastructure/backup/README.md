# Backups and disaster recovery

The `backup` service (`backup_container`) takes automatic, verified backups of
everything the platform cannot rebuild from Git, and `restore.sh` brings them
back.

## What is backed up

Each run writes a bundle to `./backups/<UTC timestamp>/` on the host:

| File | Content |
| --- | --- |
| `postgres.dump`, `postgres.toc` | Full PostgreSQL dump (every service's tables, in the `auth`, `booking` and `public` schemas) in `pg_dump` custom format |
| `grafana.db` | Grafana users, settings and dashboards |
| `alertmanager/` | Alertmanager silences and notification log |
| `manifest.json` | Backup id, time, Git commit, sizes |
| `SHA256SUMS` | Checksums of every file in the bundle |

`./backups/latest` always points to the newest complete bundle. Code, images
and configuration come from Git, so they are not part of the bundle.

## Schedule and retention

| Setting (`.env`) | Default | Meaning |
| --- | --- | --- |
| `BACKUP_INTERVAL_SECONDS` | `86400` | One backup per day |
| `BACKUP_RETRY_SECONDS` | `300` | Retry delay after a failed run |
| `BACKUP_RETENTION_DAYS` | `7` | Older bundles are deleted |

The container's healthcheck fails if its scheduler stops, so a broken backup
loop shows up in `make ps`. The status page (https://localhost:4430/status/)
also tracks backup freshness: warning after 26 hours without a successful
backup, failure after 50 hours.

## Manual backup and verification

```bash
make backup                                            # take a backup now
(cd backups/latest && sha256sum -c SHA256SUMS)         # verify the newest bundle
```

## Disaster recovery

**Targets:** at most 24 hours of data lost (one backup per day; run `make backup`
before risky changes), and about 10 minutes to restore.

### Scenario 1: database corrupted or bad data written

1. Stop the services that write to the database:
   ```bash
   docker compose stop auth chat property booking
   ```
2. Restore the newest bundle (or name one: `/backups/<timestamp>`). The script
   verifies the checksums first and refuses to run without `--yes`:
   ```bash
   docker compose run --rm --entrypoint restore.sh backup --yes
   # add --with-grafana to also restore Grafana's database
   ```
3. Start the services again and check them:
   ```bash
   docker compose start auth chat property booking
   make ps                       # every service healthy
   ```
   Then open https://localhost:4430/status/: every component should be UP.

### Scenario 2: the host is lost

1. Keep a copy of `./backups/` and `.env` off the machine (they are not in Git).
2. On the new machine: `git clone <repo> && cd <repo>`, copy `.env` and the
   `backups/` folder in, then run `make`.
3. Follow scenario 1 from step 1 to load the data.

### Scenario 3: Grafana dashboards or users lost

```bash
docker compose run --rm --entrypoint restore.sh backup --yes --with-grafana
docker compose restart grafana
```
The current Grafana database is kept as `grafana.db.before-restore`.

## Logs

Kibana logs are archived separately by Elasticsearch: the `app-logs-policy`
lifecycle policy deletes indices after 7 days, and the `daily-snapshots` policy
keeps snapshots for 30 days (`ELK_LOG_RETENTION`, `ELK_SNAPSHOT_RETENTION`).
