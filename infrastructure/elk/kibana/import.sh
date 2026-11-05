#!/bin/sh
set -e
until curl -sf -u "elastic:${ELASTIC_PASSWORD}" http://kibana:5601/kibana/api/status | grep -q '"level":"available"'; do
  echo "waiting for Kibana..."; sleep 5
done
curl -sf -X POST -u "elastic:${ELASTIC_PASSWORD}" -H 'kbn-xsrf: true' \
  "http://kibana:5601/kibana/api/saved_objects/_import?overwrite=true" \
  --form file=@/kibana/dashboards.ndjson
echo "dashboards imported"