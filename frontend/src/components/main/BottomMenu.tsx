import { useCallback } from 'react';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';

import DirectionsBusIcon from '@mui/icons-material/DirectionsBus';
import FormatListNumberedIcon from '@mui/icons-material/FormatListNumbered';
import LogoutIcon from '@mui/icons-material/Logout';
import MapIcon from '@mui/icons-material/Map';
import SettingsIcon from '@mui/icons-material/Settings';
import { BottomNavigation, BottomNavigationAction, Paper } from '@mui/material';

import { useGetUserQuery, useLogoutUserMutation } from '../../services/linker.ts';
import { EventDay } from '../../services/types.ts';
import { useEventDay } from '../../utils/safety.ts';

export default function BottomMenu() {
  const location = useLocation();
  const navigate = useNavigate();
  const isSunday = useEventDay() === EventDay.SUNDAY;
  const logoutUser = useLogoutUserMutation()[0];
  const { data: user } = useGetUserQuery();

  const currentSelection = function (): string | null {
    if (location.pathname === '/') {
      return 'map';
    } else if (location.pathname === '/tracing/') {
      return 'tracing';
    } else if (location.pathname === '/bus/') {
      return 'bus';
    }
    return null;
  };

  const onLogout = useCallback(() => {
    logoutUser();
    navigate('/login/');
  }, [navigate, logoutUser]);

  return (
    <Paper square elevation={3}>
      <BottomNavigation
        value={currentSelection()}
        showLabels
        sx={{ '& .MuiBottomNavigationAction-root': { minWidth: 0, px: 0.5 } }}
      >
        <BottomNavigationAction
          label="Kaart"
          icon={<MapIcon />}
          value="map"
          component={RouterLink}
          to="/"
        />
        {user?.permissions.includes('view_stats') && (
          <BottomNavigationAction
            label="Tracing"
            icon={<FormatListNumberedIcon />}
            value="tracing"
            component={RouterLink}
            to="/tracing/"
          />
        )}
        {isSunday &&
          (user?.permissions.includes('change_team') ||
            user?.permissions.includes('board_bus')) && (
            <BottomNavigationAction
              label="Bus"
              icon={<DirectionsBusIcon />}
              value="bus"
              component={RouterLink}
              to="/bus/"
            />
          )}
        {user?.is_staff && (
          <BottomNavigationAction
            label="Admin"
            icon={<SettingsIcon />}
            value="admin"
            href="/admin/"
          />
        )}
        <BottomNavigationAction
          label="Logout"
          icon={<LogoutIcon />}
          value="logout"
          onClick={onLogout}
        />
      </BottomNavigation>
    </Paper>
  );
}
