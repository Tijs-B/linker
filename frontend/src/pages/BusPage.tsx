import { Navigate, Link as RouterLink } from 'react-router-dom';

import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { AppBar, Container, IconButton, Toolbar, Typography } from '@mui/material';

import BusBoarding from '../components/bus/BusBoarding.tsx';
import { useGetEventQuery, useGetTeamsQuery, useGetUserQuery } from '../services/linker.ts';

export default function BusPage() {
  const { data: user } = useGetUserQuery();
  useGetTeamsQuery(undefined, { pollingInterval: 10_000, skipPollingIfUnfocused: true });
  useGetEventQuery(undefined, { pollingInterval: 30_000, skipPollingIfUnfocused: true });

  if (user && user.username === null) {
    return <Navigate to={'/login'} />;
  }

  return (
    <>
      <AppBar position="sticky" color="inherit">
        <Toolbar>
          <IconButton sx={{ mr: 2 }} component={RouterLink} to="/" color="inherit">
            <ArrowBackIcon />
          </IconButton>
          <Typography variant="h6">Bus</Typography>
        </Toolbar>
      </AppBar>
      <Container maxWidth="md" sx={{ py: 2 }}>
        {user?.permissions.includes('board_bus') && <BusBoarding />}
      </Container>
    </>
  );
}
