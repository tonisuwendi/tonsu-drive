import { createContext, useContext, useEffect, useState } from 'react';
import { AppState, DeviceEventEmitter } from 'react-native';
import { dashboardDevice } from '../native/dashboardDevice';

const foreground = (state: string | null | undefined) =>
  state !== 'background' && state !== 'inactive';

export const ActivityWindowContext = createContext<number | undefined>(
  undefined,
);
export const useActivityWindowId = () => useContext(ActivityWindowContext);

export function observeVisualVisibility(
  windowId: number | undefined,
  update: (visible: boolean) => void,
) {
  if (windowId === undefined || !dashboardDevice?.getVisualVisibility) {
    const subscription = AppState.addEventListener('change', next =>
      update(foreground(next)),
    );
    update(foreground(AppState.currentState));
    return () => subscription?.remove();
  }

  let pending = true;
  const subscription = DeviceEventEmitter.addListener(
    'TonsuVisualVisibility',
    ({ windowId: source, visible }: { windowId: number; visible: boolean }) => {
      if (source !== windowId) return;
      pending = false;
      update(visible);
    },
  );
  dashboardDevice.getVisualVisibility(windowId).then(
    next => {
      if (pending) update(next);
    },
    () => {
      if (pending) update(foreground(AppState.currentState));
    },
  );
  return () => {
    pending = false;
    subscription.remove();
  };
}

export function useVisualVisibility() {
  const windowId = useActivityWindowId();
  const [visible, setVisible] = useState(() =>
    foreground(AppState.currentState),
  );
  useEffect(() => observeVisualVisibility(windowId, setVisible), [windowId]);
  return visible;
}
