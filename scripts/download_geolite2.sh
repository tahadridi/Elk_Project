#!/usr/bin/env bash
set -euo pipefail

: "${MAXMIND_LICENSE_KEY:?Set MAXMIND_LICENSE_KEY first}"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="$ROOT/infra/geoip"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

mkdir -p "$DEST"

echo "Downloading GeoLite2-City ..."
curl -fsSL \
  "https://download.maxmind.com/app/geoip_download?edition_id=GeoLite2-City&license_key=${MAXMIND_LICENSE_KEY}&suffix=tar.gz" \
  -o "$TMP/GeoLite2-City.tar.gz"

tar -xzf "$TMP/GeoLite2-City.tar.gz" -C "$TMP"
cp "$TMP"/GeoLite2-City_*/GeoLite2-City.mmdb "$DEST/GeoLite2-City.mmdb"

echo "Installed $DEST/GeoLite2-City.mmdb"
