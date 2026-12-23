import { useMemo } from 'react';

import dayjs from 'dayjs';
import type { Point } from 'geojson';

import { useGetPickupPointsQuery, useGetTeamsQuery } from '../services/linker.ts';
import type { Team } from '../services/types.ts';
import { SafetyStatus, useSafetyStatus } from './safety.ts';

export interface WaitingTeam {
  team: Team;
  since: string | null;
}

export interface WaitingPlace {
  key: string;
  name: string;
  point: Point | null;
  teams: WaitingTeam[];
}

// A team told to walk to a pickup point after it reached a weide waits at the pickup
// point; a team that reached a weide after it got a pickup point waits on the weide.
export function useWaitingPlaces(): WaitingPlace[] {
  const { data: teams } = useGetTeamsQuery();
  const { data: pickupPoints } = useGetPickupPointsQuery();
  const safetyStatus = useSafetyStatus();

  return useMemo(() => {
    const places = new Map<string, WaitingPlace>();
    for (const pickupPoint of Object.values(pickupPoints?.entities ?? {})) {
      places.set(`pickup-${pickupPoint.id}`, {
        key: `pickup-${pickupPoint.id}`,
        name: pickupPoint.name,
        point: pickupPoint.point,
        teams: [],
      });
    }

    for (const team of Object.values(teams?.entities ?? {})) {
      const status = safetyStatus(team.last_safety_location);
      if (status === SafetyStatus.SAFE || status === SafetyStatus.BUS) {
        continue;
      }
      const pickupPlace = team.pickup_point !== null && places.get(`pickup-${team.pickup_point}`);
      const pickupIsNewer =
        status !== SafetyStatus.MAYBE ||
        dayjs(team.pickup_assigned_at).isAfter(team.last_safety_location_updated_at);
      if (pickupPlace && pickupIsNewer) {
        pickupPlace.teams.push({ team, since: team.pickup_assigned_at });
      }
    }

    for (const place of places.values()) {
      place.teams.sort((a, b) => dayjs(a.since).diff(b.since));
    }
    return [...places.values()];
  }, [teams, pickupPoints, safetyStatus]);
}

export function countPeople(teams: Team[]): number {
  return teams.reduce((total, team) => total + team.nb_members, 0);
}

export function formatWait(since: string | null): string {
  if (!since) {
    return '-';
  }
  const minutes = Math.max(0, dayjs().diff(since, 'minute'));
  if (minutes < 60) {
    return `${minutes} min`;
  }
  return `${Math.floor(minutes / 60)}u${String(minutes % 60).padStart(2, '0')}`;
}
