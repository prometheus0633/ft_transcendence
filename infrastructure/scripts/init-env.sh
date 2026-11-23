#!/bin/sh
# Fill the generatable placeholders of an env file with random values.
# Usage: init-env.sh <env-file>
# Google OAuth values are left as they are: they must come from Google.
set -eu

file="${1:?usage: init-env.sh <env-file>}"

random_value() {
    LC_ALL=C tr -dc 'A-Za-z0-9' </dev/urandom | head -c 48
}

for key in POSTGRES_PASSWORD AUTH_JWT_SECRET MAILPIT_UI_PASSWORD \
           GRAFANA_ADMIN_PASSWORD INTERNAL_EVENTS_SECRET PROPERTY_SERVICE_SECRET \
           ELASTIC_PASSWORD KIBANA_PASSWORD LOGSTASH_WRITER_PASSWORD \
           KIBANA_ENCRYPTION_KEY; do
    if grep -q "^${key}=replace-with" "$file"; then
        value=$(random_value)
        tmp="${file}.tmp"
        sed "s|^${key}=replace-with.*|${key}=${value}|" "$file" >"$tmp"
        mv "$tmp" "$file"
    fi
done
# Seed a platform admin so moderation and role management work out of the box.
if grep -q '^ADMIN_EMAIL=$' "$file"; then
    tmp="${file}.tmp"
    sed -e "s|^ADMIN_EMAIL=$|ADMIN_EMAIL=admin@rentright.local|" \
        -e "s|^ADMIN_PASSWORD=$|ADMIN_PASSWORD=$(random_value | head -c 24)|" "$file" >"$tmp"
    mv "$tmp" "$file"
fi
chmod 600 "$file"
