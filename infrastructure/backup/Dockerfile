# Backup/restore sidecar. Based on the same PostgreSQL major version as the
# database service so pg_dump/pg_restore always match the server.
FROM postgres:17-alpine

# sqlite is only needed to take a consistent copy of Grafana's database while
# Grafana is running; everything else ships with the postgres image.
RUN apk add --no-cache sqlite

COPY backup.sh restore.sh /usr/local/bin/
RUN chmod 0755 /usr/local/bin/backup.sh /usr/local/bin/restore.sh

# Runs as root (the postgres image default): it must read the Grafana volume
# (owned by uid 472) and write the host bind mount. The compose service adds a
# read-only root filesystem, no-new-privileges and a memory cap.
ENTRYPOINT ["/usr/local/bin/backup.sh"]
CMD ["--loop"]
