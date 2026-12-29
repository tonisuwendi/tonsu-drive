import { identity, type AppIdentity } from '../dock/model';

export const MAX_APP_PAIRS = 5;

export type AppPairLaunchResult =
  | 'requested'
  | 'first-requested'
  | 'unavailable'
  | 'duplicate'
  | 'requires-12l'
  | 'video-blocked';

export type AppPairDraft = {
  name: string;
  first: AppIdentity;
  second: AppIdentity;
};

export type AppPair = AppPairDraft & { id: string };

function isPairApp(value: unknown): value is AppIdentity {
  if (!value || typeof value !== 'object' || !('kind' in value)) return false;
  if (value.kind === 'builtin')
    return 'id' in value && value.id === 'tonsu-music';
  if (
    value.kind !== 'app' ||
    !('packageName' in value) ||
    typeof value.packageName !== 'string' ||
    !/^\w+(\.\w+)*$/.test(value.packageName) ||
    !('componentName' in value) ||
    typeof value.componentName !== 'string'
  ) {
    return false;
  }
  const [packageName, activity, extra] = value.componentName.split('/');
  return (
    packageName === value.packageName &&
    extra === undefined &&
    !!activity &&
    activity !== '.' &&
    !/\s/.test(activity)
  );
}

function isAppPair(value: unknown): value is AppPair {
  if (
    !value ||
    typeof value !== 'object' ||
    !('id' in value) ||
    typeof value.id !== 'string' ||
    !value.id.trim() ||
    !('name' in value) ||
    typeof value.name !== 'string' ||
    !value.name.trim() ||
    !('first' in value) ||
    !isPairApp(value.first) ||
    !('second' in value) ||
    !isPairApp(value.second)
  ) {
    return false;
  }
  return value.first.kind === 'app' && value.second.kind === 'app'
    ? value.first.packageName !== value.second.packageName
    : value.first.kind !== value.second.kind;
}

export function validateAppPair(value: unknown): AppPair {
  if (!isAppPair(value))
    throw new Error('An App Pair needs a name and two distinct eligible apps.');
  return {
    id: value.id,
    name: value.name.trim(),
    first: identity(value.first),
    second: identity(value.second),
  };
}

export function decodeAppPairs(raw: string | null): AppPair[] {
  if (raw === null) return [];
  const data: unknown = JSON.parse(raw);
  if (
    !data ||
    typeof data !== 'object' ||
    !('version' in data) ||
    data.version !== 1 ||
    !('pairs' in data) ||
    !Array.isArray(data.pairs)
  ) {
    throw new Error('Unsupported App Pairs configuration.');
  }
  const pairs = data.pairs.map(validateAppPair);
  if (new Set(pairs.map(pair => pair.id)).size !== pairs.length) {
    throw new Error('Duplicate App Pair IDs.');
  }
  return pairs;
}

export function encodeAppPairs(pairs: AppPair[]): string {
  return JSON.stringify({ version: 1, pairs });
}
