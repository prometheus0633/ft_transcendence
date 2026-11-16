# ELK log management

```
auth / chat / property / booking  --(TCP 5000, JSON lines)-->  Logstash
   logstash-logback-encoder                                      | parse, normalise, redact
                                                                 v
                                     Elasticsearch  app-logs-YYYY.MM.dd
                                                                 |
                                     Kibana  https://localhost:4430/kibana/
```

| Piece | Where |
|---|---|
| Shipping | `backend/*/src/main/resources/logback-spring.xml` (console + async TCP appender, field `service`) |
| Pipeline | `logstash/pipeline/logstash.conf` (lowercase `level`, rename logger/thread, tag exceptions, redact bearer tokens/passwords) |
| Bootstrap | `setup.sh`, run once per `up` by `elk_setup` (idempotent) |
| Dashboards | `kibana/dashboards.ndjson`, imported by `kibana_import`: **Application logs**, **Errors** |

**Retention**: ILM policy `app-logs-policy` deletes indices older than `ELK_LOG_RETENTION` (default 7d).
**Archiving**: SLM policy `daily-snapshots` snapshots `app-logs-*` every night at 01:30 into the
`local_archive` repository (`es_snapshots` volume), kept `ELK_SNAPSHOT_RETENTION` (default 30d).

**Security**: Elasticsearch security is on; every client authenticates. Logstash uses
`logstash_writer`, which may only write `app-logs-*`. Kibana uses `kibana_system`. Neither
Elasticsearch nor Logstash is published on the host; Kibana is only reachable through the
nginx TLS gateway and asks for a login (`elastic` / `ELASTIC_PASSWORD`).

## Setup
Copy `ELASTIC_PASSWORD`, `KIBANA_PASSWORD`, `LOGSTASH_WRITER_PASSWORD` and `KIBANA_ENCRYPTION_KEY`
from `.env.example` to your `.env` with real values. If Elasticsearch exits with
`max virtual memory areas vm.max_map_count is too low`, run once on the host:
`sudo sysctl -w vm.max_map_count=262144`.

## Demo
```bash
# trigger some logs (failed login = WARN in auth)
curl -sk https://localhost:4430/api/v1/auth/login -H 'Content-Type: application/json' -d '{"email":"x@y.z","password":"wrong-password"}'
# retention / archive state
docker exec elasticsearch_container sh -c 'curl -s -u elastic:$ELASTIC_PASSWORD localhost:9200/_cat/indices/app-logs-*?v'
docker exec elasticsearch_container sh -c 'curl -s -u elastic:$ELASTIC_PASSWORD localhost:9200/_ilm/policy/app-logs-policy?pretty'
docker exec elasticsearch_container sh -c 'curl -s -XPOST -u elastic:$ELASTIC_PASSWORD localhost:9200/_slm/policy/daily-snapshots/_execute'
```
