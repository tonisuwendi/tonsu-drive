import { useEffect, useState } from 'react';
import { gpsSpeed } from '../speed/gpsSpeed';
import {
  noDrivingInformation,
  updateDrivingInformation,
  type DrivingInformation,
} from './drivingInformation';

export function usePreviewDrivingInformation(startedAt?: number) {
  const [sample, setSample] = useState<{
    startedAt: number;
    information: DrivingInformation;
  }>();
  useEffect(() => {
    if (!__DEV__ || startedAt === undefined || !gpsSpeed?.getPreviewDrivingFix)
      return;
    const bridge = gpsSpeed;
    let pending = false;
    let disposed = false;
    const refresh = async () => {
      if (pending) return;
      pending = true;
      try {
        const fix = await bridge.getPreviewDrivingFix?.(startedAt);
        if (disposed || !fix) return;
        setSample(current => ({
          startedAt,
          information: updateDrivingInformation(
            current?.startedAt === startedAt
              ? current.information
              : noDrivingInformation,
            'available',
            fix,
          ),
        }));
      } finally {
        pending = false;
      }
    };
    const poll = () => refresh().catch(() => {});
    poll();
    const interval = setInterval(poll, 1000);
    return () => {
      disposed = true;
      clearInterval(interval);
    };
  }, [startedAt]);

  return sample && sample.startedAt === startedAt
    ? sample.information
    : noDrivingInformation;
}
