import { NativeModules, Platform } from 'react-native';
import type { GpsStatus } from '../speed/gpsSpeed';

export type Trip = {
  id: string;
  startedAt: number;
  endedAt?: number;
  elapsedMs: number;
  movingMs: number;
  stoppedMs: number;
  distanceMeters: number;
  maxKmh: number;
  positionGaps: boolean;
  interrupted?: boolean;
};

export type TripSnapshot = {
  active?: Trip;
  phase: 'standby' | 'recording' | 'stopped' | 'completed';
  motion: 'unknown' | 'moving' | 'stopped';
  gps: GpsStatus;
  parked: boolean;
  historyRevision: number;
};

type TripBridge = {
  configure(automatic: boolean, delayMinutes: number): void;
  getSnapshot(): Promise<string>;
  getHistory(): Promise<string>;
  getPreview(startedAt: number): Promise<string | null>;
  finish(): Promise<boolean>;
  deleteTrip(id: string): Promise<void>;
  clearHistory(): Promise<void>;
  addListener(event: string): void;
  removeListeners(count: number): void;
};

export const tripComputer: TripBridge | undefined =
  Platform.OS === 'android' ? NativeModules.TripComputer : undefined;

export const standby: TripSnapshot = {
  phase: 'standby',
  motion: 'unknown',
  gps: 'unavailable',
  parked: false,
  historyRevision: 0,
};

export function formatDuration(ms: number, compact = false) {
  const seconds = Math.floor(ms / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const pad = (value: number) => String(value).padStart(2, '0');
  if (compact && hours === 0) return `${pad(minutes)}:${pad(seconds % 60)}`;
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds % 60)}`;
}

export function formatDistance(meters: number) {
  const kilometers = meters / 1000;
  return kilometers.toFixed(kilometers >= 100 ? 1 : 2);
}

export function averageSpeed(trip?: Trip) {
  return trip && trip.elapsedMs > 0
    ? (trip.distanceMeters * 3600) / trip.elapsedMs
    : 0;
}

export function tripStatus(snapshot: TripSnapshot, automatic: boolean) {
  if (!tripComputer) return 'Trip recording unavailable';
  if (!snapshot.active && !automatic) return 'Auto recording off';
  switch (snapshot.gps) {
    case 'permissionRequired':
      return 'Precise location required';
    case 'disabled':
      return 'Location off';
    case 'waiting':
      return 'Acquiring GPS';
    case 'unavailable':
      return 'GPS unavailable';
  }
  if (snapshot.phase === 'completed') return 'Trip saved';
  if (!snapshot.active) return 'Standby';
  if (snapshot.motion === 'stopped') return 'Stationary';
  if (snapshot.motion === 'unknown') return 'Movement unconfirmed';
  return 'Recording';
}
