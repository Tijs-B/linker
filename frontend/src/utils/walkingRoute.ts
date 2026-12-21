import { useEffect, useRef, useState } from 'react';

import { decode } from '@googlemaps/polyline-codec';
import distance from '@turf/distance';
import { lineString } from '@turf/helpers';
import type { Feature, LineString, Position } from 'geojson';

const ROUTE_URL = '/routing/route';
// Below about 20 m, GPS noise alone would ask for new routes and make the line jump.
const REFRESH_DISTANCE_M = 20;
const MIN_REQUEST_INTERVAL_MS = 5_000;
// Once the team has a route, a poor GPS fix does not replace it.
const MAX_REFRESH_ACCURACY_M = 50;

export interface WalkingRoute {
  coordinates: Position[];
}

interface ValhallaRouteResponse {
  trip: { legs: { shape: string }[] };
}

async function fetchWalkingRoute(origin: Position, destination: Position): Promise<WalkingRoute> {
  const response = await fetch(ROUTE_URL, {
    method: 'POST',
    body: JSON.stringify({
      locations: [
        { lon: origin[0], lat: origin[1] },
        { lon: destination[0], lat: destination[1] },
      ],
      costing: 'pedestrian',
      directions_type: 'none',
    }),
  });
  if (!response.ok) throw new Error(`Routing failed with status ${response.status}`);
  const { trip }: ValhallaRouteResponse = await response.json();
  return {
    coordinates: trip.legs.flatMap((leg) => decode(leg.shape, 6).map(([lat, lng]) => [lng, lat])),
  };
}

// The caller remounts the component when the origin's team or the destination changes,
// so the route never belongs to an old one.
export function useWalkingRoute(origin: Position | null, destination: Position, accuracy?: number) {
  const [route, setRoute] = useState<WalkingRoute | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const lastRequest = useRef<{ origin: Position; time: number; failed: boolean } | null>(null);
  const [longitude, latitude] = origin ?? [];
  const hasRoute = route !== null;

  useEffect(() => {
    if (longitude === undefined || latitude === undefined) return;
    if (hasRoute && accuracy !== undefined && accuracy > MAX_REFRESH_ACCURACY_M) return;
    const origin = [longitude, latitude];
    const last = lastRequest.current;
    if (
      last &&
      (Date.now() - last.time < MIN_REQUEST_INTERVAL_MS ||
        (!last.failed && distance(last.origin, origin, { units: 'meters' }) < REFRESH_DISTANCE_M))
    ) {
      return;
    }
    const request = { origin, time: Date.now(), failed: false };
    lastRequest.current = request;
    fetchWalkingRoute(origin, destination).then(setRoute, () => {
      // Without a route, the page shows the straight line and tries again after the interval,
      // also when the team stands still and the position does not change.
      request.failed = true;
      setTimeout(() => setRetryCount((count) => count + 1), MIN_REQUEST_INTERVAL_MS);
    });
  }, [longitude, latitude, accuracy, hasRoute, destination, retryCount]);

  return route;
}

// The route starts and ends on the nearest path, so dashed lines connect it
// to the origin and to a destination that can be off the path.
export function routeLines(
  origin: Position | null,
  destination: Position,
  route: WalkingRoute | null,
): Feature<LineString>[] {
  if (!origin) return [];
  if (!route) return [lineString([origin, destination], { kind: 'direct' })];
  return [
    lineString(route.coordinates, { kind: 'route' }),
    lineString([origin, route.coordinates[0]], { kind: 'direct' }),
    lineString([route.coordinates[route.coordinates.length - 1], destination], { kind: 'direct' }),
  ];
}
