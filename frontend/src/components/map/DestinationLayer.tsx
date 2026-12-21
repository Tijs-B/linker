import { Layer, Source } from 'react-map-gl/maplibre';

import { deepPurple } from '@mui/material/colors';

import { featureCollection, point } from '@turf/helpers';
import type { LineString, Point } from 'geojson';

import { useGetUserQuery } from '../../services/linker.ts';
import type { Team } from '../../services/types.ts';
import { selectSelectedTeam, useAppSelector } from '../../store';
import { routeLines, useWalkingRoute } from '../../utils/walkingRoute.ts';

export default function DestinationLayer({ visible }: { visible: boolean }) {
  const selectedTeam = useAppSelector(selectSelectedTeam);
  const { data: user } = useGetUserQuery();
  const canManageTrackerPage = Boolean(user?.permissions.includes('manage_tracker_page'));
  const destination = selectedTeam?.destination;

  if (!visible || !canManageTrackerPage || !selectedTeam || !destination) {
    return null;
  }
  return (
    <TeamDestination
      key={`${selectedTeam.id}:${destination.coordinates.join(',')}`}
      team={selectedTeam}
      destination={destination}
    />
  );
}

function TeamDestination({ team, destination }: { team: Team; destination: Point }) {
  const start = team.last_position_point?.coordinates ?? null;
  const route = useWalkingRoute(start, destination.coordinates);
  const data = featureCollection<Point | LineString>([
    ...routeLines(start, destination.coordinates, route),
    point(destination.coordinates, { kind: 'destination' }),
  ]);

  return (
    <Source data={data} type="geojson">
      <Layer
        id="destination-route-casing"
        beforeId="trackers"
        type="line"
        filter={['==', ['get', 'kind'], 'route']}
        layout={{ 'line-cap': 'round', 'line-join': 'round' }}
        paint={{ 'line-color': '#fff', 'line-width': 7 }}
      />
      <Layer
        id="destination-route"
        beforeId="trackers"
        type="line"
        filter={['==', ['get', 'kind'], 'route']}
        layout={{ 'line-cap': 'round', 'line-join': 'round' }}
        paint={{ 'line-color': deepPurple[500], 'line-width': 4 }}
      />
      <Layer
        id="destination-line"
        beforeId="trackers"
        type="line"
        filter={['==', ['get', 'kind'], 'direct']}
        paint={{ 'line-color': deepPurple[500], 'line-width': 3, 'line-dasharray': [2, 2] }}
      />
      <Layer
        id="destination-point"
        beforeId="trackers"
        type="circle"
        filter={['==', ['get', 'kind'], 'destination']}
        paint={{
          'circle-radius': 8,
          'circle-color': '#fff',
          'circle-stroke-width': 4,
          'circle-stroke-color': deepPurple[500],
        }}
      />
    </Source>
  );
}
