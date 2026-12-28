import { useEffect } from 'react';
import { dashboardDevice } from '../native/dashboardDevice';
import { useActivityWindowId } from './useVisualVisibility';

export function useWindowBarMode(mode: 'normal' | 'boot' | 'startup') {
  const windowId = useActivityWindowId();
  useEffect(() => {
    if (windowId === undefined || mode === 'normal') return;
    dashboardDevice?.setWindowBarMode?.(windowId, mode);
    return () => dashboardDevice?.setWindowBarMode?.(windowId, 'normal');
  }, [mode, windowId]);
}
