import { Layer, Source } from 'react-map-gl/maplibre';

import { deepPurple } from '@mui/material/colors';

import { featureCollection, lineString, point } from '@turf/helpers';
import type { LineString, Point } from 'geojson';

import { useGetUserQuery } from '../../services/linker.ts';
import { selectSelectedTeam, useAppSelector } from '../../store';

const EMPTY = featureCollection([]);

export default function DestinationLayer({ visible }: { visible: boolean }) {
  const selectedTeam = useAppSelector(selectSelectedTeam);
  const { data: user } = useGetUserQuery();
  const canManageTrackerPage = Boolean(user?.permissions.includes('manage_tracker_page'));
  const destination = canManageTrackerPage ? selectedTeam?.destination : null;
  const start = selectedTeam?.last_position_point;

  const data = destination
    ? featureCollection<Point | LineString>([
        point(destination.coordinates),
        ...(start ? [lineString([start.coordinates, destination.coordinates])] : []),
      ])
    : EMPTY;
  const visibility = visible && destination ? 'visible' : 'none';

  return (
    <Source data={data} type="geojson">
      <Layer
        id="destination-line"
        beforeId="trackers"
        type="line"
        filter={['==', ['geometry-type'], 'LineString']}
        paint={{ 'line-color': deepPurple[500], 'line-width': 3, 'line-dasharray': [2, 2] }}
        layout={{ visibility }}
      />
      <Layer
        id="destination-point"
        beforeId="trackers"
        type="circle"
        filter={['==', ['geometry-type'], 'Point']}
        paint={{
          'circle-radius': 8,
          'circle-color': '#fff',
          'circle-stroke-width': 4,
          'circle-stroke-color': deepPurple[500],
        }}
        layout={{ visibility }}
      />
    </Source>
  );
}
