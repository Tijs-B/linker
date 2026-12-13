import type React from 'react';
import { useCallback, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';

import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import {
  Alert,
  AppBar,
  Box,
  Container,
  FormControlLabel,
  IconButton,
  Switch,
  Tab,
  Tabs,
  Toolbar,
  Typography,
} from '@mui/material';

import AwardsList from '../components/tracing/AwardsList.tsx';
import DifficultyTable from '../components/tracing/DifficultyTable.tsx';
import StatsTable from '../components/tracing/StatsTable.jsx';
import TeamsTable from '../components/tracing/TeamsTable.jsx';
import TochtenTable from '../components/tracing/TochtenTable.jsx';
import TrackersTable from '../components/tracing/TrackersTable.tsx';
import WeideGraph from '../components/tracing/WeideGraph.tsx';
import WeideOccupancyTable from '../components/tracing/WeideOccupancyTable.tsx';
import {
  useGetAwardsQuery,
  useGetCheckpointLogsQuery,
  useGetFichesQuery,
  useGetForbiddenAreasQuery,
  useGetStatsQuery,
  useGetTeamsQuery,
  useGetTochtenQuery,
  useGetTrackersQuery,
  useGetUserQuery,
  useGetWeidesQuery,
} from '../services/linker.ts';
import { useTeamEtas } from '../utils/eta.ts';
import { useWeideOccupancy } from '../utils/weides.ts';

export default function TracingPage() {
  const { data: fiches } = useGetFichesQuery();
  const { data: tochten } = useGetTochtenQuery();
  const { data: weides } = useGetWeidesQuery();
  const { data: forbiddenAreas } = useGetForbiddenAreasQuery();
  const { data: stats } = useGetStatsQuery(undefined, {
    pollingInterval: 60000,
    skipPollingIfUnfocused: true,
  });
  const { data: checkpointLogs } = useGetCheckpointLogsQuery();
  const { data: teams } = useGetTeamsQuery();
  const { data: trackers } = useGetTrackersQuery();
  const { data: user } = useGetUserQuery();
  const occupancy = useWeideOccupancy();
  const etas = useTeamEtas();

  const [showFull, setShowFull] = useState(false);
  const [currentTab, setCurrentTab] = useState('tochten');
  const { data: awards } = useGetAwardsQuery(undefined, { skip: currentTab !== 'awards' });

  const onSwitchChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setShowFull(e.target.checked);
  }, []);

  const onTabChange = useCallback((_: React.SyntheticEvent, newValue: string) => {
    setCurrentTab(newValue);
  }, []);

  return (
    <>
      <AppBar position="sticky" color="inherit">
        <Toolbar>
          {/* @ts-expect-error to is not expected but it works? */}
          <IconButton sx={{ mr: 2 }} component={RouterLink} to={-1} color="inherit">
            <ArrowBackIcon />
          </IconButton>
          <Typography variant="h6">Tracing</Typography>
        </Toolbar>
      </AppBar>
      <Container sx={{ pt: 2 }}>
        {user && !user.permissions.includes('change_team') && (
          <Alert severity="warning">
            Maak geen beslissingen op basis van deze gegevens. Contacteer altijd de basis.
          </Alert>
        )}
        <FormControlLabel
          control={<Switch onChange={onSwitchChange} />}
          label="Gebruik statistieken op basis van volledige tocht (A1-B1 i.p.v. A2-A9)"
        />
        <Tabs value={currentTab} onChange={onTabChange}>
          <Tab value="tochten" label="tochten" />
          <Tab value="weides" label="weides" />
          <Tab value="moeilijkheid" label="moeilijkheid" />
          <Tab value="teams" label="teams" />
          <Tab value="trackers" label="trackers" />
          <Tab value="fiches" label="den hele excel" />
          <Tab value="awards" label="awards" />
        </Tabs>
        {currentTab === 'tochten' && tochten && stats && fiches && (
          <Box>
            <h2>Tochten</h2>
            <TochtenTable stats={stats} tochten={tochten} fiches={fiches} showFull={showFull} />
          </Box>
        )}
        {currentTab === 'weides' && (
          <Box>
            <h2>Weides</h2>
            {occupancy && <WeideOccupancyTable occupancy={occupancy} etas={etas} />}
            {tochten && weides && stats && (
              <WeideGraph tochten={tochten} weides={weides} stats={stats} showFull={showFull} />
            )}
          </Box>
        )}
        {currentTab === 'moeilijkheid' && tochten && fiches && stats && (
          <Box>
            <h2>Moeilijkheid per etappe</h2>
            <DifficultyTable tochten={tochten} fiches={fiches} stats={stats} />
          </Box>
        )}
        {currentTab === 'teams' &&
          tochten &&
          fiches &&
          weides &&
          forbiddenAreas &&
          teams &&
          stats &&
          trackers && (
            <Box>
              <h2>Teams</h2>
              <TeamsTable
                teams={teams}
                tochten={tochten}
                fiches={fiches}
                weides={weides}
                forbiddenAreas={forbiddenAreas}
                stats={stats}
                showFull={showFull}
              />
            </Box>
          )}
        {currentTab === 'trackers' && (
          <Box>
            <h2>Trackers</h2>
            <TrackersTable />
          </Box>
        )}
        {currentTab === 'fiches' && fiches && tochten && stats && checkpointLogs && teams && (
          <Box>
            <h2>Fiches</h2>
            <StatsTable
              stats={stats}
              fiches={fiches}
              tochten={tochten}
              checkpointLogs={checkpointLogs}
              teams={teams}
            />
          </Box>
        )}
        {currentTab === 'awards' && awards && teams && tochten && (
          <Box>
            <h2>Awards</h2>
            <Alert severity="info" sx={{ mb: 2 }}>
              Enkel voor de organisatie: Chirolink is geen wedstrijd.
            </Alert>
            <AwardsList awards={awards} teams={teams} tochten={tochten} />
          </Box>
        )}
      </Container>
    </>
  );
}
