import { useMemo } from 'react';

import type { EntityState } from '@reduxjs/toolkit';
import { feature } from '@turf/helpers';
import length from '@turf/length';
import nearestPointOnLine from '@turf/nearest-point-on-line';
import dayjs from 'dayjs';
import type { Dayjs } from 'dayjs';

import {
  useGetCheckpointLogsQuery,
  useGetFichesQuery,
  useGetStatsQuery,
  useGetTeamsQuery,
  useGetTochtenQuery,
  useGetUserQuery,
  useGetWeidesQuery,
} from '../services/linker.ts';
import { Direction, EventDay } from '../services/types.ts';
import type { CheckpointLog, Fiche, Stats, Team, Tocht, Weide } from '../services/types.ts';
import { SafetyStatus, useEventDay, useSafetyStatus } from './safety.ts';

// Every team must have reached a weide by this hour on saturday.
export const WEIDE_DEADLINE_HOUR = 22;

export interface TeamEta {
  weide: Weide;
  eta: Dayjs;
  late: boolean;
}

interface EtaContext {
  tochten: EntityState<Tocht, number>;
  fiches: EntityState<Fiche, number>;
  weides: EntityState<Weide, number>;
  checkpointLogs: EntityState<CheckpointLog, number>;
  stats: Stats;
  safetyStatus: (location: string | null) => SafetyStatus;
  now: Dayjs;
}

function getTeamEtas(
  teams: Team[],
  { tochten, fiches, weides, checkpointLogs, stats, safetyStatus, now }: EtaContext,
): Record<number, TeamEta> {
  const orderedTochten = Object.values(tochten.entities)
    .filter((tocht) => !tocht.is_alternative)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const routeLengths = orderedTochten.map((tocht) => length(feature(tocht.route)));
  const weideByTocht = new Map(Object.values(weides.entities).map((weide) => [weide.tocht, weide]));

  const lastLogByTeam = new Map<number, CheckpointLog>();
  for (const log of Object.values(checkpointLogs.entities)) {
    const last = lastLogByTeam.get(log.team);
    if (!last || new Date(log.arrived) > new Date(last.arrived)) {
      lastLogByTeam.set(log.team, log);
    }
  }

  const deadline = now.tz('Europe/Brussels').startOf('day').hour(WEIDE_DEADLINE_HOUR);
  const result: Record<number, TeamEta> = {};

  for (const team of teams) {
    if (
      !team.last_position_point ||
      safetyStatus(team.last_safety_location) !== SafetyStatus.UNSAFE
    ) {
      continue;
    }

    // On a weide the routes arriving and leaving overlap, so the nearest route cannot tell whether
    // the team is arriving or leaving: assume it arrived.
    if (team.weide !== null) {
      result[team.id] = {
        weide: weides.entities[team.weide],
        eta: now,
        late: now.isAfter(deadline),
      };
      continue;
    }

    let index = orderedTochten.findIndex((tocht) => tocht.id === team.tocht);
    if (index === -1) {
      const lastLog = lastLogByTeam.get(team.id);
      const ficheTocht = lastLog && fiches.entities[lastLog.fiche].tocht;
      index = orderedTochten.findIndex((tocht) => tocht.id === ficheTocht);
    }
    if (index === -1) {
      continue;
    }
    const tocht = orderedTochten[index];
    const average = stats.fullTochten[tocht.id]?.[team.direction]?.average;
    if (!average) {
      continue;
    }

    // A route runs from fiche 1 of its own weide to the weide of the next tocht.
    const targetTocht =
      team.direction === Direction.RED
        ? orderedTochten[(index + 1) % orderedTochten.length]
        : tocht;
    const weide = weideByTocht.get(targetTocht.id);
    if (!weide) {
      continue;
    }

    const walked =
      nearestPointOnLine(tocht.route, team.last_position_point).properties.totalDistance /
      routeLengths[index];
    const remaining = team.direction === Direction.RED ? 1 - walked : walked;
    // The team's own deviation is left out: slow teams catch up in the evening, so it only added
    // false late warnings.
    const eta = now.add(remaining * average, 'second');

    result[team.id] = { weide, eta, late: eta.isAfter(deadline) };
  }

  return result;
}

export function useTeamEtas(): Record<number, TeamEta> | undefined {
  const day = useEventDay();
  const { data: user } = useGetUserQuery();
  const enabled = day === EventDay.SATURDAY && Boolean(user?.permissions.includes('view_stats'));

  const { data: teams, fulfilledTimeStamp } = useGetTeamsQuery();
  const { data: tochten } = useGetTochtenQuery();
  const { data: fiches } = useGetFichesQuery();
  const { data: weides } = useGetWeidesQuery();
  const { data: checkpointLogs } = useGetCheckpointLogsQuery(undefined, { skip: !enabled });
  const { data: stats } = useGetStatsQuery(undefined, { skip: !enabled });
  const safetyStatus = useSafetyStatus();

  return useMemo(() => {
    if (
      !enabled ||
      !teams ||
      !fulfilledTimeStamp ||
      !tochten ||
      !fiches ||
      !weides ||
      !checkpointLogs ||
      !stats
    ) {
      return undefined;
    }
    return getTeamEtas(Object.values(teams.entities), {
      tochten,
      fiches,
      weides,
      checkpointLogs,
      stats,
      safetyStatus,
      // Positions are as recent as the last teams fetch, so the ETA starts counting from there.
      now: dayjs(fulfilledTimeStamp),
    });
  }, [
    enabled,
    teams,
    fulfilledTimeStamp,
    tochten,
    fiches,
    weides,
    checkpointLogs,
    stats,
    safetyStatus,
  ]);
}
