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

type DashboardDevice = {
  getDeviceStatus(): Promise<DeviceStatus>;
  openDeviceSettings(section: keyof DeviceStatus): Promise<boolean>;
  getShortcut(packageName: string | null): Promise<AppShortcut | null>;
  launchShortcut(packageName: string): Promise<boolean>;
};

export const dashboardDevice: DashboardDevice | undefined =
  Platform.OS === 'android' ? NativeModules.DashboardDevice : undefined;
