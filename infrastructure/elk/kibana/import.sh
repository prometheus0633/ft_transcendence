#!/bin/sh
# One-shot import of the saved Kibana data view and dashboards
# ("Application logs", "Errors"). Run by the kibana_import compose service.
set -e
KB=http://kibana:5601/kibana
until curl -s -u "elastic:${ELASTIC_PASSWORD}" "$KB/api/status" | grep -q '"level":"available"'; do
  echo "waiting for Kibana..."; sleep 5
done
curl -sf -X POST -u "elastic:${ELASTIC_PASSWORD}" -H 'kbn-xsrf: true' \
  "$KB/api/saved_objects/_import?overwrite=true" \
  --form file=@/kibana/dashboards.ndjson
echo
echo "dashboards imported"
