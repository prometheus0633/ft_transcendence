FROM postgres:17-alpine

WORKDIR /app
COPY backup.sh restore.sh ./
RUN chmod 755 backup.sh restore.sh

ENTRYPOINT ["./backup.sh"]
