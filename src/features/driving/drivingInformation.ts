import type { GpsStatus } from '../speed/gpsSpeed';

export const positionLabels: Record<GpsStatus, string> = {
  permissionRequired: 'Permission required',
  disabled: 'GPS unavailable',
  waiting: 'Acquiring GPS',
  unavailable: 'GPS unavailable',
  available: 'GPS available',
};

export type DrivingFix = {
  courseDegrees?: number;
  courseAccuracyUnknown?: boolean;
  altitudeM?: number;
  verticalAccuracyM?: number;
  horizontalAccuracyM?: number;
};

export type DrivingInformation = {
  status: GpsStatus;
  course: { degrees: number; live: boolean; accuracyUnknown?: true } | null;
  elevationM?: number;
  elevationAccuracyUnknown?: true;
  horizontalAccuracyM?: number;
};

export const noDrivingInformation: DrivingInformation = {
  status: 'unavailable',
  course: null,
};

export function updateDrivingInformation(
  previous: DrivingInformation,
  status: GpsStatus,
  fix?: DrivingFix,
): DrivingInformation {
  const degrees = status === 'available' ? fix?.courseDegrees : undefined;
  const course =
    typeof degrees === 'number' && degrees >= 0 && degrees < 360
      ? {
          degrees,
          live: true,
          ...(fix?.courseAccuracyUnknown && { accuracyUnknown: true as const }),
        }
      : previous.course &&
        status !== 'permissionRequired' &&
        status !== 'disabled'
      ? { ...previous.course, live: false }
      : null;
  if (status !== 'available') return { status, course };

  const verticalAccuracy = fix?.verticalAccuracyM;
  const altitude = fix?.altitudeM;
  let elevationM: number | undefined;
  if (
    typeof altitude === 'number' &&
    Number.isFinite(altitude) &&
    (verticalAccuracy === undefined ||
      (typeof verticalAccuracy === 'number' &&
        verticalAccuracy > 0 &&
        verticalAccuracy <= 20))
  ) {
    const increment =
      verticalAccuracy === undefined
        ? 10
        : verticalAccuracy <= 5
        ? 5
        : verticalAccuracy <= 10
        ? 10
        : 20;
    const rounded = Math.round(altitude / increment) * increment;
    if (Number.isFinite(rounded)) elevationM = rounded === 0 ? 0 : rounded;
  }
  const accuracy = fix?.horizontalAccuracyM;
  return {
    status,
    course,
    elevationM,
    ...(elevationM !== undefined &&
      verticalAccuracy === undefined && {
        elevationAccuracyUnknown: true as const,
      }),
    horizontalAccuracyM:
      typeof accuracy === 'number' && accuracy > 0 && accuracy <= 100
        ? Math.ceil(accuracy)
        : undefined,
  };
}

export function normalizeDegrees(degrees: number) {
  return ((degrees % 360) + 360) % 360;
}

export function shortestTurn(from: number, to: number) {
  return normalizeDegrees(to - from + 180) - 180;
}

const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

export function cardinalDirection(degrees: number) {
  return directions[Math.round(normalizeDegrees(degrees) / 45) % 8];
}
