import { useLayoutEffect, useRef } from 'react';
import { AppState, DeviceEventEmitter } from 'react-native';
import {
  lifecycleDiagnostics,
  recordAnimation,
} from '../../settings/lifecycleDiagnostics';
import { monotonicNow } from '../../speed/monotonicTime';
import { useActivityWindowId } from './useVisualVisibility';

type WakeEvent = {
  windowId: number;
  id: number;
  cancelReason: string | null;
};

type Options = {
  uncovered: boolean;
  recoveryUncovered: boolean;
  visible: boolean;
  enabled: boolean;
  startupEnabled: boolean;
  supported: boolean;
  showroom: boolean;
  detectedDriving: boolean;
  startWake: (release: () => void) => boolean;
  cancelWake: (reason: string) => void;
};

function wakeRejection(options: Options) {
  if (!options.enabled) return 'Startup Animation on Wake is disabled';
  if (!options.startupEnabled) return 'Startup animation is disabled';
  if (!options.uncovered) return 'Dashboard was covered';
  if (!options.supported)
    return 'Startup animation is unavailable for this configuration';
  if (options.detectedDriving) return 'vehicle is moving';
  if (!options.showroom) return 'Dashboard is outside Showroom';
  if (!options.visible || AppState.currentState !== 'active')
    return 'Dashboard is no longer visible';
  return null;
}

export function useDashboardWake(options: Options) {
  const windowId = useActivityWindowId();
  const state = useRef(options);
  const active = useRef<number | null>(null);

  useLayoutEffect(() => {
    state.current = options;
    if (active.current !== null) {
      const reason = wakeRejection(options);
      if (reason) options.cancelWake(reason);
    }
  });

  useLayoutEffect(() => {
    const native = lifecycleDiagnostics;
    if (windowId === undefined || !native?.claimDashboardWake) return;
    let mounted = true;
    let offered: number | null = null;
    const release = (id: number) => {
      if (active.current === id) active.current = null;
      native.finishDashboardWake(windowId, id);
    };
    const subscription = DeviceEventEmitter.addListener(
      'TonsuDashboardWake',
      async (event: WakeEvent) => {
        if (event.windowId !== windowId) return;
        const { id, cancelReason } = event;
        if (cancelReason) {
          if (offered === id) offered = null;
          if (active.current === id) state.current.cancelWake(cancelReason);
          return;
        }
        const reject = (reason: string) => {
          recordAnimation(windowId, 'rejected', 'wake', reason);
          release(id);
        };
        const reason = wakeRejection(state.current);
        if (reason) {
          reject(reason);
          return;
        }
        offered = id;
        try {
          const requestedAt = monotonicNow();
          const claimed = await native.claimDashboardWake(windowId, id);
          if (!mounted || offered !== id) {
            release(id);
            return;
          }
          offered = null;
          if (!claimed) return;
          if (monotonicNow() - requestedAt >= 500) {
            reject('Wake presentation response expired');
            return;
          }
          const changed = wakeRejection(state.current);
          if (changed) {
            reject(changed);
            return;
          }
          active.current = id;
          if (!state.current.startWake(() => release(id))) {
            reject('Startup controller is already busy or unavailable');
          }
        } catch {
          if (offered === id) offered = null;
          if (mounted) reject('Wake presentation could not be claimed');
        }
      },
    );
    return () => {
      mounted = false;
      subscription.remove();
      if (offered !== null) release(offered);
      if (active.current !== null) release(active.current);
    };
  }, [windowId]);

  const allowEarly =
    options.enabled &&
    options.startupEnabled &&
    options.supported &&
    options.showroom &&
    !options.detectedDriving;
  useLayoutEffect(() => {
    const native = lifecycleDiagnostics;
    if (windowId === undefined || !native?.setWakeDashboard) return;
    native.setWakeDashboard(
      windowId,
      options.uncovered,
      allowEarly,
      options.recoveryUncovered,
    );
  }, [allowEarly, options.uncovered, options.recoveryUncovered, windowId]);

  useLayoutEffect(() => {
    if (windowId === undefined) return;
    return () =>
      lifecycleDiagnostics?.setWakeDashboard?.(windowId, false, false, false);
  }, [windowId]);
}
