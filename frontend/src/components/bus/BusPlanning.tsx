import { useMemo } from 'react';

import DirectionsIcon from '@mui/icons-material/Directions';
import {
  Box,
  IconButton,
  List,
  ListItem,
  ListItemAvatar,
  ListItemText,
  Paper,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';

import dayjs from 'dayjs';

import { useGetTeamsQuery, useUpdateTeamMutation } from '../../services/linker.ts';
import type { OrganizationMember, Team } from '../../services/types.ts';
import type { WaitingPlace } from '../../utils/bus.ts';
import {
  countPeople,
  formatWait,
  longestWait,
  useBuses,
  useWaitingPlaces,
} from '../../utils/bus.ts';
import { getNavigationUrl } from '../../utils/data.ts';
import { SafetyStatus, useSafetyStatus } from '../../utils/safety.ts';
import { formatFromNow } from '../../utils/time.ts';
import PersonAvatar from '../PersonAvatar.tsx';
import BusSelect from './BusSelect.tsx';

function PlaceCard({ place }: { place: WaitingPlace }) {
  const updateTeam = useUpdateTeamMutation()[0];
  const navigateUrl = getNavigationUrl(place.point);
  const groupBuses = new Set(place.teams.map(({ team }) => team.bus));
  const groupBus = groupBuses.size === 1 ? place.teams[0].team.bus : null;

  const onAssignGroup = (bus: number | null) => {
    for (const { team } of place.teams) {
      if (team.bus !== bus) {
        updateTeam({ id: team.id, bus });
      }
    }
  };

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{ alignItems: { sm: 'center' } }}
      >
        <Box sx={{ flexGrow: 1 }}>
          <Typography variant="h6">
            {place.name}
            <Tooltip title="Navigeer">
              <IconButton target="_blank" href={navigateUrl || ''} disabled={!navigateUrl}>
                <DirectionsIcon />
              </IconButton>
            </Tooltip>
          </Typography>
          <Typography variant="body2" color="textSecondary">
            {place.teams.length} {place.teams.length === 1 ? 'team' : 'teams'} ·{' '}
            {countPeople(place.teams.map(({ team }) => team))} personen · langst{' '}
            {formatWait(longestWait(place))}
          </Typography>
        </Box>
        <Box sx={{ minWidth: 220 }}>
          <BusSelect
            label="Bus voor alle teams"
            value={groupBus}
            placeholder={groupBuses.size > 1 ? 'Verschillende bussen' : 'Geen bus'}
            onChange={onAssignGroup}
          />
        </Box>
      </Stack>
      <List dense>
        {place.teams.map(({ team, since }) => (
          <ListItem key={team.id} disableGutters>
            <ListItemAvatar>
              <PersonAvatar item={team} />
            </ListItemAvatar>
            <ListItemText
              primary={team.name}
              secondary={`Wacht ${formatWait(since)} · ${team.nb_members} personen`}
            />
            <Box sx={{ minWidth: 180, ml: 1 }}>
              <BusSelect value={team.bus} onChange={(bus) => updateTeam({ id: team.id, bus })} />
            </Box>
          </ListItem>
        ))}
      </List>
    </Paper>
  );
}

function BusCard({
  bus,
  teams,
  placeNames,
}: {
  bus: OrganizationMember;
  teams: Team[];
  placeNames: Map<number, string>;
}) {
  const safetyStatus = useSafetyStatus();
  const boarded = teams.filter((t) => safetyStatus(t.last_safety_location) === SafetyStatus.BUS);
  const toPickUp = teams.filter((t) => safetyStatus(t.last_safety_location) !== SafetyStatus.BUS);

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Typography variant="h6">{bus.name}</Typography>
      <Typography variant="body2" color="textSecondary">
        Laatste positie {formatFromNow(bus.last_position_timestamp)}
      </Typography>
      <Typography variant="subtitle2" sx={{ mt: 1 }}>
        In de bus: {boarded.length} teams, {countPeople(boarded)} personen
      </Typography>
      <Typography variant="body2">{boarded.map((team) => team.code).join(', ') || '-'}</Typography>
      <Typography variant="subtitle2" sx={{ mt: 1 }}>
        Op te halen: {toPickUp.length} teams, {countPeople(toPickUp)} personen
      </Typography>
      <Typography variant="body2">
        {toPickUp
          .map((team) => `${team.code} (${placeNames.get(team.id) ?? 'onderweg'})`)
          .join(', ') || '-'}
      </Typography>
    </Paper>
  );
}

export default function BusPlanning() {
  const { data: teams } = useGetTeamsQuery();
  const places = useWaitingPlaces();
  const buses = useBuses();
  const safetyStatus = useSafetyStatus();

  const waitingPlaces = places
    .filter((place) => place.teams.length > 0)
    .sort((a, b) => dayjs(longestWait(a)).diff(longestWait(b)));

  const placeNames = useMemo(
    () => new Map(places.flatMap((place) => place.teams.map(({ team }) => [team.id, place.name]))),
    [places],
  );

  const activeTeams = Object.values(teams?.entities ?? {}).filter(
    (team) => team.bus !== null && safetyStatus(team.last_safety_location) !== SafetyStatus.SAFE,
  );

  return (
    <Stack spacing={2}>
      <Typography variant="h5">Wachtende teams</Typography>
      {waitingPlaces.length === 0 && (
        <Typography color="textSecondary">Er wachten geen teams.</Typography>
      )}
      {waitingPlaces.map((place) => (
        <PlaceCard key={place.key} place={place} />
      ))}
      <Typography variant="h5">Bussen</Typography>
      {buses.map((bus) => (
        <BusCard
          key={bus.id}
          bus={bus}
          teams={activeTeams.filter((team) => team.bus === bus.id)}
          placeNames={placeNames}
        />
      ))}
    </Stack>
  );
}
