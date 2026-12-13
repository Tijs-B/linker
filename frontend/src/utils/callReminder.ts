import dayjs, { type Dayjs } from 'dayjs';

import { useGetTrackersQuery } from '../services/linker.ts';
import { PositionSource } from '../services/types.ts';
import type { Team } from '../services/types.ts';
import { SafetyStatus, useSafetyStatus } from './safety.ts';
import { useNow } from './time.ts';

export const MANUAL_POSITION_CALL_MINUTES = 30;

export function getManualPositionCallMinutes(
  team: Team,
  trackerOnline: boolean,
  status: SafetyStatus,
  now: Dayjs,
): number | null {
  if (
    status !== SafetyStatus.UNSAFE ||
    trackerOnline ||
    team.last_position_source !== PositionSource.MANUAL ||
    !team.last_position_timestamp
  ) {
    return null;
  }
  const minutes = now.diff(dayjs(team.last_position_timestamp), 'minute');
  return minutes > MANUAL_POSITION_CALL_MINUTES ? minutes : null;
}

export function getManualPositionCallText(minutes: number): string {
  return `Manuele positie ${minutes} min geleden: bel het team`;
}

export function useManualPositionCallMinutes(team: Team | null): number | null {
  const { data: trackers } = useGetTrackersQuery();
  const safetyStatus = useSafetyStatus();
  const now = useNow(60_000);

  if (!team || !trackers) {
    return null;
  }
  return getManualPositionCallMinutes(
    team,
    Boolean(team.tracker && trackers.entities[team.tracker]?.is_online),
    safetyStatus(team.last_safety_location),
    now,
  );
}
