import { useMemo } from 'react';

import { useGetTeamsQuery, useGetUserQuery, useGetWeidesQuery } from '../services/linker.ts';
import type { Team, Weide } from '../services/types.ts';
import { SafetyStatus, useSafetyStatus } from './safety.ts';

export interface WeideOccupancy {
  weide: Weide;
  teams: number;
  people: number;
}

export function getWeideOccupancy(
  weides: Weide[],
  teams: Team[],
  safetyStatus: (location: string | null) => SafetyStatus,
): WeideOccupancy[] {
  const occupancy = new Map(weides.map((weide) => [weide.name, { weide, teams: 0, people: 0 }]));
  for (const team of teams) {
    const status = safetyStatus(team.last_safety_location);
    if (status !== SafetyStatus.SAFE && status !== SafetyStatus.MAYBE) {
      continue;
    }
    const entry = occupancy.get(team.last_safety_location.trim());
    if (entry) {
      entry.teams += 1;
      entry.people += team.nb_members;
    }
  }
  return [...occupancy.values()].sort((a, b) =>
    a.weide.identifier.localeCompare(b.weide.identifier),
  );
}

export function formatOccupancy({ teams, people }: WeideOccupancy): string {
  return `${teams} ${teams === 1 ? 'team' : 'teams'} · ${people} pers.`;
}

// Users without view_all_teams do not receive safe teams, so their counts would be wrong.
export function useWeideOccupancy(): WeideOccupancy[] | undefined {
  const { data: user } = useGetUserQuery();
  const { data: teams } = useGetTeamsQuery();
  const { data: weides } = useGetWeidesQuery();
  const safetyStatus = useSafetyStatus();
  const canViewOccupancy = Boolean(
    user && user.permissions.includes('view_stats') && user.permissions.includes('view_all_teams'),
  );

  return useMemo(() => {
    if (!canViewOccupancy || !teams || !weides) {
      return undefined;
    }
    return getWeideOccupancy(
      Object.values(weides.entities),
      Object.values(teams.entities),
      safetyStatus,
    );
  }, [canViewOccupancy, teams, weides, safetyStatus]);
}
