import type {
  BaseQueryApi,
  BaseQueryFn,
  FetchArgs,
  FetchBaseQueryError,
  FetchBaseQueryMeta,
} from '@reduxjs/toolkit/query';
import { enqueueSnackbar } from 'notistack';

import { OfflineQueue, isNetworkError } from './offlineQueue';
import type { QueuedMutation } from './offlineQueue';
import { BUS_LOCATION } from './types';
import type { Team } from './types';

type LinkerBaseQuery = BaseQueryFn<
  string | FetchArgs,
  unknown,
  FetchBaseQueryError,
  object,
  FetchBaseQueryMeta
>;

interface SafetyLocationUpdate {
  id: number;
  last_safety_location?: string;
  last_safety_location_at?: string;
}

const BOARD_BUS_URL = /^\/teams\/(\d+)\/board-bus\/$/;

type SafetyLocationPatch = Pick<
  Team,
  'last_safety_location' | 'last_safety_location_updated_at' | 'last_safety_location_updated_by'
>;

const STORAGE_KEY = 'linker-offline-queue';
const QUEUED = 'QUEUED';
const NEVER_QUEUED: Record<string, true> = {
  loginUser: true,
  loginWithToken: true,
  logoutUser: true,
  createPhoneGpsPosition: true,
};

export const offlineQueue = new OfflineQueue(localStorage, STORAGE_KEY);

window.addEventListener('storage', (event) => {
  if (event.key === STORAGE_KEY) {
    offlineQueue.refresh();
  }
});

let rawBaseQuery: LinkerBaseQuery;

export function withOfflineQueue(baseQuery: LinkerBaseQuery): LinkerBaseQuery {
  rawBaseQuery = baseQuery;
  return async (args, api, extraOptions) => {
    if (api.type === 'query' || NEVER_QUEUED[api.endpoint]) {
      return baseQuery(args, api, extraOptions);
    }
    // While older changes wait, newer ones queue behind them to keep their order.
    if (navigator.onLine && offlineQueue.getItems().length === 0) {
      const result = await baseQuery(args, api, extraOptions);
      if (!result.error || !isNetworkError(result.error)) {
        return result;
      }
    }
    const item = offlineQueue.enqueue(
      api.endpoint,
      typeof args === 'string' ? { url: args } : args,
    );
    enqueueSnackbar('Opgeslagen, wordt verstuurd zodra er netwerk is', {
      variant: 'info',
      preventDuplicate: true,
    });
    return { error: { status: 'CUSTOM_ERROR', error: QUEUED, data: item.id } };
  };
}

export function isQueuedError(error: unknown): error is { error: typeof QUEUED; data: string } {
  return typeof error === 'object' && error !== null && 'error' in error && error.error === QUEUED;
}

export async function sendQueuedMutation(
  item: QueuedMutation,
  api: Pick<BaseQueryApi, 'dispatch' | 'getState'>,
) {
  const controller = new AbortController();
  return rawBaseQuery(
    item.args,
    {
      ...api,
      signal: controller.signal,
      abort: (reason) => controller.abort(reason),
      extra: undefined,
      endpoint: item.endpointName,
      type: 'mutation',
    },
    {},
  );
}

export function safetyLocationPatch(location: string, at: string): SafetyLocationPatch {
  return {
    last_safety_location: location,
    last_safety_location_updated_at: at,
    last_safety_location_updated_by: null,
  };
}

// Responses fetched while a safety change waits (polling, the service worker cache, a reload)
// would otherwise hide the queued status again.
export function withQueuedSafetyLocations(teams: Team[]): Team[] {
  const patches = new Map<number, SafetyLocationPatch>();
  for (const { endpointName, args } of offlineQueue.getItems()) {
    const body = args.body as SafetyLocationUpdate | undefined;
    if (!body?.last_safety_location_at) {
      continue;
    }
    if (endpointName === 'updateTeam' && body.last_safety_location !== undefined) {
      patches.set(
        body.id,
        safetyLocationPatch(body.last_safety_location, body.last_safety_location_at),
      );
    }
    const boardedTeam = endpointName === 'boardBus' && args.url.match(BOARD_BUS_URL)?.[1];
    if (boardedTeam) {
      patches.set(
        Number(boardedTeam),
        safetyLocationPatch(BUS_LOCATION, body.last_safety_location_at),
      );
    }
  }
  if (patches.size === 0) {
    return teams;
  }
  return teams.map((team) => {
    const patch = patches.get(team.id);
    const serverIsNewer =
      patch &&
      team.last_safety_location_updated_at !== null &&
      Date.parse(team.last_safety_location_updated_at) >=
        Date.parse(patch.last_safety_location_updated_at!);
    return patch && !serverIsNewer ? { ...team, ...patch } : team;
  });
}
