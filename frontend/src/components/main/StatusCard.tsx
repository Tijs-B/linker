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
import LocationDisabledIcon from '@mui/icons-material/LocationDisabled';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import NearMeIcon from '@mui/icons-material/NearMe';
import NearMeDisabledIcon from '@mui/icons-material/NearMeDisabled';
import PhoneInTalkIcon from '@mui/icons-material/PhoneInTalk';
import RunningWithErrorsIcon from '@mui/icons-material/RunningWithErrors';
import ShareLocationIcon from '@mui/icons-material/ShareLocation';
import StarIcon from '@mui/icons-material/Star';
import {
  Alert,
  Badge,
  CardActions,
  CardContent,
  CardHeader,
  Chip,
  Divider,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import { deepPurple } from '@mui/material/colors';

import { css } from '@emotion/react';

import {
  useGetCheckpointLogsQuery,
  useGetFichesQuery,
  useGetStatsQuery,
  useGetUserQuery,
  useUpdateTeamTrackerPageMutation,
  useUpdateTeamMutation,
} from '../../services/linker.ts';
import { PositionSource, type Team } from '../../services/types.ts';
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
import BusSelect from '../bus/BusSelect.tsx';
import PickupPointSelect from '../bus/PickupPointSelect.tsx';
import SmartphoneLocationPinIcon from '../icons/SmartphoneLocationPinIcon.tsx';
import MainCard from './MainCard.tsx';

const cell = css`
  border-bottom: none;
  padding-left: 0;
  padding-right: 0;
`;

function SharingChip({ team }: { team: Team }) {
  if (!team.location_sharing_enabled) {
    return (
      <Chip
        size="small"
        color="warning"
        icon={<LocationDisabledIcon />}
        label="Delen uit"
        title="Het team kan zijn locatie niet delen"
      />
    );
  }
  if (team.is_online && team.last_position_source === PositionSource.PHONE_GPS) {
    return (
      <Chip
        size="small"
        color="success"
        icon={<ShareLocationIcon />}
        label="Deelt live"
        title="Er komen posities van de tracker-pagina binnen"
      />
    );
  }
  return (
    <Chip
      size="small"
      variant="outlined"
      icon={<ShareLocationIcon />}
      label="Mag delen"
      title="Het team mag zijn locatie delen, maar deelt nu niet"
    />
  );
}

function TeamRows({ team }: { team: Team }) {
  const { data: checkpointLogs } = useGetCheckpointLogsQuery();
  const { data: fiches } = useGetFichesQuery();
  const { data: user } = useGetUserQuery();
  const updateTeam = useUpdateTeamMutation()[0];
  const { data: stats } = useGetStatsQuery(undefined, {
    skip: !user || !user.permissions.includes('view_stats'),
  });
  const [updateTeamTrackerPage] = useUpdateTeamTrackerPageMutation();

  const lastCheckpointLog = checkpointLogs && getLastCheckpointLog(team.id, checkpointLogs);
  const fiche = lastCheckpointLog && fiches && fiches.entities[lastCheckpointLog.fiche];
  const teamStats = stats && stats.teams[team.id];
  const canViewStats = Boolean(user && user.permissions.includes('view_stats'));
  const canViewTeamDetails = Boolean(user && user.permissions.includes('view_team_details'));
  const teamEta = useTeamEtas()?.[team.id];
  const canManageTrackerPage = Boolean(user && user.permissions.includes('manage_tracker_page'));
  const canChangeTeam = Boolean(user && user.permissions.includes('change_team'));

  return (
  <>
    {canManageTrackerPage && (
      <TableRow>
        <TableCell css={cell}>
          <Typography variant="body2">Tracker-pagina</Typography>
        </TableCell>
        <TableCell css={cell}>
          <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
            <SharingChip team={team} />
            {team.destination && (
              <Chip
                size="small"
                icon={<NearMeIcon />}
                label={team.destination_message || 'Bestemming'}
                title={team.destination_message || undefined}
                onDelete={() => updateTeamTrackerPage({ teamId: team.id, destination: null })}
                sx={{
                  maxWidth: 200,
                  bgcolor: deepPurple[50],
                  color: deepPurple[900],
                  '& .MuiChip-icon': { color: deepPurple[500] },
                }}
              />
            )}
          </Stack>
        </TableCell>
      </TableRow>
    )}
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
    {canChangeTeam && (
      <>
        <TableRow>
          <TableCell css={cell}>
            <Typography variant="body2">Ophaalpunt</Typography>
          </TableCell>
          <TableCell css={cell}>
            <PickupPointSelect
              value={team.pickup_point}
              onChange={(pickup_point) => updateTeam({ id: team.id, pickup_point })}
            />
          </TableCell>
        </TableRow>
        <TableRow>
          <TableCell css={cell}>
            <Typography variant="body2">Bus</Typography>
          </TableCell>
          <TableCell css={cell}>
            <BusSelect value={team.bus} onChange={(bus) => updateTeam({ id: team.id, bus })} />
          </TableCell>
        </TableRow>
      </>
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

interface MoreActionsMenuProps {
  trackerUrl: string | null;
  managedTeam: Team | null;
  onStartDestinationCreation: () => void;
  isCreatingDestination: boolean;
}

function MoreActionsMenu({
  trackerUrl,
  managedTeam,
  onStartDestinationCreation,
  isCreatingDestination,
}: MoreActionsMenuProps) {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [copied, setCopied] = useState(false);
  const [updateTeamTrackerPage] = useUpdateTeamTrackerPageMutation();
  const onClose = useCallback(() => setAnchorEl(null), []);

  const onCopy = useCallback(() => {
    if (!trackerUrl) return;
    navigator.clipboard.writeText(trackerUrl).then(() => {
      setCopied(true);
      setTimeout(() => {
        setAnchorEl(null);
        setCopied(false);
      }, 1000);
    });
  }, [trackerUrl]);

  const onDestination = useCallback(() => {
    setAnchorEl(null);
    onStartDestinationCreation();
  }, [onStartDestinationCreation]);

  const onUpdate = useCallback(
    (changes: Parameters<typeof updateTeamTrackerPage>[0]) => {
      setAnchorEl(null);
      updateTeamTrackerPage(changes);
    },
    [updateTeamTrackerPage],
  );

  if (!trackerUrl && !managedTeam) {
    return null;
  }

  return (
    <>
      <Tooltip title="Meer acties">
        <IconButton
          onClick={(event) => setAnchorEl(event.currentTarget)}
          color={isCreatingDestination ? 'primary' : 'default'}
        >
          <MoreVertIcon />
        </IconButton>
      </Tooltip>
      <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={onClose}>
        {trackerUrl && (
          <MenuItem onClick={onCopy}>
            <ListItemIcon>
              {copied ? <CheckIcon color="success" /> : <SmartphoneLocationPinIcon />}
            </ListItemIcon>
            <ListItemText>{copied ? 'Gekopieerd!' : 'Tracker-link kopiëren'}</ListItemText>
          </MenuItem>
        )}
        {trackerUrl && managedTeam && <Divider />}
        {managedTeam && (
          <MenuItem onClick={onDestination}>
            <ListItemIcon>
              <NearMeIcon color={isCreatingDestination ? 'primary' : undefined} />
            </ListItemIcon>
            <ListItemText>
              {isCreatingDestination
                ? 'Bestemming kiezen stoppen'
                : managedTeam.destination
                  ? 'Bestemming trackerpagina wijzigen'
                  : 'Bestemming trackerpagina instellen'}
            </ListItemText>
          </MenuItem>
        )}
        {managedTeam?.destination && (
          <MenuItem onClick={() => onUpdate({ teamId: managedTeam.id, destination: null })}>
            <ListItemIcon>
              <NearMeDisabledIcon />
            </ListItemIcon>
            <ListItemText>Bestemming trackerpagina verwijderen</ListItemText>
          </MenuItem>
        )}
        {managedTeam && (
          <MenuItem
            onClick={() =>
              onUpdate({
                teamId: managedTeam.id,
                location_sharing_enabled: !managedTeam.location_sharing_enabled,
              })
            }
          >
            <ListItemIcon>
              {managedTeam.location_sharing_enabled ? (
                <LocationDisabledIcon />
              ) : (
                <ShareLocationIcon />
              )}
            </ListItemIcon>
            <ListItemText>
              {managedTeam.location_sharing_enabled
                ? 'Locatie delen uitzetten'
                : 'Locatie delen aanzetten'}
            </ListItemText>
          </MenuItem>
        )}
      </Menu>
    </>
  );
}

interface StatusCardProps {
  onStartTrackerLogCreation: () => void;
  isCreatingTrackerLog: boolean;
  onStartDestinationCreation: () => void;
  isCreatingDestination: boolean;
}

export default function StatusCard({
  onStartTrackerLogCreation,
  isCreatingTrackerLog,
  onStartDestinationCreation,
  isCreatingDestination,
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
  const canManageTrackerPage = Boolean(user && user.permissions.includes('manage_tracker_page'));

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

        <MoreActionsMenu
          trackerUrl={(canAddTrackerLog && selectedItem?.tracker_url) || null}
          managedTeam={(canManageTrackerPage && selectedTeam) || null}
          onStartDestinationCreation={onStartDestinationCreation}
          isCreatingDestination={isCreatingDestination}
        />
      </CardActions>
    </MainCard>
  );
}
