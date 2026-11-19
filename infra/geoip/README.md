# GeoIP database

Place `GeoLite2-City.mmdb` in this directory.

Download it from MaxMind using a free account and license key:

```bash
export MAXMIND_LICENSE_KEY="your-key"
./scripts/download_geolite2.sh
```

The `.mmdb` file is git-ignored and must not be committed. Update it monthly.
The application only reads the country code from the City database, but City
also provides city-level data for future dashboards.
