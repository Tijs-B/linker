import { useState, useSyncExternalStore } from 'react';

import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import SyncIcon from '@mui/icons-material/Sync';
import {
  Badge,
  IconButton,
  ListItem,
  ListItemIcon,
  ListItemText,
  ListSubheader,
  Menu,
  MenuItem,
  Tooltip,
} from '@mui/material';

import { useGetTeamsQuery } from '../../services/linker.ts';
import { offlineQueue } from '../../services/offline.ts';
import { describeQueuedMutation, useOfflineReplay } from '../../services/offlineSync.ts';
import { toHoursMinutes } from '../../utils/time.ts';

export default function OfflineQueueButton() {
  const items = useSyncExternalStore(offlineQueue.subscribe, offlineQueue.getItems);
  const { data: teams } = useGetTeamsQuery();
  const replay = useOfflineReplay();
  const [anchorEl, setAnchorEl] = useState<Element | null>(null);

  if (items.length === 0) {
    if (anchorEl) {
      setAnchorEl(null);
    }
    return null;
  }

  return (
    <>
      <Tooltip title={`${items.length} wijziging(en) wachten op netwerk`} enterTouchDelay={0}>
        <IconButton edge="end" onClick={(e) => setAnchorEl(e.currentTarget)}>
          <Badge badgeContent={items.length} color="warning">
            <CloudUploadIcon />
          </Badge>
        </IconButton>
      </Tooltip>
      <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={() => setAnchorEl(null)}>
        <ListSubheader>Wachten op netwerk</ListSubheader>
        {items.map((item) => (
          <ListItem key={item.id} dense>
            <ListItemText
              primary={describeQueuedMutation(item, teams)}
              secondary={toHoursMinutes(item.createdAt)}
            />
          </ListItem>
        ))}
        <MenuItem
          onClick={() => {
            replay();
            setAnchorEl(null);
          }}
        >
          <ListItemIcon>
            <SyncIcon />
          </ListItemIcon>
          Nu versturen
        </MenuItem>
      </Menu>
    </>
  );
}
