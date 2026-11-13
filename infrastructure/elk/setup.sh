#!/bin/sh
# One-shot Elasticsearch bootstrap (run by the elk_setup compose service).
# Every call is idempotent, so it is safe on every `docker compose up`.
set -e
ES=http://elasticsearch:9200
RETENTION="${ELK_LOG_RETENTION:-7d}"
SNAPSHOT_RETENTION="${ELK_SNAPSHOT_RETENTION:-30d}"

until curl -s -u "elastic:${ELASTIC_PASSWORD}" "$ES/_cluster/health" | grep -qE '"status":"(green|yellow)"'; do
  echo "waiting for Elasticsearch..."; sleep 5
done

call() {   # method, path, JSON body
  code=$(curl -s -o /tmp/resp -w '%{http_code}' -X "$1" -u "elastic:${ELASTIC_PASSWORD}" \
    -H 'Content-Type: application/json' "$ES$2" -d "$3")
  case "$code" in
    2*) echo "OK   $1 $2" ;;
    *)  echo "FAIL $1 $2 -> HTTP $code: $(cat /tmp/resp)"; exit 1 ;;
  esac
}

# Kibana's internal account gets its password
call POST /_security/user/kibana_system/_password "{\"password\":\"${KIBANA_PASSWORD}\"}"

# A limited account for Logstash: it may only write to app-logs-*
call PUT /_security/role/logstash_writer '{"cluster":["monitor"],"indices":[{"names":["app-logs-*"],"privileges":["create_index","create","index","write"]}]}'
call PUT /_security/user/logstash_writer "{\"password\":\"${LOGSTASH_WRITER_PASSWORD}\",\"roles\":[\"logstash_writer\"]}"

# Retention: delete log indices after $RETENTION
call PUT /_ilm/policy/app-logs-policy "{\"policy\":{\"phases\":{\"hot\":{\"actions\":{}},\"delete\":{\"min_age\":\"${RETENTION}\",\"actions\":{\"delete\":{}}}}}}"
call PUT /_index_template/app-logs '{"index_patterns":["app-logs-*"],"template":{"settings":{"index.lifecycle.name":"app-logs-policy","number_of_replicas":0}}}'

# Archive: a snapshot repository and a daily snapshot kept for $SNAPSHOT_RETENTION
call PUT /_snapshot/local_archive '{"type":"fs","settings":{"location":"/usr/share/elasticsearch/snapshots"}}'
call PUT /_slm/policy/daily-snapshots "{\"schedule\":\"0 30 1 * * ?\",\"name\":\"<daily-{now/d}>\",\"repository\":\"local_archive\",\"config\":{\"indices\":[\"app-logs-*\"],\"include_global_state\":false},\"retention\":{\"expire_after\":\"${SNAPSHOT_RETENTION}\",\"min_count\":1,\"max_count\":30}}"

echo "Elasticsearch setup done"
