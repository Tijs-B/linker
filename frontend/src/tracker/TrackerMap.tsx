import { type RefObject, useEffect, useRef } from 'react';
import Map, { Layer, type MapRef, Source } from 'react-map-gl/maplibre';

import 'maplibre-gl/dist/maplibre-gl.css';

import { lowZoomContourUrl } from '../utils/dem';

const ZOOM = 14;
const PAN_DURATION_MS = 1000;

interface TrackerMapProps {
  longitude: number;
  latitude: number;
  anchor: RefObject<HTMLElement | null>;
}

export default function TrackerMap({ longitude, latitude, anchor }: TrackerMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapRef>(null);
  const centered = useRef(false);

  useEffect(() => {
    // The location sits under the anchor (the button), not in the middle of the page,
    // so the padding shifts the map center onto the anchor.
    function center(animate: boolean) {
      if (!mapRef.current || !containerRef.current || !anchor.current) return;
      const container = containerRef.current.getBoundingClientRect();
      const target = anchor.current.getBoundingClientRect();
      const dx = 2 * (target.left + target.width / 2 - container.left) - container.width;
      const dy = 2 * (target.top + target.height / 2 - container.top) - container.height;
      const camera = {
        center: [longitude, latitude] as [number, number],
        padding: {
          left: Math.max(dx, 0),
          right: Math.max(-dx, 0),
          top: Math.max(dy, 0),
          bottom: Math.max(-dy, 0),
        },
      };
      // Linear easing keeps the pan continuous when the next GPS update interrupts it.
      if (animate)
        mapRef.current.easeTo({ ...camera, duration: PAN_DURATION_MS, easing: (t) => t });
      else mapRef.current.jumpTo(camera);
      centered.current = true;
    }

    const onResize = () => center(false);
    center(centered.current);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [longitude, latitude, anchor]);

  return (
    <div className="backdrop" ref={containerRef} aria-hidden="true">
      <Map
        ref={mapRef}
        mapStyle="/tiles/style/tracker-v8"
        initialViewState={{ longitude, latitude, zoom: ZOOM }}
        interactive={false}
        attributionControl={false}
      >
        <Source type="vector" tiles={[lowZoomContourUrl]} maxzoom={12}>
          <Layer
            id="contour-lines"
            type="line"
            source-layer="contours"
            filter={['==', ['get', 'level'], 0]}
            paint={{ 'line-color': '#111', 'line-opacity': 0.3, 'line-width': 0.7 }}
          />
          <Layer
            id="contour-lines-index"
            type="line"
            source-layer="contours"
            filter={['>', ['get', 'level'], 0]}
            paint={{ 'line-color': '#111', 'line-opacity': 0.5, 'line-width': 1.4 }}
          />
        </Source>
      </Map>
    </div>
  );
}
