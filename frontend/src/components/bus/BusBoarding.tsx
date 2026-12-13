import { useMemo, useState } from 'react';

import { Box, Button, Paper, Stack, TextField, Typography } from '@mui/material';

import { useSnackbar } from 'notistack';

import {
  useBoardBusMutation,
  useGetTeamsQuery,
  useUnboardBusMutation,
} from '../../services/linker.ts';
import { isQueuedError } from '../../services/offline.ts';
import type { Team } from '../../services/types.ts';
import { SafetyStatus, useSafetyStatus } from '../../utils/safety.ts';
import PersonAvatar from '../PersonAvatar.tsx';

const bigButton = { minHeight: 56, minWidth: 160, fontSize: '1.1rem' };

function TeamRow({ team, onBus }: { team: Team; onBus: boolean }) {
  const { enqueueSnackbar } = useSnackbar();
  const [boardBus, { isLoading: isBoarding }] = useBoardBusMutation();
  const [unboardBus, { isLoading: isUnboarding }] = useUnboardBusMutation();

  const onBoard = () =>
    boardBus({ id: team.id, last_safety_location_at: new Date().toISOString() })
      .unwrap()
      .catch((error) => {
        if (!isQueuedError(error)) {
          enqueueSnackbar(`${team.code} op de bus zetten mislukt`, { variant: 'error' });
        }
      });
  const onUndo = () =>
    unboardBus(team.id)
      .unwrap()
      .catch((error) => {
        if (!isQueuedError(error)) {
          enqueueSnackbar(`Ongedaan maken voor ${team.code} mislukt`, { variant: 'error' });
        }
      });

  return (
    <Stack
      direction="row"
      spacing={2}
      sx={{ alignItems: 'center', py: 1, borderTop: 1, borderColor: 'divider' }}
    >
      <PersonAvatar item={team} sx={{ width: 48, height: 48 }} />
      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
        <Typography variant="subtitle1" noWrap>
          {team.name}
        </Typography>
        <Typography variant="body2" color="textSecondary" noWrap>
          {team.nb_members} personen
          {!onBus && team.last_safety_location && ` · ${team.last_safety_location}`}
        </Typography>
      </Box>
      {onBus ? (
        <Button variant="outlined" onClick={onUndo} disabled={isUnboarding} sx={bigButton}>
          Ongedaan maken
        </Button>
      ) : (
        <Button
          variant="contained"
          color="success"
          onClick={onBoard}
          disabled={isBoarding}
          sx={bigButton}
        >
          Op de bus
        </Button>
      )}
    </Stack>
  );
}

function matches(team: Team, keyword: string): boolean {
  const search = keyword.trim().toLowerCase();
  return (
    !search ||
    team.code.toLowerCase().includes(search) ||
    String(team.number).includes(search) ||
    team.name.toLowerCase().includes(search)
  );
}

export default function BusBoarding() {
  const { data: teams } = useGetTeamsQuery();
  const safetyStatus = useSafetyStatus();
  const [keyword, setKeyword] = useState('');

  const { waiting, onBus } = useMemo(() => {
    const sorted = Object.values(teams?.entities ?? {}).sort((a, b) => a.number - b.number);
    const statusOf = (team: Team) => safetyStatus(team.last_safety_location);
    return {
      waiting: sorted.filter(
        (team) =>
          statusOf(team) !== SafetyStatus.SAFE &&
          statusOf(team) !== SafetyStatus.BUS &&
          matches(team, keyword),
      ),
      onBus: sorted.filter((team) => statusOf(team) === SafetyStatus.BUS),
    };
  }, [teams, safetyStatus, keyword]);

  return (
    <Stack spacing={2}>
      <TextField
        placeholder="Zoek op nummer of naam"
        value={keyword}
        onChange={(e) => setKeyword(e.target.value)}
        fullWidth
      />
      <Paper variant="outlined" sx={{ px: 2, pt: 2, pb: 1 }}>
        <Typography variant="h6">Teams</Typography>
        {waiting.length === 0 && (
          <Typography color="textSecondary" sx={{ py: 1 }}>
            Geen teams gevonden.
          </Typography>
        )}
        {waiting.map((team) => (
          <TeamRow key={team.id} team={team} onBus={false} />
        ))}
      </Paper>
      {onBus.length > 0 && (
        <Paper variant="outlined" sx={{ px: 2, pt: 2, pb: 1 }}>
          <Typography variant="h6">In de bus</Typography>
          <Typography variant="body2" color="textSecondary">
            {onBus.length} {onBus.length === 1 ? 'team' : 'teams'} ·{' '}
            {onBus.reduce((total, team) => total + team.nb_members, 0)} personen
          </Typography>
          {onBus.map((team) => (
            <TeamRow key={team.id} team={team} onBus />
          ))}
        </Paper>
      )}
    </Stack>
  );
}
