export const setupSteps = [
  'welcome',
  'vehicle',
  'appearance',
  'permissions',
  'home',
  'ready',
] as const;

export type SetupStep = (typeof setupSteps)[number];
export type SetupProgress =
  | { kind: 'initial' | 'replay'; step: SetupStep }
  | 'complete';

export const initialSetup = { kind: 'initial', step: 'welcome' } as const;

export function decodeSetup(value: unknown): SetupProgress {
  if (
    value &&
    typeof value === 'object' &&
    'kind' in value &&
    'step' in value
  ) {
    const { kind, step } = value;
    if (kind === 'initial' || kind === 'replay') {
      return {
        kind,
        step: setupSteps.find(candidate => candidate === step) ?? 'welcome',
      };
    }
  }
  // Snapshots written before setup existed belong to existing installations.
  return 'complete';
}
