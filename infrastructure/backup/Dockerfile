FROM postgres:17-alpine

RUN apk add --no-cache sqlite

COPY backup.sh restore.sh /usr/local/bin/
RUN chmod 0755 /usr/local/bin/backup.sh /usr/local/bin/restore.sh

ENTRYPOINT ["/usr/local/bin/backup.sh"]
CMD ["--loop"]
