import { useEffect, useState } from 'react';

export const DEFAULT_BUFFERING_DELAY_MS = 500;

/**
 * Presentation-layer delay for transient buffering/loading indicators.
 *
 * Local storage and fast USB track transitions commonly enter a buffering state
 * for 40–150 ms. Showing a loading label immediately creates distracting UI
 * flicker. This hook only surfaces a visible loading indicator when buffering
 * persists past `delayMs`, and cancels immediately on resolution, track/session
 * change (`resetKey`), or unmount.
 */
export function useDelayedBuffering(
  buffering: boolean,
  resetKey?: string | null,
  delayMs = DEFAULT_BUFFERING_DELAY_MS,
): boolean {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setVisible(false);
    if (!buffering) return;
    const timer = setTimeout(() => {
      setVisible(true);
    }, delayMs);
    return () => clearTimeout(timer);
  }, [buffering, delayMs, resetKey]);

  return buffering && visible;
}
