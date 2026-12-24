import { monotonicNow } from './monotonicTime';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  Linking,
  NativeEventEmitter,
  PermissionsAndroid,
} from 'react-native';
import type { SpeedReading } from '../dashboard/components/Speedometer';
import { dashboardDevice } from '../dashboard/native/dashboardDevice';
import { gpsSpeed, type GpsEvent, type GpsStatus } from './gpsSpeed';
import type { MotionSample } from './motionPolicy';

type State = {
  status: GpsStatus;
  reading: SpeedReading;
  sample: MotionSample | null;
};
const unavailable: State = {
  status: 'unavailable',
  reading: null,
  sample: null,
};

export function useGpsSpeed(enabled: boolean) {
  const [state, setState] = useState<State>(unavailable);
  const [blocked, setBlocked] = useState(false);
  const requesting = useRef(false);
  const active = useRef(false);

  useEffect(() => {
    const bridge = gpsSpeed;
    if (!enabled || !bridge) {
      setState(unavailable);
      return;
    }
    let expiry: ReturnType<typeof setTimeout> | undefined;
    const clear = () => {
      clearTimeout(expiry);
      setState(unavailable);
    };
    const subscription = new NativeEventEmitter(bridge).addListener(
      'GpsSpeedChanged',
      (value: Object) => {
        const event = value as GpsEvent;
        if (!active.current) return;
        clearTimeout(expiry);
        if (event.status !== 'available') {
          setState({ status: event.status, reading: null, sample: null });
          return;
        }
        const remaining = Math.min(
          3000,
          event.expiresInMs - Math.max(0, Date.now() - event.emittedAt),
        );
        const kmh = event.kmh;
        if (
          typeof kmh !== 'number' ||
          !Number.isFinite(kmh) ||
          kmh < 0 ||
          !Number.isFinite(remaining) ||
          remaining <= 0
        ) {
          clear();
          return;
        }
        const reading: SpeedReading = event.simulated
          ? { kind: 'simulation', kmh }
          : { kind: 'verified', kmh, source: 'GPS speed' };
        const receivedAt = monotonicNow();
        // Publish every fix, including unchanged speeds, for continuity evidence.
        setState({
          status: 'available',
          reading,
          sample: event.simulated
            ? null
            : { kmh, receivedAt, validUntil: receivedAt + remaining },
        });
        expiry = setTimeout(clear, remaining);
      },
    );
    const foreground = (value: string | null | undefined) => {
      active.current = value !== 'background' && value !== 'inactive';
      clear();
      if (active.current) bridge.start();
      else bridge.stop();
    };
    const lifecycle = AppState.addEventListener('change', foreground);
    foreground(AppState.currentState);
    return () => {
      active.current = false;
      clearTimeout(expiry);
      lifecycle.remove();
      subscription.remove();
      bridge.stop();
    };
  }, [enabled]);

  const resolveStatus = useCallback(async () => {
    if (!gpsSpeed || requesting.current) return;
    requesting.current = true;
    try {
      if (state.status === 'permissionRequired') {
        if (blocked) {
          await Linking.openSettings();
        } else {
          // Android 12+ requires coarse and fine to be requested together.
          const result = await PermissionsAndroid.requestMultiple([
            PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
            PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          ]);
          setBlocked(
            result[PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION] ===
              PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN,
          );
        }
      } else if (state.status === 'disabled') {
        await dashboardDevice?.openDeviceSettings('location');
      }
      if (active.current) gpsSpeed.start();
    } catch {
      setState(unavailable);
    } finally {
      requesting.current = false;
    }
  }, [blocked, state.status]);

  return {
    ...state,
    action:
      state.status === 'permissionRequired' || state.status === 'disabled'
        ? resolveStatus
        : undefined,
    actionLabel:
      state.status === 'disabled'
        ? 'Open location settings'
        : blocked
        ? 'Open app location permissions'
        : 'Enable precise location',
  };
}
