import { useCallback, useMemo } from 'react';
import { List } from 'react-window';
import { type RowComponentProps } from 'react-window';

import DirectionsBusIcon from '@mui/icons-material/DirectionsBus';
import LocationDisabledIcon from '@mui/icons-material/LocationDisabled';
import NearMeIcon from '@mui/icons-material/NearMe';
import PhoneInTalkIcon from '@mui/icons-material/PhoneInTalk';
import RunningWithErrorsIcon from '@mui/icons-material/RunningWithErrors';
import WifiOffIcon from '@mui/icons-material/WifiOff';
import {
  Badge,
  Chip,
  ListItem,
  ListItemAvatar,
  ListItemButton,
  ListItemText,
  Tooltip,
} from '@mui/material';
import { deepPurple } from '@mui/material/colors';

import {
  useGetBasisQuery,
  useGetFichesQuery,
  useGetForbiddenAreasQuery,
  useGetTochtenQuery,
  useGetTrackersQuery,
  useGetUserQuery,
  useGetWeidesQuery,
} from '../../services/linker.ts';
import type { OrganizationMember, Team } from '../../services/types.ts';
import { trackersActions, useAppDispatch } from '../../store';
import {
  getManualPositionCallMinutes,
  getManualPositionCallText,
} from '../../utils/callReminder.ts';
import { getPositionDescription } from '../../utils/data';
import { type TeamEta, WEIDE_DEADLINE_HOUR, useTeamEtas } from '../../utils/eta.ts';
import { SafetyStatus, useSafetyStatus } from '../../utils/safety.ts';
import { useNow } from '../../utils/time.ts';
import PersonAvatar from '../PersonAvatar';

type TrackerRowDataItem = (OrganizationMember | Team) & {
  secondary: string;
  isOnline: boolean;
  batteryPercentage: number | null;
  callMinutes: number | null;
};

interface TrackerRowProps {
  items: TrackerRowDataItem[];
  onItemClick: (item: Team | OrganizationMember) => void;
  safetyStatus: (location: string | null) => SafetyStatus;
  etas: Record<number, TeamEta> | undefined;
  showTrackerPage: boolean;
}

const TrackerRow = ({
  items,
  index,
  style,
  onItemClick,
  safetyStatus,
  etas,
  showTrackerPage,
}: RowComponentProps<TrackerRowProps>) => {
  const item = items[index];
  const eta = 'member_type' in item ? undefined : etas?.[item.id];
  const dispatch = useAppDispatch();

  const onClick = useCallback(() => {
    const item = items[index];
    if ('member_type' in item) {
      dispatch(trackersActions.selectMember(item.id));
    } else {
      dispatch(trackersActions.selectTeam(item.id));
    }
    onItemClick(item);
  }, [items, dispatch, index, onItemClick]);

  const safeChip = useMemo(() => {
    const item = items[index];
    if (!('last_safety_location' in item)) {
      return null;
    }
    switch (safetyStatus(item.last_safety_location)) {
      case SafetyStatus.UNSAFE:
        return null;
      case SafetyStatus.BUS:
        return <Chip color="warning" variant="outlined" icon={<DirectionsBusIcon />} label="Bus" />;
      case SafetyStatus.SAFE:
        return (
          <Chip color="primary" variant="filled" label={`Safe op ${item.last_safety_location}`} />
        );
      case SafetyStatus.MAYBE:
        return (
          <Chip color="warning" variant="filled" label={`Maybe op ${item.last_safety_location}`} />
        );
    }
  }, [items, index, safetyStatus]);

  const offlineIcon = useMemo(() => {
    const item = items[index];
    if (item.isOnline) {
      return null;
    }
    return (
      <Tooltip title="Geen recente positie">
        <WifiOffIcon fontSize="small" sx={{ mr: 1 }} />
      </Tooltip>
    );
  }, [items, index]);

  const callIcon = useMemo(() => {
    const { callMinutes } = items[index];
    if (callMinutes === null) {
      return null;
    }
    return (
      <Tooltip title={getManualPositionCallText(callMinutes)}>
        <PhoneInTalkIcon color="warning" fontSize="small" sx={{ mr: 1 }} />
      </Tooltip>
    );
  }, [items, index]);

  return (
    <div style={style}>
      <ListItem disablePadding dense>
        <ListItemButton onClick={onClick} sx={{ pl: 1.5, pr: 1.5 }}>
          <ListItemAvatar>
            <Badge badgeContent={'team_notes' in item ? item.team_notes.length : 0} color="primary">
              <PersonAvatar item={item} batteryPercentage={item.batteryPercentage} />
            </Badge>
          </ListItemAvatar>
          <ListItemText
            primary={item.name}
            secondary={item.secondary}
            slotProps={{
              primary: { noWrap: true },
              secondary: { noWrap: true },
            }}
          />
          {callIcon}
          {eta?.late && (
            <RunningWithErrorsIcon
              fontSize="small"
              color="warning"
              titleAccess={`Verwacht op ${eta.weide.name} na ${WEIDE_DEADLINE_HOUR}:00`}
              sx={{ mr: 1 }}
            />
          )}
          {showTrackerPage && 'destination' in item && item.destination && (
            <Tooltip title="Tracker-bestemming ingesteld">
              <NearMeIcon fontSize="small" sx={{ mr: 1, color: deepPurple[500] }} />
            </Tooltip>
          )}
          {showTrackerPage &&
            'location_sharing_enabled' in item &&
            !item.location_sharing_enabled && (
              <Tooltip title="Locatie delen uit">
                <LocationDisabledIcon fontSize="small" color="warning" sx={{ mr: 1 }} />
              </Tooltip>
            )}
          {offlineIcon}
          {safeChip}
        </ListItemButton>
      </ListItem>
    </div>
  );
};

interface TrackerListProps {
  onItemClick: (item: Team | OrganizationMember) => void;
  members: OrganizationMember[];
  teams: Team[];
}

export default function TrackerList({ members, teams, onItemClick }: TrackerListProps) {
  const { data: fiches } = useGetFichesQuery();
  const { data: tochten } = useGetTochtenQuery();
  const { data: weides } = useGetWeidesQuery();
  const { data: basis } = useGetBasisQuery();
  const { data: forbiddenAreas } = useGetForbiddenAreasQuery();
  const { data: trackers } = useGetTrackersQuery();
  const { data: user } = useGetUserQuery();
  const safetyStatus = useSafetyStatus();
  const now = useNow(60_000);

  const items = useMemo(() => {
    const canViewTeamDetails = Boolean(user && user.permissions.includes('view_team_details'));

    let allItems;
    if (canViewTeamDetails) {
      allItems = [...teams, ...members];
    } else {
      allItems = members;
    }
    return allItems.map((item: Team | OrganizationMember) => {
      const result: TrackerRowDataItem = {
        secondary: '-',
        isOnline: false,
        batteryPercentage: null,
        callMinutes: null,
        ...item,
      };
      if (!canViewTeamDetails) {
        return result;
      }
      if (trackers && 'last_safety_location' in item) {
        result.callMinutes = getManualPositionCallMinutes(
          item,
          Boolean(item.tracker && trackers.entities[item.tracker]?.is_online),
          safetyStatus(item.last_safety_location),
          now,
        );
      }
      if (!item.tracker) {
        result.secondary = '⚠️ Geen tracker gekoppeld';
      } else if (
        fiches &&
        tochten &&
        weides &&
        basis &&
        forbiddenAreas &&
        trackers &&
        item.tracker
      ) {
        const tracker = trackers.entities[item.tracker];
        result.isOnline = item.is_online;
        result.batteryPercentage = tracker.battery_percentage;
        if (item.last_position_point) {
          result.secondary = getPositionDescription(item, fiches, tochten, weides, forbiddenAreas);
        }
      }
      return result;
    });
  }, [
    user,
    teams,
    members,
    fiches,
    tochten,
    weides,
    basis,
    forbiddenAreas,
    trackers,
    safetyStatus,
    now,
  ]);

  const etas = useTeamEtas();

  return (
    <List
      rowCount={items.length}
      rowComponent={TrackerRow}
      rowHeight={60}
      rowProps={{
        items,
        onItemClick,
        safetyStatus,
        etas,
        showTrackerPage: Boolean(user?.permissions.includes('manage_tracker_page')),
      }}
    />
  );
}
