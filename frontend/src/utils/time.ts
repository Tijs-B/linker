import { useEffect, useState } from 'react';

import dayjs, { type Dayjs } from 'dayjs';

export function toHoursMinutes(timestamp: string | undefined): string {
  if (!timestamp) {
    return '-';
  }
  return dayjs(timestamp).tz('Europe/Brussels').format('HH:mm');
}

export function secondsToHoursMinutes(
  seconds: number | null | undefined,
  showPrefix: boolean = true,
): string {
  if (seconds === null || seconds === undefined) {
    return '-';
  }

  let result = '';

  if (showPrefix) {
    result += seconds < 0 ? '- ' : '+ ';
  }

  seconds = Math.abs(seconds);
  const minutes = seconds / 60;
  const hours = minutes / 60;

  if (minutes >= 1) {
    if (hours >= 1) {
      result += `${Math.floor(hours)} uur `;
    }
    const minutesOfHours = Math.floor(minutes) % 60;
    result += `${minutesOfHours} ${minutesOfHours === 1 ? 'minuut' : 'minuten'} `;
  } else {
    const wholeSeconds = Math.floor(seconds);
    result += `${wholeSeconds} ${wholeSeconds === 1 ? 'seconde' : 'seconden'}`;
  }

  return result;
}

export function formatDateTimeLong(timestamp: string | null | undefined) {
  if (!timestamp) {
    return '-';
  }
  return dayjs(timestamp).tz('Europe/Brussels').format('ddd D MMM YYYY [om] HH:mm');
}

export function formatDateTimeShorter(timestamp: string | null | undefined) {
  if (!timestamp) {
    return '-';
  }
  return dayjs(timestamp).tz('Europe/Brussels').format('ddd [om] HH:mm');
}

export function formatFromNow(timestamp: string | null | undefined) {
  if (!timestamp) {
    return '-';
  }
  return dayjs(timestamp).fromNow();
}

export function useNow(intervalMs: number): Dayjs {
  const [now, setNow] = useState(() => dayjs());
  useEffect(() => {
    const interval = setInterval(() => setNow(dayjs()), intervalMs);
    return () => clearInterval(interval);
  }, [intervalMs]);
  return now;
}
