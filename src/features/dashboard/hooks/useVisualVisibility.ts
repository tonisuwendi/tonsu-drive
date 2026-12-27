import { useEffect, useState } from 'react';
import { AppState, DeviceEventEmitter } from 'react-native';
import { dashboardDevice } from '../native/dashboardDevice';

const foreground = (state: string | null | undefined) =>
  state !== 'background' && state !== 'inactive';

export function observeVisualVisibility(update: (visible: boolean) => void) {
  if (!dashboardDevice?.getVisualVisibility) {
    const subscription = AppState.addEventListener('change', next =>
      update(foreground(next)),
    );
    update(foreground(AppState.currentState));
    return () => subscription?.remove();
  }

  let pending = true;
  const subscription = DeviceEventEmitter.addListener(
    'TonsuVisualVisibility',
    (next: boolean) => {
      pending = false;
      update(next);
    },
  );
  dashboardDevice.getVisualVisibility().then(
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
  const [visible, setVisible] = useState(() =>
    foreground(AppState.currentState),
  );
  useEffect(() => observeVisualVisibility(setVisible), []);
  return visible;
}
