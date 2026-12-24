import { useCallback, useEffect, useRef, useState } from 'react';
import Map, { Layer, type MapRef, NavigationControl, Source } from 'react-map-gl/maplibre';

import { featureCollection, point } from '@turf/helpers';
import type { LineString, Point, Position } from 'geojson';
import 'maplibre-gl/dist/maplibre-gl.css';

import { routeLines, useWalkingRoute } from '../utils/walkingRoute';
import Attribution from './Attribution';

const FIT_PADDING = { top: 150, bottom: 190, left: 48, right: 48 };
const INITIAL_ZOOM = 15;
const ROUTE_COLOR = '#1a73e8';
const ARROW_IMAGE = 'nav-arrow';
const FLAG_IMAGE = 'nav-flag';
const IMAGE_PIXEL_RATIO = 2;

function drawImage(
  width: number,
  height: number,
  draw: (context: CanvasRenderingContext2D) => void,
): ImageData {
  const canvas = document.createElement('canvas');
  canvas.width = width * IMAGE_PIXEL_RATIO;
  canvas.height = height * IMAGE_PIXEL_RATIO;
  const context = canvas.getContext('2d')!;
  context.scale(IMAGE_PIXEL_RATIO, IMAGE_PIXEL_RATIO);
  context.lineCap = 'round';
  context.lineJoin = 'round';
  draw(context);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

function createArrowImage(): ImageData {
  const size = 24;
  return drawImage(size, size, (context) => {
    context.beginPath();
    context.moveTo(size * 0.35, size * 0.2);
    context.lineTo(size * 0.7, size * 0.5);
    context.lineTo(size * 0.35, size * 0.8);
    context.strokeStyle = '#fff';
    context.lineWidth = 6.5;
    context.stroke();
    context.strokeStyle = ROUTE_COLOR;
    context.lineWidth = 3;
    context.stroke();
  });
}

// The pole stands FLAG_POLE_X px from the left edge, so the layer shifts the image by that
// amount to put the foot of the pole on the destination.
const FLAG_POLE_X = 5;

function createFlagImage(): ImageData {
  const width = 38;
  const height = 44;
  const flagLeft = FLAG_POLE_X;
  const flagTop = 3;
  const columns = 4;
  const rows = 3;
  const square = 7;
  const flagWidth = columns * square;
  const flagHeight = rows * square;
  return drawImage(width, height, (context) => {
    const pole = () => {
      context.beginPath();
      context.moveTo(FLAG_POLE_X, flagTop);
      context.lineTo(FLAG_POLE_X, height - 3);
      context.stroke();
    };
    context.strokeStyle = '#fff';
    context.lineWidth = 5;
    context.strokeRect(flagLeft, flagTop, flagWidth, flagHeight);
    pole();
    context.strokeStyle = '#111';
    context.lineWidth = 3;
    pole();

    context.fillStyle = '#fff';
    context.fillRect(flagLeft, flagTop, flagWidth, flagHeight);
    context.fillStyle = '#111';
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        if ((row + column) % 2 === 0) {
          context.fillRect(flagLeft + column * square, flagTop + row * square, square, square);
        }
      }
    }
    context.lineWidth = 2;
    context.strokeRect(flagLeft, flagTop, flagWidth, flagHeight);
  });
}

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
  const [imagesReady, setImagesReady] = useState(false);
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
        maxPitch={0}
        onLoad={(event) => {
          event.target.addImage(ARROW_IMAGE, createArrowImage(), {
            pixelRatio: IMAGE_PIXEL_RATIO,
          });
          event.target.addImage(FLAG_IMAGE, createFlagImage(), { pixelRatio: IMAGE_PIXEL_RATIO });
          setImagesReady(true);
        }}
      >
        <NavigationControl showZoom={false} />
        <Source type="geojson" data={data}>
          <Layer
            id="nav-route-casing"
            type="line"
            filter={['==', ['get', 'kind'], 'route']}
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{ 'line-color': '#fff', 'line-width': 11 }}
          />
          <Layer
            id="nav-route"
            type="line"
            filter={['==', ['get', 'kind'], 'route']}
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{ 'line-color': ROUTE_COLOR, 'line-width': 7 }}
          />
          <Layer
            id="nav-direct"
            type="line"
            filter={['==', ['get', 'kind'], 'direct']}
            paint={{ 'line-color': '#111', 'line-width': 3, 'line-dasharray': [1.5, 1.5] }}
          />
          {imagesReady && (
            <Layer
              id="nav-arrows"
              type="symbol"
              filter={['in', ['get', 'kind'], ['literal', ['route', 'direct']]]}
              layout={{
                'symbol-placement': 'line',
                'symbol-spacing': 50,
                'icon-image': ARROW_IMAGE,
                'icon-allow-overlap': true,
                'icon-ignore-placement': true,
              }}
            />
          )}
          {imagesReady && (
            <Layer
              id="nav-destination"
              type="symbol"
              filter={['==', ['get', 'kind'], 'destination']}
              layout={{
                'icon-image': FLAG_IMAGE,
                'icon-anchor': 'bottom-left',
                'icon-offset': [-FLAG_POLE_X, 0],
                'icon-allow-overlap': true,
                'icon-ignore-placement': true,
              }}
            />
          )}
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
