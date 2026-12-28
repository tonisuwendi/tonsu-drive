import { NativeModules, Platform } from 'react-native';

export type DeviceStatus = {
  wifi: string;
  bluetooth: string;
  location: string;
};

export type AppShortcut = {
  packageName: string;
  iconUri?: string;
};

export type LauncherStatus = {
  location: 'precise' | 'approximate' | 'denied';
  defaultHome: 'selected' | 'other' | 'unknown';
  version: string;
};

type DashboardDevice = {
  setWindowBarMode?(
    windowId: number,
    mode: 'normal' | 'boot' | 'startup',
  ): void;
  setWindowBarAppearance?(windowId: number, darkIcons: boolean): void;
  getVisualVisibility?(windowId: number): Promise<boolean>;
  openMediaTask?(
    kind: 'music' | 'video',
    initialTab: string | null,
    player: boolean,
    autoSwitch: boolean,
    currentEntryId: string | null,
    selectedEntryId: string | null,
  ): Promise<boolean>;
  closeMediaTask?(): void;
  readLauncherPreferences(): Promise<string | null>;
  writeLauncherPreferences(value: string): Promise<void>;
  getLauncherStatus(): Promise<LauncherStatus>;
  getDeviceStatus(): Promise<DeviceStatus>;
  openDeviceSettings(
    section: keyof DeviceStatus | 'android' | 'home',
  ): Promise<boolean>;
  getShortcut(packageName: string | null): Promise<AppShortcut | null>;
  launchShortcut(packageName: string): Promise<boolean>;
};

export const dashboardDevice: DashboardDevice | undefined =
  Platform.OS === 'android' ? NativeModules.DashboardDevice : undefined;
