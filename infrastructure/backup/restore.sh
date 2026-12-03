#!/bin/sh
set -eu

PGHOST=${PGHOST:-postgres}
PGPORT=${PGPORT:-5432}
PGDATABASE=${PGDATABASE:?PGDATABASE must be set}
PGUSER=${PGUSER:?PGUSER must be set}
: "${PGPASSWORD:?PGPASSWORD must be set}"
export PGHOST PGPORT PGDATABASE PGUSER PGPASSWORD
GRAFANA_DIR=${GRAFANA_DIR:-/grafana}
GRAFANA_UID=${GRAFANA_UID:-472}
GRAFANA_GID=${GRAFANA_GID:-472}

BUNDLE=""
WITH_GRAFANA=no
CONFIRM="${RESTORE_CONFIRM:-no}"

for arg in "$@"; do
    case "$arg" in
        --with-grafana) WITH_GRAFANA=yes ;;
        --yes) CONFIRM=yes ;;
        -*) echo "unknown option: $arg" >&2; exit 2 ;;
        *) BUNDLE=$arg ;;
    esac
done

BUNDLE=${BUNDLE:-/backups/latest}
log() { printf '%s [restore] %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"; }

if [ ! -e "$BUNDLE" ]; then
    echo "backup bundle not found: $BUNDLE" >&2
    exit 1
fi
BUNDLE=$(readlink -f "$BUNDLE")
DUMP="$BUNDLE/postgres.dump"

[ -f "$DUMP" ] || { echo "no postgres.dump in $BUNDLE" >&2; exit 1; }

log "verifying checksums in $BUNDLE"
if ! ( cd "$BUNDLE" && sha256sum -c SHA256SUMS >/dev/null ); then
    ( cd "$BUNDLE" && sha256sum -c SHA256SUMS ) || true
    echo "checksum verification FAILED - refusing to restore a corrupted backup" >&2
    exit 1
fi
log "checksums OK"

if [ "$CONFIRM" != "yes" ]; then
    cat >&2 <<EOF
This replaces the current contents of database "$PGDATABASE" on $PGHOST:$PGPORT.
Re-run with --yes (or RESTORE_CONFIRM=yes) to proceed.
Stop the application first to avoid writes during the restore:
    docker compose stop auth chat
EOF
    exit 3
fi

log "restoring $PGDATABASE from $DUMP"
pg_restore --clean --if-exists --no-owner --no-privileges --single-transaction \
    -d "$PGDATABASE" "$DUMP"
log "database restore finished"

if [ "$WITH_GRAFANA" = yes ]; then
    if [ ! -f "$BUNDLE/grafana.db" ]; then
        echo "no grafana.db in $BUNDLE; skipping Grafana restore" >&2
    else
        owner="$GRAFANA_UID:$GRAFANA_GID"
        if [ -e "$GRAFANA_DIR/grafana.db" ]; then
            log "keeping previous Grafana database as grafana.db.before-restore"
            cp -f "$GRAFANA_DIR/grafana.db" "$GRAFANA_DIR/grafana.db.before-restore"
            owner=$(stat -c '%u:%g' "$GRAFANA_DIR/grafana.db" 2>/dev/null || echo "$owner")
            if [ "$owner" = "0:0" ]; then
                owner="$GRAFANA_UID:$GRAFANA_GID"
            fi
        fi
        cp -f "$BUNDLE/grafana.db" "$GRAFANA_DIR/grafana.db"
        rm -f "$GRAFANA_DIR/grafana.db-wal" "$GRAFANA_DIR/grafana.db-shm"
        chown "$owner" "$GRAFANA_DIR/grafana.db" 2>/dev/null || \
            log "WARNING: could not set ownership to $owner; chown it manually if Grafana fails to start"
        chmod 0644 "$GRAFANA_DIR/grafana.db"
        log "grafana database replaced (Grafana must be restarted: docker compose restart grafana)"
    fi
fi

cat <<EOF
Restore complete. Next steps:
  1. docker compose start auth chat
  2. docker compose exec auth wget -qO- http://localhost:9001/actuator/health   # expect {"status":"UP"}
  3. check https://localhost:4430/status/ - every component should be UP
  4. run an integrity query, e.g.
     docker compose exec postgres psql -U "$PGUSER" -d "$PGDATABASE" -c '\\dt'
EOF
