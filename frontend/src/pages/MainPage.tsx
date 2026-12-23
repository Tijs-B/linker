import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LngLat } from 'react-map-gl/maplibre';
import { useMap } from 'react-map-gl/maplibre';
import { Navigate } from 'react-router-dom';

import { Paper, useMediaQuery, useTheme } from '@mui/material';

import { css } from '@emotion/react';
import Fuse from 'fuse.js';
import type { SnackbarKey } from 'notistack';
import { useSnackbar } from 'notistack';

import BottomMenu from '../components/main/BottomMenu';
import CreateMapNoteDialog from '../components/main/CreateMapNoteDialog.tsx';
import CreatePickupPointDialog from '../components/main/CreatePickupPointDialog.tsx';
import CreateTrackerLogDialog from '../components/main/CreateTrackerLogDialog.tsx';
import HistoryCard from '../components/main/HistoryCard';
import MainToolbar from '../components/main/MainToolbar';
import NotificationList from '../components/main/NotificationList.tsx';
import StatusCard from '../components/main/StatusCard';
import TeamDestinationDialog from '../components/main/TeamDestinationDialog.tsx';
import TrackerList from '../components/main/TrackerList.tsx';
import MainMap from '../components/map/MainMap';
import {
  useGetEventQuery,
  useGetNotificationsQuery,
  useGetOrganizationMembersQuery,
  useGetTeamsQuery,
  useGetTrackersQuery,
  useGetUserQuery,
} from '../services/linker';
import type { OrganizationMember, Team } from '../services/types.ts';
import { Direction } from '../services/types.ts';
import { trackersActions, useAppDispatch, useAppSelector } from '../store/index.ts';
import { SafetyStatus, useSafetyStatus } from '../utils/safety.ts';

type MarkerKind = 'mapNote' | 'tracker' | 'destination';

// A second click on the same tool stops it; another tool cannot start while one is active.
function toggleMarker(kind: MarkerKind) {
  return (value: MarkerKind | null) => (value === kind ? null : (value ?? kind));
}

export default function MainPage() {
  const theme = useTheme();
  const desktop = useMediaQuery(theme.breakpoints.up('md'));

  const [keyword, setKeyword] = useState('');
  const [listOpen, setListOpen] = useState(desktop);
  const [showNotifications, setShowNotifications] = useState(false);
  const networkErrorNotificationId = useRef<SnackbarKey | null>(null);
  const [creatingMarker, setCreatingMarker] = useState<
    MarkerKind | 'pickupPoint' | null
  >(null);
  const [mapNoteLngLat, setMapNoteLngLat] = useState<LngLat | null>(null);
  const [pickupPointLngLat, setPickupPointLngLat] = useState<LngLat | null>(null);
  const [trackerLogLngLat, setTrackerLogLngLat] = useState<LngLat | null>(null);
  const [destinationLngLat, setDestinationLngLat] = useState<LngLat | null>(null);
  const { mainMap } = useMap();
  const { enqueueSnackbar, closeSnackbar } = useSnackbar();

  const dispatch = useAppDispatch();
  const selectedId = useAppSelector((state) => state.trackers.selectedId);
  const showHistory = useAppSelector((state) => state.trackers.showHistory);
  const showMaybe = useAppSelector((state) => state.filter.showMaybe);
  const showSafe = useAppSelector((state) => state.filter.showSafe);
  const showBus = useAppSelector((state) => state.filter.showBus);
  const showMembers = useAppSelector((state) => state.filter.showMembers);
  const showRed = useAppSelector((state) => state.filter.showRed);
  const showBlue = useAppSelector((state) => state.filter.showBlue);

  const {
    data: teams,
    isFetching: isFetchingTeams,
    refetch: refetchTeams,
  } = useGetTeamsQuery(undefined, {
    pollingInterval: 10_000,
    skipPollingIfUnfocused: true,
  });
  const {
    data: organizationMembers,
    isFetching: isFetchingMembers,
    refetch: refetchMembers,
  } = useGetOrganizationMembersQuery(undefined, {
    pollingInterval: 10_000,
    skipPollingIfUnfocused: true,
  });
  const { isFetching: isFetchingTrackers, refetch: refetchTrackers } = useGetTrackersQuery(
    undefined,
    {
      pollingInterval: 20_000,
      skipPollingIfUnfocused: true,
    },
  );
  const { isFetching: isFetchingNotifications, refetch: refetchNotifications } =
    useGetNotificationsQuery(undefined, { pollingInterval: 30_000, skipPollingIfUnfocused: true });
  const { currentData: user, error: queryError } = useGetUserQuery(undefined, {
    pollingInterval: 5_000,
    skipPollingIfUnfocused: true,
  });
  useGetEventQuery(undefined, { pollingInterval: 30_000, skipPollingIfUnfocused: true });
  const safetyStatus = useSafetyStatus();

  // Toggle a persistent snackbar in sync with the user query's network error. The
  // snackbar system is the external store here, so the effect only touches it; the
  // active notification's id lives in a ref rather than render state.
  useEffect(() => {
    if (queryError !== undefined && networkErrorNotificationId.current === null) {
      networkErrorNotificationId.current = enqueueSnackbar('Geen internetverbinding', {
        variant: 'warning',
        preventDuplicate: true,
        persist: true,
      });
    } else if (queryError === undefined && networkErrorNotificationId.current !== null) {
      closeSnackbar(networkErrorNotificationId.current);
      networkErrorNotificationId.current = null;
      enqueueSnackbar('Internetverbinding hersteld', {
        variant: 'success',
        preventDuplicate: true,
      });
    }
  }, [enqueueSnackbar, queryError, closeSnackbar]);

  // Close the list on mobile when an item is selected. Selection can originate from
  // many places (map, list, search), so adjust during render off the selected id
  // instead of mirroring it into an effect.
  const [prevSelectedId, setPrevSelectedId] = useState(selectedId);
  if (selectedId !== prevSelectedId) {
    setPrevSelectedId(selectedId);
    if (!desktop && selectedId !== null) {
      setListOpen(false);
    }
  }

  // Once the user loads, start with the list closed on desktop for users without
  // permission to view team details.
  const [permissionChecked, setPermissionChecked] = useState(false);
  if (!permissionChecked && user) {
    setPermissionChecked(true);
    if (desktop && !user.permissions.includes('view_team_details')) {
      setListOpen(false);
    }
  }

  // Stop creating marker when escape is pressed
  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setCreatingMarker(null);
      }
    }
    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const showItem = useCallback(
    (item: Team | OrganizationMember) => {
      if (item.last_position_point && mainMap) {
        mainMap.easeTo({
          // @ts-expect-error GeoJSON coordinates are a number[], easeTo wants a LngLat tuple
          center: item.last_position_point.coordinates,
          zoom: 14,
        });
      }
    },
    [mainMap],
  );

  // Create fuse objects for search
  const teamFuse = useMemo(() => {
    if (teams && teams.ids.length > 0) {
      return new Fuse(Object.values(teams.entities), {
        keys: ['code', 'name', 'contact_persons.name', 'chiro'],
        threshold: 0.2,
        includeScore: true,
      });
    }
  }, [teams]);

  const memberFuse = useMemo(() => {
    if (organizationMembers && organizationMembers.ids.length > 0) {
      return new Fuse(Object.values(organizationMembers.entities), {
        keys: ['name', 'code'],
        threshold: 0.2,
        includeScore: true,
      });
    }
  }, [organizationMembers]);

  const filteredTeams: Team[] = useMemo(() => {
    if (teamFuse && keyword) {
      return teamFuse.search(keyword).map((item) => item.item);
    } else if (teams) {
      return teams.ids
        .map((id) => teams.entities[id])
        .filter((team) => {
          switch (safetyStatus(team.last_safety_location)) {
            case SafetyStatus.UNSAFE:
              return true;
            case SafetyStatus.MAYBE:
              return showMaybe;
            case SafetyStatus.BUS:
              return showBus;
            case SafetyStatus.SAFE:
              return showSafe;
          }
        })
        .filter((team) => showRed || team.direction !== Direction.RED)
        .filter((team) => showBlue || team.direction !== Direction.BLUE);
    } else {
      return [];
    }
  }, [teamFuse, keyword, teams, safetyStatus, showMaybe, showSafe, showBus, showRed, showBlue]);

  const filteredMembers = useMemo(() => {
    if (!showMembers) {
      return [];
    } else if (memberFuse && keyword) {
      return memberFuse.search(keyword).map((item) => item.item);
    } else if (organizationMembers) {
      return organizationMembers.ids.map((id) => organizationMembers.entities[id]);
    } else {
      return [];
    }
  }, [keyword, memberFuse, organizationMembers, showMembers]);

  const onSearchEnter = useCallback(
    (keyword: string) => {
      if (keyword && teamFuse && memberFuse) {
        const teamResults = teamFuse.search(keyword);
        const memberResults = memberFuse.search(keyword);
        if (teamResults.length === 0 && memberResults.length === 0) {
          return;
        } else if (teamResults.length === 0) {
          showItem(memberResults[0].item);
          dispatch(trackersActions.selectMember(memberResults[0].item.id));
        } else if (memberResults.length === 0) {
          showItem(teamResults[0].item);
          dispatch(trackersActions.selectTeam(teamResults[0].item.id));
        } else {
          if (teamResults[0].score! > memberResults[0].score!) {
            showItem(teamResults[0].item);
            dispatch(trackersActions.selectTeam(teamResults[0].item.id));
          } else {
            showItem(memberResults[0].item);
            dispatch(trackersActions.selectMember(memberResults[0].item.id));
          }
        }
      }
    },
    [teamFuse, memberFuse, showItem, dispatch],
  );

  const onChangeKeyword = useCallback((keyword: string) => {
    if (keyword) {
      setListOpen(true);
      setShowNotifications(false);
    }
    setKeyword(keyword);
  }, []);

  const onForceUpdate = useCallback(() => {
    refetchMembers();
    refetchTeams();
    refetchTrackers();
    refetchNotifications();
  }, [refetchMembers, refetchTeams, refetchTrackers, refetchNotifications]);

  const onToggleMapNoteCreation = useCallback(() => setCreatingMarker(toggleMarker('mapNote')), []);

  const onTogglePickupPointCreation = useCallback(() => {
    setCreatingMarker((value) => (value === 'pickupPoint' ? null : (value ?? 'pickupPoint')));
  }, []);

  const onCreateMarker = useCallback(
    (position: LngLat) => {
      if (creatingMarker === 'mapNote') {
        setMapNoteLngLat(position);
      } else if (creatingMarker === 'pickupPoint') {
        setPickupPointLngLat(position);
      } else if (creatingMarker === 'tracker') {
        setTrackerLogLngLat(position);
      } else if (creatingMarker === 'destination') {
        setDestinationLngLat(position);
      }
    },
    [creatingMarker],
  );

  const onStartDestinationCreation = useCallback(
    () => setCreatingMarker(toggleMarker('destination')),
    [],
  );

  const onStartTrackerLogCreation = useCallback(
    () => setCreatingMarker(toggleMarker('tracker')),
    [],
  );

  const onMarkerComplete = useCallback(() => {
    setCreatingMarker(null);
    setMapNoteLngLat(null);
    setPickupPointLngLat(null);
    setTrackerLogLngLat(null);
    setDestinationLngLat(null);
  }, []);

  const onOpenNotifications = useCallback(() => {
    if (!listOpen) {
      setListOpen(true);
      setShowNotifications(true);
    } else {
      setShowNotifications((value) => !value);
    }
  }, [listOpen]);

  const sidebar = css`
    display: flex;
    flex-direction: column;
    pointer-events: none;

    ${theme.breakpoints.up('md')} {
      position: fixed;
      left: 0;
      top: 0;
      height: calc(100% - ${theme.spacing(3)});
      width: ${theme.dimensions.drawerWidthDesktop};
      margin: ${theme.spacing(1.5)};
      z-index: 3;
    }

    ${theme.breakpoints.down('md')} {
      height: 100%;
      width: 100%;
    }
  `;

  const header = css`
    z-index: 6;
    pointer-events: auto;
  `;

  const middle = css`
    flex: 1 1 0;
    min-height: 0;
    position: relative;
  `;

  const footer = css`
    pointer-events: auto;
    z-index: 5;
  `;

  const contentMap = css`
    width: 100%;
    height: 100%;
    position: absolute;
    pointer-events: auto;
  `;

  const contentList = css`
    position: absolute;
    width: 100%;
    height: 100%;
    top: 0;
    left: 0;
    pointer-events: auto;
    z-index: 4;
    display: flex;
  `;

  // Navigate to login page if unauthenticated
  if (user && user.username === null) {
    return <Navigate to={'/login'} />;
  }

  return (
    <div
      css={css`
        height: 100%;
      `}
    >
      {desktop && (
        <MainMap
          filteredTeams={filteredTeams}
          filteredMembers={filteredMembers}
          creatingMapNote={creatingMarker === 'mapNote'}
          creatingPickupPoint={creatingMarker === 'pickupPoint'}
          creatingMarker={creatingMarker !== null}
          onToggleMapNoteCreation={onToggleMapNoteCreation}
          onTogglePickupPointCreation={onTogglePickupPointCreation}
          onCreateMarker={onCreateMarker}
        />
      )}

      <div css={sidebar}>
        <Paper elevation={3} square css={header}>
          <MainToolbar
            keyword={keyword}
            onChangeKeyword={onChangeKeyword}
            onSearchEnter={onSearchEnter}
            listOpen={listOpen}
            setListOpen={setListOpen}
            isUpdating={
              isFetchingTeams || isFetchingMembers || isFetchingTrackers || isFetchingNotifications
            }
            onForceUpdate={onForceUpdate}
            onOpenNotifications={onOpenNotifications}
          />
        </Paper>
        <div css={middle}>
          {!desktop && (
            <div css={contentMap}>
              <MainMap
                filteredTeams={filteredTeams}
                filteredMembers={filteredMembers}
                creatingMapNote={creatingMarker === 'mapNote'}
                creatingPickupPoint={creatingMarker === 'pickupPoint'}
                creatingMarker={creatingMarker !== null}
                onToggleMapNoteCreation={onToggleMapNoteCreation}
                onTogglePickupPointCreation={onTogglePickupPointCreation}
                onCreateMarker={onCreateMarker}
              />
            </div>
          )}
          <Paper css={contentList} sx={{ visibility: listOpen ? 'visible' : 'hidden' }} square>
            {showNotifications ? (
              <NotificationList onItemClick={showItem} />
            ) : (
              <TrackerList members={filteredMembers} teams={filteredTeams} onItemClick={showItem} />
            )}
          </Paper>
        </div>
        <div css={footer}>
          <BottomMenu />
        </div>
      </div>
      {selectedId !== null && !showHistory && !trackerLogLngLat && !destinationLngLat && (
        <StatusCard
          onStartTrackerLogCreation={onStartTrackerLogCreation}
          isCreatingTrackerLog={creatingMarker === 'tracker'}
          onStartDestinationCreation={onStartDestinationCreation}
          isCreatingDestination={creatingMarker === 'destination'}
        />
      )}
      {selectedId !== null && showHistory && <HistoryCard />}

      <CreateMapNoteDialog position={mapNoteLngLat} onComplete={onMarkerComplete} />
      <CreatePickupPointDialog position={pickupPointLngLat} onComplete={onMarkerComplete} />
      <CreateTrackerLogDialog position={trackerLogLngLat} onComplete={onMarkerComplete} />
      <TeamDestinationDialog position={destinationLngLat} onComplete={onMarkerComplete} />
    </div>
  );
}
