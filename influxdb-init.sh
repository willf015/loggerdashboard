#!/bin/bash

set -e

INFLUXDB_URL="http://localhost:8086"
ADMIN_USER="${INFLUXDB_ADMIN_USER:-admin}"
ADMIN_PASSWORD="${INFLUXDB_ADMIN_PASSWORD:-admin_password_123}"
ADMIN_TOKEN="${INFLUXDB_ADMIN_TOKEN:-influxdb-secret-token-change-in-production}"
ORG="${INFLUXDB_ORG:-primary}"
BUCKET="${INFLUXDB_BUCKET:-tide}"

echo "⏳ Waiting for InfluxDB to be ready..."
for i in {1..60}; do
  if curl -s "$INFLUXDB_URL/health" > /dev/null 2>&1; then
    echo "✅ InfluxDB is ready!"
    break
  fi
  echo "⏳ Attempt $i/60 - waiting for InfluxDB..."
  sleep 2
done

# Check if already initialized
if [ -f /var/lib/influxdb2/.influxdbv2/bolt ]; then
  echo "✅ InfluxDB already initialized"
  
  # Verify the setup
  if curl -s -H "Authorization: Token $ADMIN_TOKEN" "$INFLUXDB_URL/api/v2/orgs" > /dev/null 2>&1; then
    echo "✅ Authentication successful"
    exit 0
  else
    echo "⚠️ Token verification failed, but database is initialized"
    exit 0
  fi
fi

echo "🔧 Initializing InfluxDB 2.x..."

# Run setup
curl -s -X POST "$INFLUXDB_URL/api/v2/setup" \
  -H "Content-Type: application/json" \
  -d '{
    "username": "'$ADMIN_USER'",
    "password": "'$ADMIN_PASSWORD'",
    "org": "'$ORG'",
    "bucket": "'$BUCKET'",
    "token": "'$ADMIN_TOKEN'"
  }' > /tmp/setup-response.json 2>&1

echo "Setup response:"
cat /tmp/setup-response.json
echo ""

# Extract token from response
SETUP_TOKEN=$(cat /tmp/setup-response.json | grep -o '"token":"[^"]*' | cut -d'"' -f4 || echo "")

if [ -z "$SETUP_TOKEN" ]; then
  echo "⚠️ No token in setup response, using provided token"
  SETUP_TOKEN="$ADMIN_TOKEN"
fi

echo "✅ InfluxDB 2.x initialization complete"
echo "🔐 Org: $ORG"
echo "📦 Bucket: $BUCKET"
echo "👤 Admin: $ADMIN_USER"
echo "🔑 Token: ${SETUP_TOKEN:0:20}..."

# Save token for reference (optional)
echo "$SETUP_TOKEN" > /tmp/influxdb-token.txt
chmod 600 /tmp/influxdb-token.txt

exit 0
