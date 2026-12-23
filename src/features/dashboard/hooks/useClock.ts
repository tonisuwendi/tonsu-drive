import { useEffect, useState } from 'react';

type ClockSnapshot = {
  time: string;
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

function formatNow(now: Date): ClockSnapshot {
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const day = DAYS[now.getDay()];
  const month = MONTHS[now.getMonth()];

  return {
    time: `${hours}:${minutes}`,
    dayProgress: (now.getHours() * 60 + now.getMinutes()) / 1440,
    date: `${day}, ${now.getDate()} ${month}`,
  };
}

export function useClock(): ClockSnapshot {
  const [clock, setClock] = useState<ClockSnapshot>(() =>
    formatNow(new Date()),
  );

  useEffect(() => {
    const interval = setInterval(() => {
      const next = formatNow(new Date());
      setClock(current =>
        current.time === next.time && current.date === next.date
          ? current
          : next,
      );
    }, 15_000);

    return () => {
      clearInterval(interval);
    };
  }, []);

  return clock;
}
