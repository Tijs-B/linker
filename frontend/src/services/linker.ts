import { createEntityAdapter } from '@reduxjs/toolkit';
import type { EntityState } from '@reduxjs/toolkit';
import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { feature, featureCollection } from '@turf/helpers';
import type { FeatureCollection, LineString, Point } from 'geojson';

import { getCookie } from '../utils/cookie';
import {
  isQueuedError,
  safetyLocationPatch,
  withOfflineQueue,
  withQueuedSafetyLocations,
} from './offline';
import { BUS_LOCATION } from './types';
import type {
  Award,
  Basis,
  CheckpointLog,
  ContactPerson,
  CreatePhoneGpsPosition,
  EventState,
  Fiche,
  ForbiddenArea,
  LoginUser,
  MapNote,
  Notification,
  OrganizationMember,
  PhoneGpsInfo,
  PickupPoint,
  Position,
  Stats,
  Team,
  TeamNote,
  TeamSafetyLog,
  TeamTrackerPage,
  Tocht,
  Tracker,
  User,
  Weide,
  Zijweg,
} from './types';

const trackerAdapter = createEntityAdapter<Tracker>();
const teamAdapter = createEntityAdapter<Team>();
const organizationMemberAdapter = createEntityAdapter<OrganizationMember>();
const tochtAdapter = createEntityAdapter<Tocht>();
const ficheAdapter = createEntityAdapter<Fiche>();
const checkpointLogAdapter = createEntityAdapter<CheckpointLog>();
const mapNoteAdapter = createEntityAdapter<MapNote>();
const weidesAdapter = createEntityAdapter<Weide>();
const forbiddenAreasAdapter = createEntityAdapter<ForbiddenArea>();
const pickupPointAdapter = createEntityAdapter<PickupPoint>();

export const linkerApi = createApi({
  reducerPath: 'linkerApi',
  baseQuery: withOfflineQueue(
    fetchBaseQuery({
      baseUrl: '/api/',
      prepareHeaders: (headers, { type }) => {
        if (type === 'mutation') {
          const csrf = getCookie('csrftoken');
          if (csrf) {
            headers.set('X-CSRFToken', csrf);
          }
        }
        return headers;
      },
    }),
  ),
  refetchOnFocus: true,
  refetchOnReconnect: true,
  refetchOnMountOrArgChange: 30,
  tagTypes: [
    'Team',
    'OrganizationMember',
    'MapNote',
    'Tracker',
    'Positions',
    'Notifications',
    'PickupPoint',
  ],
  endpoints: (build) => ({
    getTrackers: build.query<EntityState<Tracker, number>, void>({
      query: () => '/trackers/',
      transformResponse(response: Tracker[]) {
        return trackerAdapter.addMany(trackerAdapter.getInitialState(), response);
      },
      providesTags: ['Tracker'],
    }),
    getTeams: build.query<EntityState<Team, number>, void>({
      query: () => '/teams/',
      transformResponse(response: Team[]) {
        return teamAdapter.addMany(
          teamAdapter.getInitialState(),
          withQueuedSafetyLocations(response),
        );
      },
      providesTags: ['Team'],
    }),
    getOrganizationMembers: build.query<EntityState<OrganizationMember, number>, void>({
      query: () => '/organization-members/',
      transformResponse(response: OrganizationMember[]) {
        return organizationMemberAdapter.addMany(
          organizationMemberAdapter.getInitialState(),
          response,
        );
      },
      providesTags: ['OrganizationMember'],
    }),
    getTochten: build.query<EntityState<Tocht, number>, void>({
      query: () => '/tochten/',
      transformResponse(response: Tocht[]) {
        return tochtAdapter.addMany(tochtAdapter.getInitialState(), response);
      },
    }),
    getFiches: build.query<EntityState<Fiche, number>, void>({
      query: () => '/fiches/',
      transformResponse(response: Fiche[]) {
        return ficheAdapter.addMany(ficheAdapter.getInitialState(), response);
      },
    }),
    getCheckpointLogs: build.query<EntityState<CheckpointLog, number>, void>({
      query: () => '/checkpoint-logs/',
      transformResponse(response: CheckpointLog[]) {
        return checkpointLogAdapter.addMany(checkpointLogAdapter.getInitialState(), response);
      },
    }),
    getMapNotes: build.query<EntityState<MapNote, number>, void>({
      query: () => '/map-notes/',
      transformResponse(response: MapNote[]) {
        return mapNoteAdapter.addMany(mapNoteAdapter.getInitialState(), response);
      },
      providesTags: ['MapNote'],
    }),
    getZijwegen: build.query<FeatureCollection<LineString>, void>({
      query: () => '/zijwegen/',
      transformResponse(response: Zijweg[]) {
        return featureCollection(
          response.map((zijweg) => feature(zijweg.geom, {}, { id: zijweg.id })),
        );
      },
    }),
    getWeides: build.query<EntityState<Weide, number>, void>({
      query: () => '/weides/',
      transformResponse(response: Weide[]) {
        return weidesAdapter.addMany(weidesAdapter.getInitialState(), response);
      },
    }),
    getPickupPoints: build.query<EntityState<PickupPoint, number>, void>({
      query: () => '/pickup-points/',
      transformResponse(response: PickupPoint[]) {
        return pickupPointAdapter.addMany(pickupPointAdapter.getInitialState(), response);
      },
      providesTags: ['PickupPoint'],
    }),
    getTeamPositions: build.query<Position[], number>({
      query: (id) => `/teams/${id}/positions/`,
      providesTags: (_result, _error, arg) => [{ type: 'Positions', id: `team-${arg}` }],
    }),
    getTeamTrack: build.query<LineString, number>({
      query: (id) => `/teams/${id}/track/`,
      providesTags: (_result, _error, arg) => [{ type: 'Positions', id: `team-${arg}` }],
    }),
    getTeamSafetyLogs: build.query<TeamSafetyLog[], number>({
      query: (id) => `/teams/${id}/safety-logs/`,
      providesTags: (_result, _error, arg) => [{ type: 'Team', id: `safety-${arg}` }],
    }),
    getOrganizationMemberPositions: build.query<Position[], number>({
      query: (id) => `/organization-members/${id}/positions/`,
      providesTags: (_result, _error, arg) => [{ type: 'Positions', id: `org-member-${arg}` }],
    }),
    getOrganizationMemberTrack: build.query<LineString, number>({
      query: (id) => `/organization-members/${id}/track/`,
      providesTags: (_result, _error, arg) => [{ type: 'Positions', id: `org-member-${arg}` }],
    }),
    getBasis: build.query<Point, void>({
      query: () => '/basis/',
      transformResponse(response: Basis[]) {
        return response[0].point;
      },
    }),
    getStats: build.query<Stats, void>({
      query: () => '/stats/',
    }),
    getAwards: build.query<Award[], void>({
      query: () => '/awards/',
    }),
    getForbiddenAreas: build.query<EntityState<ForbiddenArea, number>, void>({
      query: () => '/forbidden-areas/',
      transformResponse(response: ForbiddenArea[]) {
        return forbiddenAreasAdapter.addMany(forbiddenAreasAdapter.getInitialState(), response);
      },
    }),
    getUser: build.query<User, void>({
      query: () => '/user/',
    }),
    getEvent: build.query<EventState, void>({
      query: () => '/event/',
    }),
    getNotifications: build.query<Notification[], void>({
      query: () => '/notifications/',
      providesTags: ['Notifications'],
    }),
    loginUser: build.mutation<User, LoginUser>({
      query: (body) => ({
        url: `/login/`,
        method: 'POST',
        body: { username: body.username.toLowerCase(), password: body.password },
      }),
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        try {
          const { data: updatedUser } = await queryFulfilled;
          dispatch(
            linkerApi.util.updateQueryData('getUser', undefined, (draft) => {
              Object.assign(draft, updatedUser);
            }),
          );
        } catch {
          /* empty */
        }
      },
    }),
    loginWithToken: build.mutation<User, string>({
      query: (token) => ({
        url: `/token-login/`,
        method: 'POST',
        body: { token },
      }),
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        try {
          const { data: updatedUser } = await queryFulfilled;
          dispatch(
            linkerApi.util.updateQueryData('getUser', undefined, (draft) => {
              Object.assign(draft, updatedUser);
            }),
          );
        } catch {
          /* empty */
        }
      },
    }),
    logoutUser: build.mutation<void, void>({
      query: () => ({
        url: '/logout/',
        method: 'POST',
      }),
      onQueryStarted(_, { dispatch }) {
        dispatch(linkerApi.util.resetApiState());
        dispatch(
          linkerApi.util.upsertQueryData('getUser', undefined, {
            username: null,
            permissions: [],
            is_staff: false,
          }),
        );
      },
    }),
    createTeamNote: build.mutation<TeamNote, Omit<TeamNote, 'id' | 'created' | 'author'>>({
      query: (note) => ({
        url: '/team-notes/',
        method: 'POST',
        body: note,
      }),
      invalidatesTags: ['Team'],
    }),
    createMapNote: build.mutation<MapNote, Omit<MapNote, 'id' | 'created' | 'updated' | 'author'>>({
      query: (mapNote) => ({
        url: '/map-notes/',
        method: 'POST',
        body: mapNote,
      }),
      invalidatesTags: ['MapNote'],
    }),
    createPickupPoint: build.mutation<PickupPoint, Pick<PickupPoint, 'name' | 'point'>>({
      query: (pickupPoint) => ({
        url: '/pickup-points/',
        method: 'POST',
        body: pickupPoint,
      }),
      invalidatesTags: ['PickupPoint'],
    }),
    createPosition: build.mutation<
      Position,
      Pick<Position, 'point' | 'timestamp' | 'organization_member' | 'team'>
    >({
      query: (trackerLog) => ({
        url: '/positions/',
        method: 'POST',
        body: trackerLog,
      }),
      invalidatesTags: (_result, _error, arg) => [
        ...(arg.team !== null
          ? (['Team', { type: 'Positions', id: `team-${arg.team}` }] as const)
          : []),
        ...(arg.organization_member !== null
          ? ([
              'OrganizationMember',
              { type: 'Positions', id: `org-member-${arg.organization_member}` },
            ] as const)
          : []),
      ],
    }),
    updateTeamTrackerPage: build.mutation<
      TeamTrackerPage,
      Partial<TeamTrackerPage> & { teamId: number }
    >({
      query: ({ teamId, ...changes }) => ({
        url: `/teams/${teamId}/tracker-page/`,
        method: 'PATCH',
        body: changes,
      }),
      invalidatesTags: ['Team'],
    }),
    getPhoneGpsInfo: build.query<PhoneGpsInfo, string>({
      query: (token) => `/phone-gps/?token=${encodeURIComponent(token)}`,
    }),
    createPhoneGpsPosition: build.mutation<void, CreatePhoneGpsPosition>({
      query: (position) => ({
        url: '/phone-gps/',
        method: 'POST',
        body: position,
        // The position matters more than the map tiles that the tracker page loads at the same time.
        priority: 'high',
      }),
    }),
    deleteTeamNote: build.mutation<void, number>({
      query: (noteId) => ({
        url: `/team-notes/${noteId}/`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Team'],
    }),
    deleteMapNote: build.mutation<void, number>({
      query: (noteId) => ({
        url: `/map-notes/${noteId}/`,
        method: 'DELETE',
      }),
      invalidatesTags: ['MapNote'],
    }),
    deletePickupPoint: build.mutation<void, number>({
      query: (id) => ({
        url: `/pickup-points/${id}/`,
        method: 'DELETE',
      }),
      invalidatesTags: ['PickupPoint', 'Team'],
    }),
    updateContactPerson: build.mutation<
      ContactPerson,
      Partial<ContactPerson> & Pick<ContactPerson, 'id'>
    >({
      query: (contactPerson) => ({
        url: `/contact-persons/${contactPerson.id}/`,
        method: 'PATCH',
        body: contactPerson,
      }),
      invalidatesTags: ['Team'],
    }),
    updateTeam: build.mutation<
      Team,
      Partial<Team> & Pick<Team, 'id'> & { last_safety_location_at?: string }
    >({
      query: (team) => ({
        url: `/teams/${team.id}/`,
        method: 'PATCH',
        body: team,
      }),
      invalidatesTags: ['Team'],
      onQueryStarted(team, { dispatch, queryFulfilled }) {
        if (team.last_safety_location === undefined) {
          return;
        }
        const patch = safetyLocationPatch(
          team.last_safety_location,
          team.last_safety_location_at ?? new Date().toISOString(),
        );
        const patchResult = dispatch(
          linkerApi.util.updateQueryData('getTeams', undefined, (draft) => {
            const entity = draft.entities[team.id];
            if (entity) {
              Object.assign(entity, patch);
            }
          }),
        );
        queryFulfilled.catch(({ error }) => {
          if (!isQueuedError(error)) {
            patchResult.undo();
          }
        });
      },
    }),
    boardBus: build.mutation<void, { id: number; last_safety_location_at: string }>({
      query: ({ id, last_safety_location_at }) => ({
        url: `/teams/${id}/board-bus/`,
        method: 'POST',
        body: { last_safety_location_at },
      }),
      invalidatesTags: (_result, _error, { id }) => ['Team', { type: 'Team', id: `safety-${id}` }],
      onQueryStarted({ id, last_safety_location_at }, { dispatch, queryFulfilled }) {
        const patchResult = dispatch(
          linkerApi.util.updateQueryData('getTeams', undefined, (draft) => {
            const entity = draft.entities[id];
            if (entity) {
              Object.assign(entity, safetyLocationPatch(BUS_LOCATION, last_safety_location_at));
            }
          }),
        );
        queryFulfilled.catch(({ error }) => {
          if (!isQueuedError(error)) {
            patchResult.undo();
          }
        });
      },
    }),
    unboardBus: build.mutation<void, number>({
      query: (id) => ({
        url: `/teams/${id}/unboard-bus/`,
        method: 'POST',
      }),
      invalidatesTags: (_result, _error, id) => ['Team', { type: 'Team', id: `safety-${id}` }],
    }),
    updateMapNote: build.mutation<MapNote, Partial<MapNote> & Pick<MapNote, 'id'>>({
      query: (mapNote) => ({
        url: `/map-notes/${mapNote.id}/`,
        method: 'PATCH',
        body: mapNote,
      }),
      invalidatesTags: ['MapNote'],
    }),
    markNotificationAsRead: build.mutation<void, number>({
      query: (id) => ({
        url: `/notifications/${id}/mark-as-read/`,
        method: 'POST',
      }),
      invalidatesTags: ['Notifications'],
    }),
    markAllNotificationsAsRead: build.mutation<void, void>({
      query: () => ({
        url: `/notifications/mark-all-as-read/`,
        method: 'POST',
      }),
      invalidatesTags: ['Notifications'],
    }),
  }),
});

export const {
  useGetTrackersQuery,
  useGetTeamsQuery,
  useGetTochtenQuery,
  useGetFichesQuery,
  useGetOrganizationMembersQuery,
  useGetCheckpointLogsQuery,
  useGetMapNotesQuery,
  useGetZijwegenQuery,
  useGetTeamPositionsQuery,
  useGetTeamTrackQuery,
  useGetTeamSafetyLogsQuery,
  useGetOrganizationMemberPositionsQuery,
  useGetOrganizationMemberTrackQuery,
  useGetBasisQuery,
  useGetWeidesQuery,
  useGetPickupPointsQuery,
  useGetStatsQuery,
  useGetAwardsQuery,
  useGetForbiddenAreasQuery,
  useGetUserQuery,
  useGetNotificationsQuery,
  useGetEventQuery,
  useLoginUserMutation,
  useLoginWithTokenMutation,
  useLogoutUserMutation,
  useCreateTeamNoteMutation,
  useCreateMapNoteMutation,
  useCreatePickupPointMutation,
  useCreatePositionMutation,
  useUpdateTeamTrackerPageMutation,
  useGetPhoneGpsInfoQuery,
  useCreatePhoneGpsPositionMutation,
  useDeleteTeamNoteMutation,
  useDeleteMapNoteMutation,
  useDeletePickupPointMutation,
  useUpdateMapNoteMutation,
  useUpdateTeamMutation,
  useBoardBusMutation,
  useUnboardBusMutation,
  useUpdateContactPersonMutation,
  useMarkNotificationAsReadMutation,
  useMarkAllNotificationsAsReadMutation,
} = linkerApi;
