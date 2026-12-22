#!/usr/bin/env bash
# Calls the running demo with a real sbox Entra token, once per email address.
#   ./try-it.sh ada@hmcts.net ada@example.com
set -euo pipefail

TENANT=${ENTRA_TENANT_ID:-d44f885c-4fac-47bf-afde-d7d861ec4d7b}
LOGIN=${ENTRA_LOGIN_BASE_URL:-https://hmctsextsbox.ciamlogin.com}
CLIENT_ID=${ENTRA_CLIENT_ID:?the app the demo is running with as ENTRA_AUDIENCE and ENTRA_CALLER_APP_ID}
CLIENT_SECRET=${ENTRA_CLIENT_SECRET:?that app\'s secret}
URL=${DEMO_URL:-http://localhost:3200}/entra/attribute-collection-start

TOKEN=$(printf '%s' "$CLIENT_SECRET" | curl -sS --fail -X POST "$LOGIN/$TENANT/oauth2/v2.0/token" \
  -d "client_id=$CLIENT_ID" --data-urlencode "client_secret@-" \
  -d "scope=$CLIENT_ID/.default" -d grant_type=client_credentials | jq -r .access_token)

for email in "${@:-ada@hmcts.net}"; do
  echo "== $email"
  jq -n --arg email "$email" \
    '{data: {userSignUpInfo: {identities: [{signInType: "email", issuerAssignedId: $email}]}}}' |
    curl -sS -X POST "$URL" -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d @- | jq .
done

echo "== no token"
curl -sS -o /dev/null -w '%{http_code}\n' -X POST "$URL" -H 'Content-Type: application/json' -d '{}'
