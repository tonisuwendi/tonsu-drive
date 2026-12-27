import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useLauncherPreferences } from '../../settings/LauncherPreferencesProvider';
import type { LauncherPreferences } from '../../settings/preferences';

type ClockSnapshot = {
  time: string;
  period?: string;
  dayProgress: number;
  date: string;
};

const DAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export function formatClock(
  now: Date,
  format: LauncherPreferences['clockFormat'],
): ClockSnapshot {
  const hour = now.getHours();
  const twelveHour = format === '12-hour';
  const hours = twelveHour
    ? String(hour % 12 || 12)
    : String(hour).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');

  return {
    time: `${hours}:${minutes}`,
    period: twelveHour ? (hour < 12 ? 'AM' : 'PM') : undefined,
    dayProgress: (hour * 60 + now.getMinutes()) / 1440,
    date: `${DAYS[now.getDay()]}, ${now.getDate()} ${MONTHS[now.getMonth()]}`,
  };
}

export function useClock(enabled = true): ClockSnapshot {
  const {
    preferences: { clockFormat },
  } = useLauncherPreferences();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!enabled) return;
    const refresh = () => {
      const next = new Date();
      setNow(current =>
        Math.floor(current.getTime() / 60_000) ===
        Math.floor(next.getTime() / 60_000)
          ? current
          : next,
      );
    };
    const lifecycle = AppState.addEventListener('change', state => {
      if (state === 'active') setNow(new Date());
    });
    refresh();
    const interval = setInterval(refresh, 15_000);
    return () => {
      lifecycle.remove();
      clearInterval(interval);
    };
  }, [enabled]);

  return formatClock(now, clockFormat);
}
