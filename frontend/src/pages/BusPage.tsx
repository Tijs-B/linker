import { useState } from 'react';
import { Navigate, Link as RouterLink } from 'react-router-dom';

import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { AppBar, Container, IconButton, Tab, Tabs, Toolbar, Typography } from '@mui/material';

import BusBoarding from '../components/bus/BusBoarding.tsx';
import BusPlanning from '../components/bus/BusPlanning.tsx';
import {
  useGetEventQuery,
  useGetOrganizationMembersQuery,
  useGetTeamsQuery,
  useGetUserQuery,
} from '../services/linker.ts';

export default function BusPage() {
  const { data: user } = useGetUserQuery();
  useGetTeamsQuery(undefined, { pollingInterval: 10_000, skipPollingIfUnfocused: true });
  useGetOrganizationMembersQuery(undefined, {
    pollingInterval: 30_000,
    skipPollingIfUnfocused: true,
  });
  useGetEventQuery(undefined, { pollingInterval: 30_000, skipPollingIfUnfocused: true });
  const [selectedTab, setSelectedTab] = useState<'planning' | 'boarding' | null>(null);

  if (user && user.username === null) {
    return <Navigate to={'/login'} />;
  }

  const canPlan = Boolean(user?.permissions.includes('change_team'));
  const canBoard = Boolean(user?.permissions.includes('board_bus'));
  const tab = selectedTab ?? (canPlan ? 'planning' : 'boarding');

  return (
    <>
      <AppBar position="sticky" color="inherit">
        <Toolbar>
          <IconButton sx={{ mr: 2 }} component={RouterLink} to="/" color="inherit">
            <ArrowBackIcon />
          </IconButton>
          <Typography variant="h6">Bus</Typography>
        </Toolbar>
        {canPlan && canBoard && (
          <Tabs value={tab} onChange={(_e, value) => setSelectedTab(value)} variant="fullWidth">
            <Tab value="planning" label="Planning" />
            <Tab value="boarding" label="Op de bus" />
          </Tabs>
        )}
      </AppBar>
      <Container maxWidth="md" sx={{ py: 2 }}>
        {canPlan && tab === 'planning' && <BusPlanning />}
        {canBoard && tab === 'boarding' && <BusBoarding />}
      </Container>
    </>
  );
}
