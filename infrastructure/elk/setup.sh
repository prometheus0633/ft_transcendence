#!/bin/sh
set -e
ES=http://elasticsearch:9200

call() {   # method, path, JSON body
  curl -sf -X "$1" -u "elastic:${ELASTIC_PASSWORD}" \
    -H 'Content-Type: application/json' "$ES$2" -d "$3" > /dev/null
  echo "OK  $1 $2"
}

# Kibana's internal account gets its password
call POST /_security/user/kibana_system/_password "{\"password\":\"${KIBANA_PASSWORD}\"}"

# A limited account for Logstash: it may only write to app-logs-*
call PUT /_security/role/logstash_writer '{"cluster":["monitor"],"indices":[{"names":["app-logs-*"],"privileges":["create_index","create","index","write"]}]}'
call PUT /_security/user/logstash_writer "{\"password\":\"${LOGSTASH_WRITER_PASSWORD}\",\"roles\":[\"logstash_writer\"]}"

# Retention: delete log indices after 7 days
call PUT /_ilm/policy/app-logs-policy '{"policy":{"phases":{"hot":{"actions":{}},"delete":{"min_age":"7d","actions":{"delete":{}}}}}}'
call PUT /_index_template/app-logs '{"index_patterns":["app-logs-*"],"template":{"settings":{"index.lifecycle.name":"app-logs-policy","number_of_replicas":0}}}'

# Archive: a snapshot repository and a daily snapshot kept for 30 days
call PUT /_snapshot/local_archive '{"type":"fs","settings":{"location":"/usr/share/elasticsearch/snapshots"}}'
call PUT /_slm/policy/daily-snapshots '{"schedule":"0 30 1 * * ?","name":"<daily-{now/d}>","repository":"local_archive","config":{"indices":["app-logs-*"]},"retention":{"expire_after":"30d","min_count":1,"max_count":30}}'

echo "Elasticsearch setup done"