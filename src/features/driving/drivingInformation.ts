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
  altitudeM?: number;
  verticalAccuracyM?: number;
  horizontalAccuracyM?: number;
};

export type DrivingInformation = {
  status: GpsStatus;
  course: { degrees: number; live: boolean } | null;
  elevationM?: number;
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
      ? { degrees, live: true }
      : previous.course &&
        status !== 'permissionRequired' &&
        status !== 'disabled'
      ? { degrees: previous.course.degrees, live: false }
      : null;
  if (status !== 'available') return { status, course };

  const verticalAccuracy = fix?.verticalAccuracyM;
  const altitude = fix?.altitudeM;
  let elevationM: number | undefined;
  if (
    typeof altitude === 'number' &&
    Number.isFinite(altitude) &&
    typeof verticalAccuracy === 'number' &&
    verticalAccuracy > 0 &&
    verticalAccuracy <= 20
  ) {
    const increment =
      verticalAccuracy <= 5 ? 5 : verticalAccuracy <= 10 ? 10 : 20;
    elevationM = Math.round(altitude / increment) * increment;
  }
  const accuracy = fix?.horizontalAccuracyM;
  return {
    status,
    course,
    elevationM,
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
