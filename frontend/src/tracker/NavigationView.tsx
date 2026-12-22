import { useCallback, useEffect, useRef } from 'react';
import Map, { Layer, type MapRef, Source } from 'react-map-gl/maplibre';

import { featureCollection, point } from '@turf/helpers';
import type { LineString, Point, Position } from 'geojson';
import 'maplibre-gl/dist/maplibre-gl.css';

import { routeLines, useWalkingRoute } from '../utils/walkingRoute';
import Attribution from './Attribution';

const FIT_PADDING = { top: 150, bottom: 190, left: 48, right: 48 };
const INITIAL_ZOOM = 15;

interface NavigationViewProps {
  label: string;
  destination: Point;
  message: string;
  position: GeolocationPosition | null;
  canShare: boolean;
  active: boolean;
  status: string;
  error: string | null;
  onToggleActive: () => void;
}

export default function NavigationView({
  label,
  destination,
  message,
  position,
  canShare,
  active,
  status,
  error,
  onToggleActive,
}: NavigationViewProps) {
  const mapRef = useRef<MapRef>(null);
  const [destinationLng, destinationLat] = destination.coordinates;
  const own: Position | null = position
    ? [position.coords.longitude, position.coords.latitude]
    : null;
  const ownRef = useRef(own);
  useEffect(() => {
    ownRef.current = own;
  });

  const fit = useCallback(() => {
    const map = mapRef.current;
    const start = ownRef.current;
    if (!map) return;
    if (!start) {
      map.easeTo({ center: [destinationLng, destinationLat], zoom: INITIAL_ZOOM });
      return;
    }
    map.fitBounds(
      [
        [Math.min(start[0], destinationLng), Math.min(start[1], destinationLat)],
        [Math.max(start[0], destinationLng), Math.max(start[1], destinationLat)],
      ],
      { padding: FIT_PADDING, maxZoom: 17 },
    );
  }, [destinationLng, destinationLat]);

  // Fit once when the destination changes and once when the first GPS fix arrives,
  // so the team can still pan and zoom the map freely in between.
  const hasPosition = own !== null;
  useEffect(() => {
    fit();
  }, [fit, hasPosition]);

  const route = useWalkingRoute(own, destination.coordinates, position?.coords.accuracy);

  const data = featureCollection<Point | LineString>([
    ...routeLines(own, destination.coordinates, route),
    point(destination.coordinates, { kind: 'destination' }),
    ...(own ? [point(own, { kind: 'position' })] : []),
  ]);

  return (
    <div className={`nav ${active ? 'is-active' : ''}`}>
      <Map
        ref={mapRef}
        mapStyle="/tiles/style/outdoor-v8"
        initialViewState={{
          longitude: destinationLng,
          latitude: destinationLat,
          zoom: INITIAL_ZOOM,
        }}
        style={{ position: 'absolute', inset: 0 }}
        attributionControl={false}
      >
        <Source type="geojson" data={data}>
          <Layer
            id="nav-route-casing"
            type="line"
            filter={['==', ['get', 'kind'], 'route']}
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{ 'line-color': '#fff', 'line-width': 9 }}
          />
          <Layer
            id="nav-route"
            type="line"
            filter={['==', ['get', 'kind'], 'route']}
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{ 'line-color': '#1a73e8', 'line-width': 5 }}
          />
          <Layer
            id="nav-direct"
            type="line"
            filter={['==', ['get', 'kind'], 'direct']}
            paint={{ 'line-color': '#111', 'line-width': 3, 'line-dasharray': [1.5, 1.5] }}
          />
          <Layer
            id="nav-destination"
            type="circle"
            filter={['==', ['get', 'kind'], 'destination']}
            paint={{
              'circle-radius': 11,
              'circle-color': '#e4572e',
              'circle-stroke-width': 3,
              'circle-stroke-color': '#111',
            }}
          />
          <Layer
            id="nav-position"
            type="circle"
            filter={['==', ['get', 'kind'], 'position']}
            paint={{
              'circle-radius': 8,
              'circle-color': '#1a73e8',
              'circle-stroke-width': 3,
              'circle-stroke-color': '#fff',
            }}
          />
        </Source>
      </Map>

      <header className="nav-top">
        <h1 className="tracker-label">{label}</h1>
        {message && <p className="card nav-message">{message}</p>}
      </header>

      <div className="nav-bottom">
        <Attribution routing />
        <footer className="card nav-card">
          <div className="nav-info">
            <p className="status">{status}</p>
            {active && <p className="nav-hint">Houd deze pagina open en je scherm aan.</p>}
          </div>
          <button
            className="nav-recenter"
            onClick={fit}
            aria-label="Toon mij en de bestemming"
            title="Toon mij en de bestemming"
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <circle cx="12" cy="12" r="6" fill="none" stroke="currentColor" strokeWidth="2.5" />
              <path d="M12 1v5M12 18v5M1 12h5M18 12h5" stroke="currentColor" strokeWidth="2.5" />
            </svg>
          </button>
          {canShare && (
            <button className="btn-toggle" onClick={onToggleActive} aria-pressed={active}>
              {active ? 'Stop met delen' : 'Deel mijn locatie'}
            </button>
          )}
          {error && <div className="banner">{error}</div>}
        </footer>
      </div>
    </div>
  );
}
