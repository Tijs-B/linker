import { useCallback, useMemo } from 'react';

import { useGetEventQuery, useGetWeidesQuery } from '../services/linker.ts';
import { EventDay } from '../services/types.ts';

export enum SafetyStatus {
  UNSAFE = 'unsafe',
  MAYBE = 'maybe',
  BUS = 'bus',
  SAFE = 'safe',
}

export function getSafetyStatus(
  location: string | null,
  day: EventDay,
  slotweideNames: Set<string>,
): SafetyStatus {
  const trimmed = location?.trim();
  if (!trimmed) {
    return SafetyStatus.UNSAFE;
  }
  if (trimmed.toLowerCase() === 'bus') {
    return SafetyStatus.BUS;
  }
  // On sunday a team is only safe once it checks in on the slotweide.
  if (day === EventDay.SATURDAY || slotweideNames.has(trimmed)) {
    return SafetyStatus.SAFE;
  }
  return SafetyStatus.MAYBE;
}

export function useEventDay(): EventDay {
  const { data: event } = useGetEventQuery();
  return event?.day ?? EventDay.SATURDAY;
}

export function useSafetyStatus(): (location: string | null) => SafetyStatus {
  const day = useEventDay();
  const { data: weides } = useGetWeidesQuery();

  const slotweideNames = useMemo(
    () =>
      new Set(
        weides
          ? Object.values(weides.entities)
              .filter((w) => w.slotweide)
              .map((w) => w.name)
          : [],
      ),
    [weides],
  );

  return useCallback(
    (location: string | null) => getSafetyStatus(location, day, slotweideNames),
    [day, slotweideNames],
  );
}
