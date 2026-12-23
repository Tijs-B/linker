import { useMemo } from 'react';

import centroid from '@turf/centroid';
import dayjs from 'dayjs';
import type { Point } from 'geojson';

import {
  useGetOrganizationMembersQuery,
  useGetPickupPointsQuery,
  useGetTeamsQuery,
  useGetWeidesQuery,
} from '../services/linker.ts';
import { MemberType } from '../services/types.ts';
import type { OrganizationMember, Team } from '../services/types.ts';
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

// A team waits at its pickup point or at the place of its "maybe" status, whichever
// the basis set most recently: a team told to walk to a pickup point after reaching a
// weide waits at the pickup point, and vice versa.
export function useWaitingPlaces(): WaitingPlace[] {
  const { data: teams } = useGetTeamsQuery();
  const { data: weides } = useGetWeidesQuery();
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
    for (const weide of Object.values(weides?.entities ?? {})) {
      places.set(`status-${weide.name}`, {
        key: `status-${weide.name}`,
        name: weide.name,
        point: centroid(weide.polygon).geometry,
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
      } else if (status === SafetyStatus.MAYBE) {
        const location = team.last_safety_location.trim();
        const key = `status-${location}`;
        let place = places.get(key);
        if (!place) {
          place = { key, name: location, point: team.last_position_point, teams: [] };
          places.set(key, place);
        }
        place.teams.push({ team, since: team.last_safety_location_updated_at });
      }
    }

    for (const place of places.values()) {
      place.teams.sort((a, b) => dayjs(a.since).diff(b.since));
    }
    return [...places.values()];
  }, [teams, weides, pickupPoints, safetyStatus]);
}

export function useBuses(): OrganizationMember[] {
  const { data: members } = useGetOrganizationMembersQuery();
  return useMemo(
    () => Object.values(members?.entities ?? {}).filter((m) => m.member_type === MemberType.BUS),
    [members],
  );
}

export function countPeople(teams: Team[]): number {
  return teams.reduce((total, team) => total + team.nb_members, 0);
}

export function longestWait(place: WaitingPlace): string | null {
  return place.teams.find(({ since }) => since !== null)?.since ?? null;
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
