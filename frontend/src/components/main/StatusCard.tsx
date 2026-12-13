import type React from 'react';
import { useCallback, useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';

import CallIcon from '@mui/icons-material/Call';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import DirectionsIcon from '@mui/icons-material/Directions';
import EditLocationAltIcon from '@mui/icons-material/EditLocationAlt';
import HistoryIcon from '@mui/icons-material/History';
import InfoIcon from '@mui/icons-material/Info';
import PhoneInTalkIcon from '@mui/icons-material/PhoneInTalk';
import RunningWithErrorsIcon from '@mui/icons-material/RunningWithErrors';
import StarIcon from '@mui/icons-material/Star';
import {
  Alert,
  Badge,
  CardActions,
  CardContent,
  CardHeader,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';

import { css } from '@emotion/react';

import {
  useGetCheckpointLogsQuery,
  useGetFichesQuery,
  useGetStatsQuery,
  useGetUserQuery,
} from '../../services/linker.ts';
import type { Team } from '../../services/types.ts';
import {
  selectSelectedItem,
  selectSelectedMember,
  selectSelectedTeam,
  selectSelectedTracker,
  trackersActions,
  useAppDispatch,
  useAppSelector,
} from '../../store';
import {
  getManualPositionCallText,
  useManualPositionCallMinutes,
} from '../../utils/callReminder.ts';
import { getLastCheckpointLog, getNavigationUrl } from '../../utils/data';
import { useTeamEtas } from '../../utils/eta.ts';
import {
  formatDateTimeLong,
  formatDateTimeShorter,
  formatFromNow,
  secondsToHoursMinutes,
} from '../../utils/time';
import PersonAvatar from '../PersonAvatar';
import SafeSelector from '../SafeSelector';
import SmartphoneLocationPinIcon from '../icons/SmartphoneLocationPinIcon.tsx';
import MainCard from './MainCard.tsx';

const cell = css`
  border-bottom: none;
  padding-left: 0;
  padding-right: 0;
`;

function TeamRows({ team }: { team: Team }) {
  const { data: checkpointLogs } = useGetCheckpointLogsQuery();
  const { data: fiches } = useGetFichesQuery();
  const { data: user } = useGetUserQuery();
  const { data: stats } = useGetStatsQuery(undefined, {
    skip: !user || !user.permissions.includes('view_stats'),
  });

  const lastCheckpointLog = checkpointLogs && getLastCheckpointLog(team.id, checkpointLogs);
  const fiche = lastCheckpointLog && fiches && fiches.entities[lastCheckpointLog.fiche];
  const teamStats = stats && stats.teams[team.id];
  const canViewStats = Boolean(user && user.permissions.includes('view_stats'));
  const canViewTeamDetails = Boolean(user && user.permissions.includes('view_team_details'));
  const teamEta = useTeamEtas()?.[team.id];

  return (
    <>
      {canViewTeamDetails && (
        <TableRow>
          <TableCell css={cell}>
            <Typography variant="body2">Laatste fiche</Typography>
          </TableCell>
          <TableCell css={cell}>
            <Typography variant="body2" color="textSecondary">
              {lastCheckpointLog && fiche
                ? `${fiche.display_name} (${formatDateTimeShorter(lastCheckpointLog.arrived)})`
                : '-'}
            </Typography>
          </TableCell>
        </TableRow>
      )}
      {canViewStats && (
        <TableRow>
          <TableCell css={cell}>
            <Typography variant="body2">Snelheid</Typography>
          </TableCell>
          <TableCell css={cell}>
            <Typography variant="body2" color="textSecondary">
              {teamStats && teamStats.avgPartialTochtDeviation
                ? secondsToHoursMinutes(teamStats.avgPartialTochtDeviation)
                : '-'}
            </Typography>
          </TableCell>
        </TableRow>
      )}
      {teamEta && (
        <TableRow>
          <TableCell css={cell}>
            <Typography variant="body2">Verwacht op {teamEta.weide.name}</Typography>
          </TableCell>
          <TableCell css={cell}>
            <Typography
              variant="body2"
              color={teamEta.late ? 'warning' : 'textSecondary'}
              sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}
            >
              {teamEta.late && <RunningWithErrorsIcon fontSize="small" />}
              {teamEta.eta.tz('Europe/Brussels').format('HH:mm')}
            </Typography>
          </TableCell>
        </TableRow>
      )}
      {canViewTeamDetails && (
        <TableRow>
          <TableCell css={cell}>
            <Typography variant="body2">Safe</Typography>
          </TableCell>
          <TableCell css={cell}>
            <SafeSelector team={team} />
          </TableCell>
        </TableRow>
      )}
    </>
  );
}

function TeamCallButton({ team, warning }: { team: Team; warning: boolean }) {
  const [anchorEl, setAnchorEl] = useState<Element | null>(null);

  const onClick = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => setAnchorEl(e.currentTarget),
    [],
  );
  const onClose = useCallback(() => setAnchorEl(null), []);

  return (
    <>
      <Tooltip title="Bellen">
        <IconButton onClick={onClick} color={warning ? 'warning' : 'default'}>
          <CallIcon />
        </IconButton>
      </Tooltip>
      <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={onClose}>
        {team.contact_persons.map((person) => (
          <MenuItem key={person.id} component="a" href={`tel:${person.phone_number}`}>
            {person.is_favorite && (
              <ListItemIcon>
                <StarIcon />
              </ListItemIcon>
            )}
            <ListItemText>{person.name}</ListItemText>
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

function CopyTrackerUrlButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  const [hovered, setHovered] = useState(false);

  const handleClick = useCallback(() => {
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }, [url]);

  return (
    <Tooltip
      title={copied ? 'Gekopieerd!' : 'Kopieer tracker URL'}
      open={copied || hovered}
      onOpen={() => setHovered(true)}
      onClose={() => setHovered(false)}
    >
      <IconButton onClick={handleClick} color={copied ? 'success' : 'default'}>
        {copied ? <CheckIcon /> : <SmartphoneLocationPinIcon />}
      </IconButton>
    </Tooltip>
  );
}

interface StatusCardProps {
  onStartTrackerLogCreation: () => void;
  isCreatingTrackerLog: boolean;
}

export default function StatusCard({
  onStartTrackerLogCreation,
  isCreatingTrackerLog,
}: StatusCardProps) {
  const dispatch = useAppDispatch();
  const selectedTracker = useAppSelector(selectSelectedTracker);
  const selectedItem = useAppSelector(selectSelectedItem);
  const selectedMember = useAppSelector(selectSelectedMember);
  const selectedTeam = useAppSelector(selectSelectedTeam);

  const { data: user } = useGetUserQuery();
  const callMinutes = useManualPositionCallMinutes(selectedTeam);

  const navigateUrl = useMemo(
    () => getNavigationUrl(selectedItem?.last_position_point),
    [selectedItem],
  );

  const canSeeContactPersons = Boolean(user && user.permissions.includes('view_contactperson'));
  const canViewTeamDetails = Boolean(user && user.permissions.includes('view_team_details'));
  const canViewTrackerLogs = Boolean(user && user.permissions.includes('view_trackerlog'));
  const canAddTrackerLog = Boolean(user && user.permissions.includes('add_trackerlog'));

  return (
    <MainCard sx={{ width: '360px' }}>
      <CardHeader
        avatar={
          <PersonAvatar
            item={selectedTeam || selectedMember}
            batteryPercentage={selectedTracker ? selectedTracker.battery_percentage : null}
          />
        }
        title={(selectedTeam || selectedMember)?.name}
        subheader={selectedTeam?.chiro || ''}
        slotProps={{ title: { noWrap: true }, subheader: { noWrap: true } }}
        action={
          <IconButton size="small" onClick={() => dispatch(trackersActions.deselect())}>
            <CloseIcon />
          </IconButton>
        }
      />

      <CardContent>
        <Table size="small">
          <TableBody>
            <TableRow>
              <TableCell css={cell}>
                <Typography variant="body2">Laatste update</Typography>
              </TableCell>
              <TableCell css={cell}>
                <Tooltip
                  title={formatDateTimeLong(selectedItem?.last_position_timestamp)}
                  enterTouchDelay={0}
                >
                  <Typography variant="body2" color="textSecondary">
                    {formatFromNow(selectedItem?.last_position_timestamp)}
                  </Typography>
                </Tooltip>
              </TableCell>
            </TableRow>
            {selectedTeam && <TeamRows team={selectedTeam} />}
          </TableBody>
        </Table>
        {canSeeContactPersons && callMinutes !== null && (
          <Alert severity="warning" icon={<PhoneInTalkIcon fontSize="inherit" />} sx={{ mt: 1 }}>
            {getManualPositionCallText(callMinutes)}
          </Alert>
        )}
      </CardContent>

      <CardActions sx={{ justifyContent: 'space-evenly', pt: 0.5 }} disableSpacing>
        <Tooltip title="Navigeer">
          <IconButton target="_blank" href={navigateUrl || ''} disabled={!navigateUrl}>
            <DirectionsIcon />
          </IconButton>
        </Tooltip>

        {canViewTrackerLogs && (
          <Tooltip title="Geschiedenis">
            <IconButton
              onClick={() => dispatch(trackersActions.setShowHistory(true))}
              disabled={!selectedItem?.last_position_point}
            >
              <HistoryIcon />
            </IconButton>
          </Tooltip>
        )}

        {canAddTrackerLog && (
          <Tooltip title="Manuele locatie">
            <IconButton
              onClick={onStartTrackerLogCreation}
              color={isCreatingTrackerLog ? 'primary' : 'default'}
            >
              <EditLocationAltIcon />
            </IconButton>
          </Tooltip>
        )}

        {canAddTrackerLog && selectedItem?.tracker_url && (
          <CopyTrackerUrlButton url={selectedItem.tracker_url} />
        )}

        {selectedMember && (
          <>
            <Tooltip title="Bellen">
              <IconButton
                component="a"
                href={`tel:${selectedMember.phone_number}`}
                disabled={!selectedMember.phone_number}
              >
                <CallIcon />
              </IconButton>
            </Tooltip>
          </>
        )}

        {selectedTeam && canSeeContactPersons && (
          <TeamCallButton team={selectedTeam} warning={callMinutes !== null} />
        )}

        {selectedTeam && canViewTeamDetails && (
          <Tooltip title="Meer info">
            <IconButton component={RouterLink} to={`/team/${selectedTeam.id}/`}>
              <Badge badgeContent={selectedTeam.team_notes.length} color="primary">
                <InfoIcon />
              </Badge>
            </IconButton>
          </Tooltip>
        )}
      </CardActions>
    </MainCard>
  );
}
