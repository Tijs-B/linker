import { useCallback } from 'react';
import { useStore } from 'react-redux';

import type { EntityState } from '@reduxjs/toolkit';
import { useSnackbar } from 'notistack';

import type { RootState } from '../store';
import { linkerApi } from './linker';
import { isQueuedError, offlineQueue, sendQueuedMutation } from './offline';
import type { QueuedMutation } from './offlineQueue';
import type { Team } from './types';

type LinkerTags = Parameters<typeof linkerApi.util.invalidateTags>[0];

// A queued mutation must invalidate its tags after the replay, not now: a refetch now would only
// return the unchanged data. Every mutation gets this, including ones added later.
linkerApi.enhanceEndpoints({
  endpoints: Object.fromEntries(
    Object.keys(linkerApi.endpoints).map((name) => [
      name,
      (definition: { type: unknown; invalidatesTags?: unknown }) => {
        if (definition.type !== 'mutation') {
          return;
        }
        const invalidatesTags = definition.invalidatesTags;
        definition.invalidatesTags = (...args: [unknown, unknown, unknown, unknown]) => {
          const tags =
            (typeof invalidatesTags === 'function' ? invalidatesTags(...args) : invalidatesTags) ??
            [];
          const error = args[1];
          if (isQueuedError(error)) {
            offlineQueue.setTags(error.data, tags);
            return [];
          }
          return tags;
        };
      },
    ]),
  ),
});

function teamLabel(teamId: unknown, teams: EntityState<Team, number> | undefined): string {
  const team = typeof teamId === 'number' ? teams?.entities[teamId] : undefined;
  if (!team) {
    return '';
  }
  return team.code ? ` G${team.code}` : ` ${team.name}`;
}

export function describeQueuedMutation(
  item: QueuedMutation,
  teams: EntityState<Team, number> | undefined,
): string {
  const body = (item.args.body ?? {}) as Record<string, unknown>;
  switch (item.endpointName) {
    case 'updateTeam':
      return typeof body.last_safety_location === 'string'
        ? `Status${teamLabel(body.id, teams)}: ${body.last_safety_location || 'Unsafe'}`
        : `Team${teamLabel(body.id, teams)} aanpassen`;
    case 'createTeamNote':
      return `Teamnotitie${teamLabel(body.team, teams)}`;
    case 'deleteTeamNote':
      return 'Teamnotitie verwijderen';
    case 'createMapNote':
      return 'Nieuwe kaartnotitie';
    case 'updateMapNote':
      return 'Kaartnotitie aanpassen';
    case 'deleteMapNote':
      return 'Kaartnotitie verwijderen';
    case 'createPosition':
      return `Manuele positie${teamLabel(body.team, teams)}`;
    case 'updateContactPerson':
      return 'Contactpersoon aanpassen';
    case 'markNotificationAsRead':
    case 'markAllNotificationsAsRead':
      return 'Melding gelezen';
    default:
      return `${item.args.method ?? 'GET'} ${item.args.url}`;
  }
}

export function useOfflineReplay(): () => void {
  const store = useStore<RootState>();
  const { enqueueSnackbar } = useSnackbar();

  return useCallback(() => {
    if (!navigator.onLine || offlineQueue.getItems().length === 0) {
      return;
    }
    const invalidate = (item: QueuedMutation) =>
      store.dispatch(linkerApi.util.invalidateTags((item.tags ?? []) as LinkerTags));
    const replay = () =>
      offlineQueue.replay((item) => sendQueuedMutation(item, store), {
        onSuccess: invalidate,
        onError: (item, error) => {
          invalidate(item);
          const teams = linkerApi.endpoints.getTeams.select()(store.getState()).data;
          const reason = typeof error.status === 'number' ? `fout ${error.status}` : error.error;
          enqueueSnackbar(`Niet verstuurd: ${describeQueuedMutation(item, teams)} (${reason})`, {
            variant: 'error',
            autoHideDuration: 30_000,
          });
        },
      });
    // The lock keeps two open tabs from sending the same change twice. It only exists in secure
    // contexts, so without it a tab replays on its own.
    if (navigator.locks) {
      void navigator.locks.request('linker-offline-queue', { ifAvailable: true }, (lock) =>
        lock ? replay() : null,
      );
    } else {
      void replay();
    }
  }, [store, enqueueSnackbar]);
}
