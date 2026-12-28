import { NativeModules, Platform } from 'react-native';
import type { DrivingFix } from '../driving/drivingInformation';

export type GpsStatus =
  | 'permissionRequired'
  | 'disabled'
  | 'waiting'
  | 'unavailable'
  | 'available';
export type GpsEvent = DrivingFix & {
  positionStatus?: GpsStatus;
  status: GpsStatus;
  kmh?: number;
  simulated?: boolean;
  expiresInMs: number;
  emittedAt: number;
};
export type GpsDiagnostics = {
  permission: string;
  provider: string;
  providerEnabled: boolean;
  receivingUpdates: boolean;
  updateCount: number;
  lastFixAgeMs: number | null;
  horizontalAccuracyM: number | null;
  hasSpeed: boolean;
  rawSpeedMps: number | null;
  speedAccuracyMps: number | null;
  validatedKmh: number | null;
  validationStatus: GpsStatus;
  rejectionReason: string | null;
  hasBearing: boolean;
  hasAltitude: boolean;
  bearingAccuracy: string;
  verticalAccuracy: string;
  courseValidation: string;
  elevationValidation: string;
};
type GpsBridge = {
  start(): void;
  stop(): void;
  getDiagnostics(): Promise<string>;
  copyDiagnostics(summary: string): void;
  getPreviewDrivingFix?(startedAt: number): Promise<DrivingFix | null>;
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
