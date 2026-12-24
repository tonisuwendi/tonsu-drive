import { NativeModules, Platform } from 'react-native';

export type GpsStatus =
  | 'permissionRequired'
  | 'disabled'
  | 'waiting'
  | 'unavailable'
  | 'available';
export type GpsEvent = {
  status: GpsStatus;
  kmh?: number;
  simulated?: boolean;
  expiresInMs: number;
  emittedAt: number;
};
type GpsBridge = {
  start(): void;
  stop(): void;
  addListener(event: string): void;
  removeListeners(count: number): void;
};
export const gpsSpeed: GpsBridge | undefined =
  Platform.OS === 'android' ? NativeModules.GpsSpeed : undefined;

export const gpsLabels: Record<GpsStatus, string> = {
  permissionRequired: 'Location permission required',
  disabled: 'Location disabled',
  waiting: 'Waiting for GPS fix',
  unavailable: 'Speed unavailable',
  available: 'GPS speed',
};
