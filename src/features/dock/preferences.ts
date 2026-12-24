import { addApp, identity, type AppIdentity } from './model';
export type PreferenceStorage = {
  readPreferences(): Promise<string | null>;
  writePreferences(value: string): Promise<unknown>;
};
export function encodePreferences(pins: AppIdentity[]) {
  return JSON.stringify({ version: 1, pins: pins.map(identity) });
}
export async function readPreferences(
  storage: PreferenceStorage,
): Promise<AppIdentity[] | null> {
  const raw = await storage.readPreferences();
  if (raw === null) return null;
  const data: unknown = JSON.parse(raw);
  if (
    !data ||
    typeof data !== 'object' ||
    !('version' in data) ||
    data.version !== 1 ||
    !('pins' in data) ||
    !Array.isArray(data.pins)
  )
    throw new Error('Unsupported dock configuration');
  return data.pins.reduce<AppIdentity[]>((pins, pin) => {
    if (
      !pin ||
      pin.kind !== 'app' ||
      typeof pin.packageName !== 'string' ||
      typeof pin.componentName !== 'string' ||
      !pin.componentName.startsWith(`${pin.packageName}/`)
    )
      throw new Error('Invalid dock shortcut');
    return addApp(pins, pin);
  }, []);
}
