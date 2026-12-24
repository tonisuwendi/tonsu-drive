import { useEffect, useState } from 'react';
import { AppState, NativeEventEmitter } from 'react-native';
import { standby, tripComputer, type Trip, type TripSnapshot } from './trips';

export function useTripSnapshot(historyOnly = false, enabled = true) {
  const [snapshot, setSnapshot] = useState(standby);
  useEffect(() => {
    if (!enabled || !tripComputer) return;
    let active = true;
    let eventReceived = false;
    const update = (payload: string) => {
      if (!active) return;
      try {
        const next = JSON.parse(payload) as TripSnapshot;
        setSnapshot(previous =>
          historyOnly &&
          previous.historyRevision === next.historyRevision &&
          previous.motion === next.motion
            ? previous
            : next,
        );
      } catch {
        setSnapshot(standby);
      }
    };
    const subscription = new NativeEventEmitter(tripComputer).addListener(
      'TripComputerChanged',
      payload => {
        if (typeof payload !== 'string') return;
        eventReceived = true;
        update(payload);
      },
    );
    tripComputer
      .getSnapshot()
      .then(value => {
        if (!eventReceived) update(value);
      })
      .catch(() => {});
    return () => {
      active = false;
      subscription.remove();
    };
  }, [enabled, historyOnly]);
  return snapshot;
}

type Preview = Trip & { previewStopped: boolean };
export function useTripPreview(startedAt?: number) {
  const [preview, setPreview] = useState<Preview>();
  useEffect(() => {
    const bridge = tripComputer;
    if (!__DEV__ || startedAt === undefined || !bridge) return;
    let active = true;
    let pending = false;
    const refresh = async () => {
      if (pending || AppState.currentState === 'background') return;
      pending = true;
      try {
        const data = await bridge.getPreview(startedAt);
        if (active && data) setPreview(JSON.parse(data) as Preview);
      } catch {
        if (active) setPreview(undefined);
      } finally {
        pending = false;
      }
    };
    refresh();
    const timer = setInterval(refresh, 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [startedAt]);
  return __DEV__ && preview?.startedAt === startedAt ? preview : undefined;
}
