import { useMemo, useState } from 'react';

import DirectionsBusIcon from '@mui/icons-material/DirectionsBus';
import PhoneInTalkIcon from '@mui/icons-material/PhoneInTalk';
import {
  Box,
  Chip,
  FormControlLabel,
  Paper,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
} from '@mui/material';

import dayjs, { type Dayjs } from 'dayjs';

import {
  useGetOrganizationMembersQuery,
  useGetTeamsQuery,
  useGetTrackersQuery,
} from '../../services/linker.ts';
import type { OrganizationMember, Team, Tracker } from '../../services/types.ts';
import {
  getManualPositionCallMinutes,
  getManualPositionCallText,
} from '../../utils/callReminder.ts';
import { getPositionSourceLabel } from '../../utils/data.ts';
import { SafetyStatus, useSafetyStatus } from '../../utils/safety.ts';
import { formatDateTimeLong, useNow } from '../../utils/time.ts';

// Mirrors TRACKER_OFFLINE_MINUTES in the backend, which computes `is_online`.
const TRACKER_OFFLINE_MINUTES = 12;

const POLLING_OPTIONS = { pollingInterval: 20_000, skipPollingIfUnfocused: true };

interface TrackerRowData {
  tracker: Tracker;
  team: Team | null;
  member: OrganizationMember | null;
  status: SafetyStatus | null;
}

function rank({ team, member, status }: TrackerRowData): number {
  if (team && status !== SafetyStatus.SAFE) {
    return 0;
  }
  return member ? 1 : 2;
}

function Age({ timestamp, now }: { timestamp: string | null; now: Dayjs }) {
  if (!timestamp) {
    return <>nooit</>;
  }
  return (
    <Tooltip title={formatDateTimeLong(timestamp)} enterTouchDelay={0}>
      <span>{dayjs(timestamp).from(now)}</span>
    </Tooltip>
  );
}

function SafetyChip({ team, status }: { team: Team; status: SafetyStatus }) {
  switch (status) {
    case SafetyStatus.UNSAFE:
      return <Chip size="small" color="error" variant="outlined" label="Niet safe" />;
    case SafetyStatus.BUS:
      return (
        <Chip
          size="small"
          color="warning"
          variant="outlined"
          icon={<DirectionsBusIcon />}
          label="Bus"
        />
      );
    case SafetyStatus.SAFE:
      return <Chip size="small" color="primary" label={`Safe op ${team.last_safety_location}`} />;
    case SafetyStatus.MAYBE:
      return <Chip size="small" color="warning" label={`Maybe op ${team.last_safety_location}`} />;
  }
}

export default function TrackersTable() {
  const { data: trackers } = useGetTrackersQuery(undefined, POLLING_OPTIONS);
  const { data: teams } = useGetTeamsQuery(undefined, POLLING_OPTIONS);
  const { data: members } = useGetOrganizationMembersQuery(undefined, POLLING_OPTIONS);
  const safetyStatus = useSafetyStatus();
  const now = useNow(30_000);

  const [hideSafe, setHideSafe] = useState(true);
  const [onlyOffline, setOnlyOffline] = useState(false);

  const rows = useMemo(() => {
    if (!trackers || !teams || !members) {
      return [];
    }
    const teamByTracker = new Map<number, Team>();
    Object.values(teams.entities).forEach((team) => {
      if (team.tracker) {
        teamByTracker.set(team.tracker, team);
      }
    });
    const memberByTracker = new Map<number, OrganizationMember>();
    Object.values(members.entities).forEach((member) => {
      if (member.tracker) {
        memberByTracker.set(member.tracker, member);
      }
    });

    return Object.values(trackers.entities)
      .map((tracker): TrackerRowData => {
        const team = teamByTracker.get(tracker.id) ?? null;
        return {
          tracker,
          team,
          member: memberByTracker.get(tracker.id) ?? null,
          status: team && safetyStatus(team.last_safety_location),
        };
      })
      .filter(
        (row) =>
          !(hideSafe && row.status === SafetyStatus.SAFE) &&
          !(onlyOffline && row.tracker.is_online),
      )
      .sort((a, b) => {
        const byRank = rank(a) - rank(b);
        if (byRank !== 0) {
          return byRank;
        }
        const aTime = a.tracker.last_log_datetime ? Date.parse(a.tracker.last_log_datetime) : 0;
        const bTime = b.tracker.last_log_datetime ? Date.parse(b.tracker.last_log_datetime) : 0;
        return aTime - bTime;
      });
  }, [trackers, teams, members, safetyStatus, hideSafe, onlyOffline]);

  return (
    <>
      <Box>
        <FormControlLabel
          control={<Switch checked={hideSafe} onChange={(e) => setHideSafe(e.target.checked)} />}
          label="Verberg trackers van safe teams"
        />
        <FormControlLabel
          control={
            <Switch checked={onlyOffline} onChange={(e) => setOnlyOffline(e.target.checked)} />
          }
          label={`Enkel trackers zonder data sinds meer dan ${TRACKER_OFFLINE_MINUTES} min`}
        />
      </Box>
      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Tracker</TableCell>
              <TableCell>Gekoppeld aan</TableCell>
              <TableCell>Safe</TableCell>
              <TableCell>Laatste data</TableCell>
              <TableCell>Batterij</TableCell>
              <TableCell>Laatste positie</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map(({ tracker, team, member, status }) => {
              const owner = team ?? member;
              const callMinutes =
                team && status
                  ? getManualPositionCallMinutes(team, tracker.is_online, status, now)
                  : null;
              return (
                <TableRow key={tracker.id}>
                  <TableCell>{tracker.tracker_name}</TableCell>
                  <TableCell>
                    {team
                      ? `${team.direction}${team.code} ${team.name}`
                      : member
                        ? `${member.code} ${member.name}`
                        : '-'}
                  </TableCell>
                  <TableCell>
                    {team && status ? <SafetyChip team={team} status={status} /> : '-'}
                  </TableCell>
                  <TableCell sx={{ color: tracker.is_online ? undefined : 'error.main' }}>
                    <Age timestamp={tracker.last_log_datetime} now={now} />
                  </TableCell>
                  <TableCell>
                    {tracker.battery_percentage === null ? '-' : `${tracker.battery_percentage}%`}
                  </TableCell>
                  <TableCell>
                    {owner?.last_position_source ? (
                      <>
                        {getPositionSourceLabel(owner.last_position_source)}{' '}
                        <Age timestamp={owner.last_position_timestamp} now={now} />
                        {callMinutes !== null && (
                          <Tooltip title={getManualPositionCallText(callMinutes)}>
                            <PhoneInTalkIcon
                              color="warning"
                              fontSize="small"
                              sx={{ ml: 1, verticalAlign: 'middle' }}
                            />
                          </Tooltip>
                        )}
                      </>
                    ) : (
                      '-'
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
    </>
  );
}
