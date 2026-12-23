import { useCallback, useEffect, useMemo, useState } from 'react';
import type { MapLayerMouseEvent } from 'react-map-gl/maplibre';
import { Layer, Source, useMap } from 'react-map-gl/maplibre';

import CloseIcon from '@mui/icons-material/Close';
import DeleteIcon from '@mui/icons-material/Delete';
import DirectionsIcon from '@mui/icons-material/Directions';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
} from '@mui/material';
import { grey } from '@mui/material/colors';

import { feature, featureCollection } from '@turf/helpers';

import {
  useDeletePickupPointMutation,
  useGetPickupPointsQuery,
  useGetUserQuery,
} from '../../services/linker.ts';
import { countPeople, formatWait, useWaitingPlaces } from '../../utils/bus.ts';
import { getNavigationUrl } from '../../utils/data.ts';

export default function PickupPointLayer({ visible }: { visible: boolean }) {
  const { mainMap } = useMap();
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const { data: pickupPoints } = useGetPickupPointsQuery(undefined, {
    pollingInterval: 60000,
    skipPollingIfUnfocused: true,
  });
  const deletePickupPoint = useDeletePickupPointMutation()[0];
  const { data: user } = useGetUserQuery();
  const waitingPlaces = useWaitingPlaces();

  const placeByKey = useMemo(
    () => new Map(waitingPlaces.map((place) => [place.key, place])),
    [waitingPlaces],
  );

  const geojsonData = useMemo(() => {
    if (!pickupPoints) {
      return featureCollection([]);
    }
    return featureCollection(
      Object.values(pickupPoints.entities).map((pickupPoint) => {
        const nbTeams = placeByKey.get(`pickup-${pickupPoint.id}`)?.teams.length ?? 0;
        const label = `${pickupPoint.name} (${nbTeams} ${nbTeams === 1 ? 'team' : 'teams'})`;
        return feature(pickupPoint.point, { label }, { id: pickupPoint.id });
      }),
    );
  }, [pickupPoints, placeByKey]);

  useEffect(() => {
    if (!mainMap) {
      return;
    }
    const onClick = (e: MapLayerMouseEvent) => {
      const id = e.features?.[0]?.id;
      if (id !== undefined) {
        setSelectedId(Number(id));
      }
    };
    mainMap.on('click', 'pickup-points', onClick);
    return () => {
      mainMap.off('click', 'pickup-points', onClick);
    };
  }, [mainMap]);

  const onDialogClose = useCallback(() => setSelectedId(null), []);

  const onDelete = useCallback(() => {
    if (selectedId !== null) {
      deletePickupPoint(selectedId);
      setSelectedId(null);
    }
  }, [selectedId, deletePickupPoint]);

  const selected = selectedId !== null ? pickupPoints?.entities[selectedId] : undefined;
  const selectedPlace = placeByKey.get(`pickup-${selectedId}`);
  const navigateUrl = getNavigationUrl(selected?.point);
  const canDelete = Boolean(user && user.permissions.includes('delete_pickuppoint'));

  return (
    <>
      <Source type="geojson" data={geojsonData}>
        <Layer
          type="symbol"
          id="pickup-points"
          beforeId="map-notes"
          layout={{
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
            'icon-image': 'pickup-point',
            'icon-anchor': 'center',
            'icon-size': 0.5,
            'text-allow-overlap': true,
            'text-field': ['get', 'label'],
            'text-font': ['D-DIN DIN-Bold'],
            'text-size': 13,
            'text-anchor': 'top',
            'text-offset': [0, 1.2],
            visibility: visible ? 'visible' : 'none',
          }}
          paint={{
            'text-color': grey[900],
            'text-halo-color': '#fff',
            'text-halo-width': 1.5,
          }}
        />
      </Source>
      <Dialog open={!!selected} onClose={onDialogClose} fullWidth>
        <DialogTitle>Ophaalpunt {selected?.name}</DialogTitle>
        <IconButton
          onClick={onDialogClose}
          sx={{ position: 'absolute', right: 8, top: 8, color: grey[500] }}
        >
          <CloseIcon />
        </IconButton>
        <DialogContent>
          <DialogContentText>
            {selectedPlace && selectedPlace.teams.length > 0
              ? `${selectedPlace.teams.length} teams (${countPeople(selectedPlace.teams.map(({ team }) => team))} personen) wachten hier: ` +
                selectedPlace.teams
                  .map(({ team, since }) => `${team.code} (${formatWait(since)})`)
                  .join(', ')
              : 'Er wachten hier geen teams.'}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <IconButton target="_blank" href={navigateUrl || ''} disabled={!navigateUrl}>
            <DirectionsIcon />
          </IconButton>
          <Button
            onClick={onDelete}
            variant="outlined"
            color="error"
            startIcon={<DeleteIcon />}
            disabled={!canDelete}
          >
            Verwijder
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
