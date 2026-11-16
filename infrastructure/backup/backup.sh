#!/bin/sh
# Automated backup of the stateful parts of the stack.
#
#   backups/2026-10-30T031500Z/
#     postgres.dump        pg_dump custom-format archive of POSTGRES_DB
#     postgres.toc         pg_restore --list output, proves the archive is readable
#     grafana.db           consistent SQLite copy of Grafana (dashboards, users, annotations)
#     alertmanager/*.json  silences and notification log, when present
#     SHA256SUMS           checksums of every file above
#     manifest.json        what/when/where, for humans and audits
#   backups/latest         symlink to the newest completed backup
#   backups/state/         last_attempt, last_success, last_error (read by the status page)
#
# Modes: --loop (default, scheduler) or --once (single run, used by restore drills).
set -eu

BACKUP_DIR=${BACKUP_DIR:-/backups}
STATE_DIR="$BACKUP_DIR/state"
RETENTION_DAYS=${BACKUP_RETENTION_DAYS:-7}
INTERVAL=${BACKUP_INTERVAL_SECONDS:-86400}
# After a failed cycle, try again this soon instead of waiting a whole INTERVAL.
RETRY_INTERVAL=${BACKUP_RETRY_SECONDS:-300}
PGHOST=${PGHOST:-postgres}
PGPORT=${PGPORT:-5432}
PGDATABASE=${PGDATABASE:?PGDATABASE must be set}
PGUSER=${PGUSER:?PGUSER must be set}
: "${PGPASSWORD:?PGPASSWORD must be set}"
export PGHOST PGPORT PGDATABASE PGUSER PGPASSWORD
GRAFANA_DB=${GRAFANA_DB:-/grafana/grafana.db}
ALERTMANAGER_DIR=${ALERTMANAGER_DIR:-/alertmanager}
GIT_COMMIT=${GIT_COMMIT:-unknown}
MIN_FREE_MB=${BACKUP_MIN_FREE_MB:-256}

log() { printf '%s [backup] %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"; }
now_iso() { date -u +%Y-%m-%dT%H:%M:%SZ; }

record_failure() {
    mkdir -p "$STATE_DIR"
    printf '%s %s\n' "$(now_iso)" "$*" > "$STATE_DIR/last_error"
    log "FAILED: $*"
}

write_manifest() {
    dir=$1
    id=$(basename "$dir")
    version=$(psql -tAc "show server_version" 2>/dev/null | tr -d '[:space:]') || version=unknown
    {
        printf '{\n'
        printf '  "id": "%s",\n' "$id"
        printf '  "created_at": "%s",\n' "$(now_iso)"
        printf '  "status": "ok",\n'
        printf '  "source": {"host": "%s", "database": "%s", "server_version": "%s", "git_commit": "%s"},\n' \
            "$(hostname)" "$PGDATABASE" "${version:-unknown}" "$GIT_COMMIT"
        printf '  "retention_days": %s,\n' "$RETENTION_DAYS"
        printf '  "files": [\n'
        first=1
        while read -r sum path; do
            [ -n "${path:-}" ] || continue
            name=${path#./}
            bytes=$(wc -c < "$dir/$name" | tr -d ' ')
            if [ "$first" -eq 1 ]; then first=0; else printf ',\n'; fi
            printf '    {"path": "%s", "bytes": %s, "sha256": "%s"}' "$name" "$bytes" "$sum"
        done < "$dir/SHA256SUMS"
        printf '\n  ]\n}\n'
    } > "$dir/manifest.json"
}

prune_old_backups() {
    keep=2
    seen=0
    for dir in $(ls -1dt "$BACKUP_DIR"/20* 2>/dev/null || true); do
        [ -d "$dir" ] || continue
        seen=$((seen + 1))
        [ "$seen" -le "$keep" ] && continue
        if [ -n "$(find "$dir" -maxdepth 0 -mtime +"$RETENTION_DAYS" 2>/dev/null)" ]; then
            log "pruning $dir (older than ${RETENTION_DAYS}d)"
            rm -rf "$dir"
        fi
    done
}

run_backup() {
    mkdir -p "$BACKUP_DIR" "$STATE_DIR"
    free_mb=$(df -P -m "$BACKUP_DIR" | awk 'NR==2 {print $4}')
    if [ "${free_mb:-0}" -lt "$MIN_FREE_MB" ]; then
        record_failure "only ${free_mb}MB free on the backup volume (minimum ${MIN_FREE_MB}MB)"
        return 1
    fi

    id=$(date -u +%Y%m%dT%H%M%SZ)
    dir="$BACKUP_DIR/$id"
    mkdir -p "$dir"
    now_iso > "$STATE_DIR/last_attempt"
    log "starting backup $id (database=$PGDATABASE)"

    # Postgres can report healthy over its local socket a moment before it
    # accepts TCP connections (e.g. right after a host reboot). Give it a minute.
    waited=0
    until pg_isready -q -t 5; do
        if [ "$waited" -ge 60 ]; then
            break
        fi
        sleep 5
        waited=$((waited + 5))
    done

    if ! pg_dump -Fc --no-owner --no-privileges -f "$dir/postgres.dump"; then
        rm -rf "$dir"
        record_failure "pg_dump failed for database $PGDATABASE"
        return 1
    fi
    # A dump that pg_restore cannot even list is not a usable backup.
    if ! pg_restore --list "$dir/postgres.dump" > "$dir/postgres.toc"; then
        rm -rf "$dir"
        record_failure "pg_restore --list rejected the new archive"
        return 1
    fi

    if [ -f "$GRAFANA_DB" ] && command -v sqlite3 >/dev/null 2>&1; then
        # Grafana keeps writing (sessions, annotations), so the online backup
        # may collide with a write lock. .timeout + a couple of retries makes
        # this reliable without stopping Grafana.
        attempt=1
        grafana_ok=no
        while [ "$attempt" -le 3 ]; do
            if sqlite3 -cmd ".timeout 20000" "$GRAFANA_DB" ".backup $dir/grafana.db" 2>/dev/null; then
                grafana_ok=yes
                break
            fi
            attempt=$((attempt + 1))
            sleep 3
        done
        if [ "$grafana_ok" = yes ]; then
            log "grafana database copied"
        else
            log "WARNING: grafana database copy failed after 3 attempts, continuing without it"
            rm -f "$dir/grafana.db"
        fi
    else
        log "no grafana database at $GRAFANA_DB, skipping"
    fi

    if [ -d "$ALERTMANAGER_DIR" ]; then
        mkdir -p "$dir/alertmanager"
        for name in silences.json nflog notification-log.json; do
            if [ -f "$ALERTMANAGER_DIR/$name" ]; then
                cp "$ALERTMANAGER_DIR/$name" "$dir/alertmanager/$name"
            fi
        done
        rmdir "$dir/alertmanager" 2>/dev/null || true
    fi

    # -type f: alertmanager/ is a directory once the payload exists, and a
    # shell glob would make sha256sum fail on it and skip the rest of the run.
    ( cd "$dir" && find . -type f ! -name SHA256SUMS | sort | xargs sha256sum > SHA256SUMS )
    write_manifest "$dir"
    # This sidecar runs as root (it must read the Grafana volume), so the
    # artifacts must be handed back to the host user or they cannot be pruned
    # without sudo. BACKUP_OWNER=uid:gid is authoritative and also repairs a
    # bind mount that Docker re-created as root; otherwise inherit the mount
    # owner.
    dir_owner=${BACKUP_OWNER:-}
    if [ -n "$dir_owner" ]; then
        chown "$dir_owner" "$BACKUP_DIR" 2>/dev/null || \
            log "WARNING: could not chown $BACKUP_DIR to $dir_owner"
    else
        dir_owner=$(stat -c '%u:%g' "$BACKUP_DIR" 2>/dev/null || echo "0:0")
    fi
    now_iso > "$STATE_DIR/last_success"
    rm -f "$STATE_DIR/last_error"
    # Relative target so the link is also valid when ./backups is inspected
    # from the host (the absolute /backups path only exists in the container).
    ln -sfn "$id" "$BACKUP_DIR/latest"
    chown -R "$dir_owner" "$dir" "$STATE_DIR" 2>/dev/null || \
        log "WARNING: could not hand $dir back to $dir_owner"
    chown -h "$dir_owner" "$BACKUP_DIR/latest" 2>/dev/null || true
    prune_old_backups
    log "backup $id completed ($(du -sh "$dir" | awk '{print $1}'))"
}

scheduler_loop() {
    log "scheduler every ${INTERVAL}s, retention ${RETENTION_DAYS}d, dir ${BACKUP_DIR}"
    # last_error is removed on success, so its presence means the previous
    # cycle failed: retry now rather than honour a far-off next_run.
    if [ -f "$STATE_DIR/last_error" ]; then
        log "previous cycle failed; retrying now"
        rm -f "$STATE_DIR/next_run"
    fi
    while true; do
        date -u +%s > /tmp/heartbeat
        now=$(date -u +%s)
        next=$(cat "$STATE_DIR/next_run" 2>/dev/null || echo 0)
        if [ "$now" -ge "$next" ]; then
            if run_backup; then
                echo $(( $(date -u +%s) + INTERVAL )) > "$STATE_DIR/next_run"
            else
                log "backup cycle failed; retrying in ${RETRY_INTERVAL}s"
                echo $(( $(date -u +%s) + RETRY_INTERVAL )) > "$STATE_DIR/next_run"
            fi
        fi
        sleep 30
    done
}

case "${1:---loop}" in
    --once)
        if run_backup; then exit 0; else exit 1; fi
        ;;
    --loop)
        scheduler_loop
        ;;
    *)
        echo "usage: $0 [--once|--loop]" >&2
        exit 2
        ;;
esac
