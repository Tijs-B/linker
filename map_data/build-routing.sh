#!/usr/bin/env bash
# Builds the walking routes of the tracker page for the area around the event.
# Pass the area as min_lon,min_lat,max_lon,max_lat, for example from https://bboxfinder.com.
# Routes stop at the edge of this area, so keep a margin around the event.
set -euo pipefail

bbox="${1:-5.55,50.2,6.0,50.45}"
pbf=map_data/data/sources/belgium.osm.pbf

cd "$(dirname "$0")/.."
mkdir -p "$(dirname "$pbf")" map_data/valhalla

if [ ! -f "$pbf" ]; then
  curl --fail --location --retry 5 --retry-all-errors --output "$pbf.part" \
    https://download.geofabrik.de/europe/belgium-latest.osm.pbf
  mv "$pbf.part" "$pbf"
fi

osmium extract --overwrite --bbox "$bbox" --output map_data/valhalla/area.osm.pbf "$pbf"
docker compose run --rm -e serve_tiles=False -e force_rebuild=True routing
