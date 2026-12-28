import { monotonicNow } from './monotonicTime';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, NativeEventEmitter, PermissionsAndroid } from 'react-native';
import {
  noDrivingInformation,
  updateDrivingInformation,
  type DrivingInformation,
} from '../driving/drivingInformation';
import type { SpeedReading } from '../dashboard/components/Speedometer';
import {
  observeVisualVisibility,
  useActivityWindowId,
} from '../dashboard/hooks/useVisualVisibility';
import { dashboardDevice } from '../dashboard/native/dashboardDevice';
import { gpsSpeed, type GpsEvent, type GpsStatus } from './gpsSpeed';
import type { MotionSample } from './motionPolicy';
import { requestPreciseLocation } from './locationPermission';

type State = {
  status: GpsStatus;
  reading: SpeedReading;
  sample: MotionSample | null;
  drivingInformation: DrivingInformation;
};
const unavailable: State = {
  status: 'unavailable',
  reading: null,
  sample: null,
  drivingInformation: noDrivingInformation,
};

export function useGpsSpeed(enabled: boolean) {
  const [state, setState] = useState<State>(unavailable);
  const [blocked, setBlocked] = useState(false);
  const requesting = useRef(false);
  const active = useRef(false);

  const windowId = useActivityWindowId();

  useEffect(() => {
    const bridge = gpsSpeed;
    if (!enabled || !bridge) {
      setState(unavailable);
      return;
    }
    let expiry: ReturnType<typeof setTimeout> | undefined;
    const clear = () => {
      clearTimeout(expiry);
      setState(current => ({
        ...unavailable,
        drivingInformation: updateDrivingInformation(
          current.drivingInformation,
          'unavailable',
        ),
      }));
    };
    const subscription = new NativeEventEmitter(bridge).addListener(
      'GpsSpeedChanged',
      (value: Object) => {
        const event = value as GpsEvent;
        if (!active.current) return;
        clearTimeout(expiry);
        const remaining = Math.min(
          3000,
          event.expiresInMs - Math.max(0, Date.now() - event.emittedAt),
        );
        const fresh = Number.isFinite(remaining) && remaining > 0;
        const kmh = event.kmh;
        const hasSpeed =
          event.status === 'available' &&
          fresh &&
          typeof kmh === 'number' &&
          Number.isFinite(kmh) &&
          kmh >= 0;
        const reading: SpeedReading = hasSpeed
          ? event.simulated
            ? { kind: 'simulation', kmh }
            : { kind: 'verified', kmh, source: 'GPS speed' }
          : null;
        const receivedAt = monotonicNow();
        const position =
          event.positionStatus ??
          (event.status === 'available' ? 'unavailable' : event.status);
        const positionStatus =
          position === 'available' && (!fresh || event.simulated)
            ? 'unavailable'
            : position;
        // Publish every speed fix, including unchanged speeds, for continuity evidence.
        setState(current => ({
          status:
            event.status === 'available' && !hasSpeed
              ? 'unavailable'
              : event.status,
          reading,
          sample:
            hasSpeed && !event.simulated
              ? { kmh, receivedAt, validUntil: receivedAt + remaining }
              : null,
          drivingInformation: updateDrivingInformation(
            current.drivingInformation,
            positionStatus,
            event,
          ),
        }));
        if (hasSpeed || positionStatus === 'available')
          expiry = setTimeout(clear, remaining);
      },
    );
    const stopObserving = observeVisualVisibility(windowId, visible => {
      if (active.current === visible) return;
      active.current = visible;
      clear();
      if (visible) bridge.start();
      else bridge.stop();
    });
    return () => {
      active.current = false;
      clearTimeout(expiry);
      stopObserving();
      subscription.remove();
      bridge.stop();
    };
  }, [enabled, windowId]);

  const resolveStatus = useCallback(async () => {
    if (!gpsSpeed || requesting.current) return;
    requesting.current = true;
    try {
      if (state.status === 'permissionRequired') {
        if (blocked) {
          await Linking.openSettings();
        } else {
          const result = await requestPreciseLocation();
          setBlocked(result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN);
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
