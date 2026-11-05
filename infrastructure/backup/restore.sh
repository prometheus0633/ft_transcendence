#!/bin/sh
set -eu

directory="${1:-/backups/latest}"
test -d "$directory"
echo "Backup directory is available: $directory"
