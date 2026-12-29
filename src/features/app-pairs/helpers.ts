import {
  builtInAppName,
  type AppIdentity,
  type InstalledApp,
} from '../dock/model';
import type { AppPair, AppPairLaunchResult } from './model';

export const MAX_PAIR_NAME_LENGTH = 48;

export type PairTargetStatus =
  | 'available'
  | 'unavailable'
  | 'restricted'
  | 'unknown';

export type ResolvedPairTarget = {
  identity: AppIdentity;
  app?: InstalledApp;
  label: string;
  status: PairTargetStatus;
};

export type PairNoticeTone = 'info' | 'warning' | 'error';

export type PairNotice = {
  tone: PairNoticeTone;
  message: string;
  repairPairId?: string;
};

export function isEligiblePairApp(app: InstalledApp): boolean {
  if (app.kind === 'builtin') {
    return app.id === 'tonsu-music';
  }
  return !app.videoRestricted;
}

export function eligiblePairApps(apps: InstalledApp[]): InstalledApp[] {
  return apps.filter(isEligiblePairApp);
}

export function hasRestrictedApps(apps: InstalledApp[]): boolean {
  return apps.some(app => !isEligiblePairApp(app));
}

export function isSamePairTarget(a: AppIdentity, b: AppIdentity): boolean {
  if (a.kind === 'app' && b.kind === 'app') {
    return a.packageName === b.packageName;
  }
  if (a.kind === 'builtin' && b.kind === 'builtin') {
    return a.id === b.id;
  }
  return false;
}

export function fallbackTargetLabel(target: AppIdentity): string {
  if (target.kind === 'builtin') {
    return builtInAppName(target.id);
  }
  return target.packageName;
}

export function resolvePairTarget(
  target: AppIdentity,
  apps: InstalledApp[],
  appsLoaded: boolean,
): ResolvedPairTarget {
  const match = apps.find(app => {
    if (target.kind === 'builtin') {
      return app.kind === 'builtin' && app.id === target.id;
    }
    return (
      app.kind === 'app' &&
      app.packageName === target.packageName &&
      app.componentName === target.componentName
    );
  });

  if (match) {
    return {
      identity: target,
      app: match,
      label: match.label,
      status: isEligiblePairApp(match) ? 'available' : 'restricted',
    };
  }

  return {
    identity: target,
    label: fallbackTargetLabel(target),
    status: appsLoaded ? 'unavailable' : 'unknown',
  };
}

export function defaultPairName(
  firstLabel: string,
  secondLabel: string,
): string {
  return `${firstLabel.trim()} + ${secondLabel.trim()}`;
}

export function resolvePairDraftName(
  customName: string,
  firstLabel: string,
  secondLabel: string,
): string {
  const trimmed = customName.trim();
  return trimmed || defaultPairName(firstLabel, secondLabel);
}

export type PairEditorValidation =
  | { valid: true; resolvedName: string }
  | { valid: false; reason: string };

export function validatePairEditorDraft(
  first: ResolvedPairTarget | undefined,
  second: ResolvedPairTarget | undefined,
  customName: string,
): PairEditorValidation {
  if (!first || !second) {
    return {
      valid: false,
      reason: 'Choose two applications to create a pair.',
    };
  }
  if (first.status === 'unavailable' || second.status === 'unavailable') {
    return {
      valid: false,
      reason: 'Replace any unavailable application before saving.',
    };
  }
  if (first.status === 'restricted' || second.status === 'restricted') {
    return {
      valid: false,
      reason: 'Video applications cannot be saved in an App Pair.',
    };
  }
  if (first.status === 'unknown' || second.status === 'unknown') {
    return {
      valid: false,
      reason: 'Checking installed applications…',
    };
  }
  if (isSamePairTarget(first.identity, second.identity)) {
    return {
      valid: false,
      reason: 'Select two different applications.',
    };
  }
  const resolvedName = resolvePairDraftName(
    customName,
    first.label,
    second.label,
  );
  if (!resolvedName) {
    return {
      valid: false,
      reason: 'Enter a name for this App Pair.',
    };
  }
  return { valid: true, resolvedName };
}

export function describePairLaunchResult(
  result: AppPairLaunchResult,
  pair: AppPair,
): PairNotice {
  switch (result) {
    case 'requested':
      return {
        tone: 'info',
        message: `Launch requested for ${pair.name}. Android controls split-screen placement.`,
      };
    case 'first-requested':
      return {
        tone: 'warning',
        message: `Only the left application in ${pair.name} was requested. Android did not open the right application.`,
      };
    case 'unavailable':
      return {
        tone: 'warning',
        message: `One or both apps in ${pair.name} are unavailable. Edit this pair to replace any missing app.`,
        repairPairId: pair.id,
      };
    case 'requires-12l':
      return {
        tone: 'error',
        message: 'Launching App Pairs requires Android 12L or newer.',
      };
    case 'duplicate':
      return {
        tone: 'error',
        message: 'An App Pair must use two different applications.',
        repairPairId: pair.id,
      };
    case 'video-blocked':
      return {
        tone: 'warning',
        message: `Video apps cannot be launched in an App Pair. Edit ${pair.name} to choose eligible apps.`,
        repairPairId: pair.id,
      };
  }
}
