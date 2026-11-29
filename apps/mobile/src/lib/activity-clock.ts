import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

const maximumTimeout = 2_147_483_647;

/** Wake a screen at its next activity start or end, including after backgrounding. */
export function useActivityClock(timestamps: (string | null | undefined)[] = []) {
  const [now, setNow] = useState(Date.now);
  const next = timestamps.reduce((earliest, timestamp) => {
    const time = timestamp ? Date.parse(timestamp) : Infinity;
    return time > now ? Math.min(earliest, time) : earliest;
  }, Infinity);

  useEffect(() => {
    if (next === Infinity) return;
    const update = () => setNow(Date.now());
    const timer = setTimeout(update, Math.min(maximumTimeout, Math.max(0, next - Date.now())));
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') update();
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [next, now]);

  return now;
}
