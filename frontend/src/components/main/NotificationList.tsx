import { useCallback, useMemo } from 'react';
import { List as WindowList } from 'react-window';
import { type RowComponentProps } from 'react-window';

import Battery1BarIcon from '@mui/icons-material/Battery1Bar';
import CheckIcon from '@mui/icons-material/Check';
import CloudOffIcon from '@mui/icons-material/CloudOff';
import LockIcon from '@mui/icons-material/Lock';
import SosIcon from '@mui/icons-material/Sos';
import SportsBarIcon from '@mui/icons-material/SportsBar';
import {
  Avatar,
  IconButton,
  List,
  ListItem,
  ListItemAvatar,
  ListItemButton,
  ListItemText,
} from '@mui/material';
import { grey, orange, red } from '@mui/material/colors';

import { css } from '@emotion/react';

import {
  useGetNotificationsQuery,
  useGetOrganizationMembersQuery,
  useGetTeamsQuery,
  useMarkNotificationAsReadMutation,
} from '../../services/linker.ts';
import type { Notification, OrganizationMember, Team } from '../../services/types.ts';
import { NotificationType } from '../../services/types.ts';
import { trackersActions, useAppDispatch } from '../../store';
import { formatDateTimeShorter, toHoursMinutes } from '../../utils/time.ts';

type NotificationRowDataItem = Omit<Notification, 'team'> & {
  team: Team | null;
  member: OrganizationMember | null;
};

interface NotificationRowProps {
  items: NotificationRowDataItem[];
  onItemClick: (item: Team | OrganizationMember) => void;
  onMarkAsRead: (notification: number) => void;
}

const NotificationRow = ({
  index,
  items,
  style,
  onItemClick,
  onMarkAsRead,
}: RowComponentProps<NotificationRowProps>) => {
  const item = items[index];

  const onClick = useCallback(() => {
    const item = items[index];
    const teamOrMember = item.team || item.member;
    if (!teamOrMember) {
      return;
    }
    onItemClick(teamOrMember);
  }, [items, index, onItemClick]);

  const onMarkThisAsRead = useCallback(() => {
    const item = items[index];
    onMarkAsRead(item.id);
  }, [items, index, onMarkAsRead]);

  let icon;
  let title;
  switch (item.notification_type) {
    case NotificationType.TRACKER_OFFLINE:
      icon = <CloudOffIcon />;
      title = `Tracker offline`;
      break;
    case NotificationType.TRACKER_FAR_AWAY:
      icon = <SportsBarIcon />;
      title = `Tracker van 't padje`;
      break;
    case NotificationType.TRACKER_SOS:
      icon = <SosIcon />;
      title = `SOS tracker`;
      break;
    case NotificationType.TRACKER_LOW_BATTERY:
      icon = <Battery1BarIcon />;
      title = `Tracker batterij`;
      break;
    case NotificationType.TRACKER_IN_FORBIDDEN_AREA:
      icon = <LockIcon />;
      title = `Tracker in verboden gebied`;
      break;
  }

  if (item.team) {
    title = `G${item.team.code} ${title}`;
  } else if (item.member) {
    title = `${item.member.code} ${title}`;
  }

  let avatarColor: string = item.severity === 1 ? red[500] : orange[500];
  let secondary = formatDateTimeShorter(item.sent);
  if (item.resolved) {
    avatarColor = grey[400];
    secondary = `${secondary} – opgelost ${toHoursMinutes(item.resolved)}`;
  }

  return (
    <div style={style}>
      <ListItem
        disablePadding
        dense
        secondaryAction={
          <IconButton edge="end" onClick={onMarkThisAsRead} disabled={item.read}>
            <CheckIcon />
          </IconButton>
        }
        sx={{ bgcolor: item.read || item.resolved ? 'inherit' : grey[100] }}
      >
        <ListItemButton onClick={onClick}>
          <ListItemAvatar>
            <Avatar sx={{ bgcolor: avatarColor }}>{icon}</Avatar>
          </ListItemAvatar>
          <ListItemText
            primary={title}
            secondary={secondary}
            slotProps={{
              primary: {
                noWrap: true,
                sx: {
                  fontWeight: item.read || item.resolved ? 'regular' : 'bold',
                  color: item.resolved ? 'text.disabled' : undefined,
                },
              },
              secondary: {
                noWrap: true,
                sx: { color: item.resolved ? 'text.disabled' : undefined },
              },
            }}
          />
        </ListItemButton>
      </ListItem>
    </div>
  );
};

interface NotificationListProps {
  onItemClick: (item: Team | OrganizationMember) => void;
}

export default function NotificationList({ onItemClick }: NotificationListProps) {
  const { data: notifications } = useGetNotificationsQuery();
  const { data: teams } = useGetTeamsQuery();
  const { data: members } = useGetOrganizationMembersQuery();
  const markAsRead = useMarkNotificationAsReadMutation()[0];

  const dispatch = useAppDispatch();

  const items: NotificationRowDataItem[] = useMemo(() => {
    if (!teams || !members || !notifications) {
      return [];
    }

    return notifications.map((notification) => {
      let team: Team | null = null;
      let member: OrganizationMember | null = null;
      if (notification.team) {
        team = teams.entities[notification.team];
      } else if (notification.tracker) {
        team =
          Object.values(teams.entities).find((t) => t.tracker === notification.tracker) || null;
        member =
          Object.values(members.entities).find((m) => m.tracker === notification.tracker) || null;
      }

      return {
        ...notification,
        team: team || null,
        member: member || null,
      };
    });
  }, [notifications, teams, members]);

  const onClick = useCallback(
    (item: Team | OrganizationMember) => {
      onItemClick(item);
      if ('member_type' in item) {
        dispatch(trackersActions.selectMember(item.id));
      } else {
        dispatch(trackersActions.selectTeam(item.id));
      }
    },
    [dispatch, onItemClick],
  );

  const onMarkAsRead = useCallback(
    (notification: number) => {
      markAsRead(notification);
    },
    [markAsRead],
  );

  if (items.length === 0) {
    return (
      <List>
        <ListItem>
          <ListItemButton>
            <ListItemText primary="Geen meldingen"></ListItemText>
          </ListItemButton>
        </ListItem>
      </List>
    );
  }

  return (
    <WindowList
      css={css`
        max-height: 100%;
      `}
      rowCount={items.length}
      rowComponent={NotificationRow}
      rowHeight={60}
      rowProps={{ items, onItemClick: onClick, onMarkAsRead: onMarkAsRead }}
    />
  );
}
