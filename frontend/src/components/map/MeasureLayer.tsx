import { useEffect, useMemo } from 'react';
import { Layer, Marker, Source } from 'react-map-gl/maplibre';

import { Paper, Typography } from '@mui/material';
import { blue } from '@mui/material/colors';

import { featureCollection, lineString, points as turfPoints } from '@turf/helpers';
import length from '@turf/length';
import type { LineString, Point, Position } from 'geojson';

interface MeasureLayerProps {
  points: Position[];
  onStop: () => void;
}

export default function MeasureLayer({ points, onStop }: MeasureLayerProps) {
  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onStop();
      }
    }
    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('keydown', handleEscape);
    };
  }, [onStop]);

  const [data, totalKm] = useMemo(() => {
    const line = points.length > 1 ? lineString(points) : null;
    const lines = line ? [line] : [];
    return [
      featureCollection<LineString | Point>([...lines, ...turfPoints(points).features]),
      line && length(line),
    ];
  }, [points]);

  const lastPoint = points[points.length - 1];

  return (
    <>
      <Source data={data} type="geojson">
        <Layer
          id="measure-line"
          type="line"
          filter={['==', ['geometry-type'], 'LineString']}
          paint={{ 'line-color': blue[700], 'line-width': 3, 'line-dasharray': [2, 1] }}
        />
        <Layer
          id="measure-points"
          type="circle"
          filter={['==', ['geometry-type'], 'Point']}
          paint={{
            'circle-color': '#fff',
            'circle-radius': 4,
            'circle-stroke-color': blue[700],
            'circle-stroke-width': 2,
          }}
        />
      </Source>
      {totalKm !== null && (
        <Marker longitude={lastPoint[0]} latitude={lastPoint[1]} anchor="bottom" offset={[0, -8]}>
          <Paper sx={{ px: 1, py: 0.5, pointerEvents: 'none' }}>
            <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
              {totalKm.toFixed(2)} km
            </Typography>
          </Paper>
        </Marker>
      )}
    </>
  );
}
