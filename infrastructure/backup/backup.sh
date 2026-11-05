#!/bin/sh
set -eu

backup_dir="${BACKUP_DIR:-/backups}"
interval="${BACKUP_INTERVAL_SECONDS:-86400}"
mkdir -p "$backup_dir/state"

while :; do
  date +%s > /tmp/heartbeat
  sleep 30
done
