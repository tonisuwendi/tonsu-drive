import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { discoverApps } from '../dock/applications';
import type { AppIdentity, InstalledApp } from '../dock/model';
import { appPairs, createAppPairStore, launchAppPair } from './appPairs';
import {
  describePairLaunchResult,
  resolvePairTarget,
  type PairNotice,
} from './helpers';
import {
  MAX_APP_PAIRS,
  type AppPair,
  type AppPairDraft,
  type AppPairLaunchResult,
} from './model';

export type AppPairStore = ReturnType<typeof createAppPairStore>;

export type UseAppPairsOptions = {
  visible: boolean;
  store?: AppPairStore;
  discover?: () => Promise<InstalledApp[]>;
  launch?: (
    first: AppIdentity,
    second: AppIdentity,
  ) => Promise<AppPairLaunchResult>;
  initialApps?: InstalledApp[];
  launchCooldownMs?: number;
};

const DEFAULT_LAUNCH_COOLDOWN_MS = 800;

export function useAppPairs({
  visible,
  store = appPairs,
  discover = discoverApps,
  launch = launchAppPair,
  initialApps,
  launchCooldownMs = DEFAULT_LAUNCH_COOLDOWN_MS,
}: UseAppPairsOptions) {
  const [pairs, setPairs] = useState<AppPair[]>([]);
  const [apps, setApps] = useState<InstalledApp[]>(() => initialApps ?? []);
  const [pairsLoaded, setPairsLoaded] = useState(false);
  const [appsLoaded, setAppsLoaded] = useState(() =>
    Boolean(initialApps && initialApps.length > 0),
  );
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [storageError, setStorageError] = useState<string>();
  const [appsError, setAppsError] = useState<string>();
  const [notice, setNotice] = useState<PairNotice>();
  const [launchingPairId, setLaunchingPairId] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const savingRef = useRef(false);
  const launchLockRef = useRef(false);
  const cooldownTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshIdRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (cooldownTimerRef.current !== null) {
        clearTimeout(cooldownTimerRef.current);
        cooldownTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (initialApps && initialApps.length > 0 && !appsLoaded) {
      setApps(initialApps);
      setAppsLoaded(true);
    }
  }, [appsLoaded, initialApps]);

  const refreshApps = useCallback(async () => {
    try {
      const discovered = await discover();
      if (!mountedRef.current) return;
      setApps(discovered);
      setAppsLoaded(true);
      setAppsError(undefined);
    } catch (error) {
      if (!mountedRef.current) return;
      setAppsError(
        error instanceof Error
          ? error.message
          : 'Unable to read installed applications.',
      );
    }
  }, [discover]);

  const refresh = useCallback(async () => {
    const requestId = ++refreshIdRef.current;
    setLoading(true);

    const pairsPromise = store
      ? store.list()
      : Promise.reject(
          new Error('App Pairs storage is available on Android only.'),
        );
    const appsPromise = discover();

    const [pairsResult, appsResult] = await Promise.allSettled([
      pairsPromise,
      appsPromise,
    ]);

    if (!mountedRef.current || refreshIdRef.current !== requestId) return;

    if (pairsResult.status === 'fulfilled') {
      setPairs(pairsResult.value);
      setPairsLoaded(true);
      setStorageError(undefined);
    } else {
      const reason = pairsResult.reason;
      setPairsLoaded(false);
      setStorageError(
        reason instanceof Error
          ? reason.message
          : 'Unable to read saved App Pairs.',
      );
    }

    if (appsResult.status === 'fulfilled') {
      setApps(appsResult.value);
      setAppsLoaded(true);
      setAppsError(undefined);
    } else {
      const reason = appsResult.reason;
      setAppsError(
        reason instanceof Error
          ? reason.message
          : 'Unable to read installed applications.',
      );
    }

    setLoading(false);
  }, [discover, store]);

  useEffect(() => {
    if (!visible) return;
    setNotice(undefined);
    refresh();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        refresh();
      } else {
        setNotice(current => (current?.tone === 'info' ? undefined : current));
      }
    });
    return () => subscription.remove();
  }, [refresh, visible]);

  const runMutation = useCallback(
    async <T>(
      work: (activeStore: AppPairStore) => Promise<T>,
      fallbackError: string,
    ): Promise<T | undefined> => {
      if (!store || savingRef.current) return undefined;
      savingRef.current = true;
      setSaving(true);
      setNotice(undefined);
      try {
        const result = await work(store);
        const latest = await store.list();
        if (mountedRef.current) {
          setPairs(latest);
          setPairsLoaded(true);
          setStorageError(undefined);
        }
        return result;
      } catch (error) {
        if (mountedRef.current) {
          setNotice({
            tone: 'error',
            message: error instanceof Error ? error.message : fallbackError,
          });
        }
        return undefined;
      } finally {
        savingRef.current = false;
        if (mountedRef.current) setSaving(false);
      }
    },
    [store],
  );

  const createPair = useCallback(
    async (draft: AppPairDraft): Promise<AppPair | null> => {
      if (pairs.length >= MAX_APP_PAIRS) {
        setNotice({
          tone: 'error',
          message: `You can save up to ${MAX_APP_PAIRS} App Pairs.`,
        });
        return null;
      }
      const created = await runMutation(
        activeStore => activeStore.create(draft),
        'Unable to save this App Pair.',
      );
      return created ?? null;
    },
    [pairs.length, runMutation],
  );

  const updatePair = useCallback(
    async (id: string, draft: AppPairDraft): Promise<AppPair | null> => {
      const updated = await runMutation(
        activeStore => activeStore.update(id, draft),
        'Unable to update this App Pair.',
      );
      return updated ?? null;
    },
    [runMutation],
  );

  const deletePair = useCallback(
    async (id: string): Promise<boolean> => {
      const deleted = await runMutation(
        activeStore => activeStore.delete(id),
        'Unable to delete this App Pair.',
      );
      return deleted === true;
    },
    [runMutation],
  );

  const movePair = useCallback(
    async (id: string, toIndex: number): Promise<boolean> => {
      const moved = await runMutation(
        activeStore => activeStore.move(id, toIndex),
        'Unable to reorder App Pairs.',
      );
      return moved === true;
    },
    [runMutation],
  );

  const requestLaunchPair = useCallback(
    async (pair: AppPair): Promise<AppPairLaunchResult | 'blocked'> => {
      if (launchLockRef.current) return 'blocked';

      if (appsLoaded) {
        const first = resolvePairTarget(pair.first, apps, appsLoaded);
        const second = resolvePairTarget(pair.second, apps, appsLoaded);
        if (first.status === 'unavailable' || second.status === 'unavailable') {
          const missingNames = [first, second]
            .filter(target => target.status === 'unavailable')
            .map(target => target.label)
            .join(' and ');
          setNotice({
            tone: 'warning',
            message: `${missingNames} ${
              missingNames.includes(' and ') ? 'are' : 'is'
            } currently unavailable. Edit ${
              pair.name
            } to replace unavailable apps.`,
            repairPairId: pair.id,
          });
          return 'unavailable';
        }
        if (first.status === 'restricted' || second.status === 'restricted') {
          setNotice(describePairLaunchResult('video-blocked', pair));
          return 'video-blocked';
        }
      }

      launchLockRef.current = true;
      setLaunchingPairId(pair.id);
      setNotice(undefined);

      let result: AppPairLaunchResult = 'unavailable';
      try {
        result = await launch(pair.first, pair.second);
        if (mountedRef.current) {
          setNotice(describePairLaunchResult(result, pair));
          if (result === 'unavailable' || result === 'video-blocked') {
            refreshApps();
          }
        }
      } catch {
        if (mountedRef.current) {
          setNotice({
            tone: 'error',
            message: `Unable to request ${pair.name} right now.`,
          });
        }
      } finally {
        if (cooldownTimerRef.current !== null) {
          clearTimeout(cooldownTimerRef.current);
        }
        const release = () => {
          launchLockRef.current = false;
          cooldownTimerRef.current = null;
          if (mountedRef.current) setLaunchingPairId(null);
        };
        if (result === 'requested' && launchCooldownMs > 0) {
          cooldownTimerRef.current = setTimeout(release, launchCooldownMs);
        } else {
          release();
        }
      }

      return result;
    },
    [apps, appsLoaded, launch, launchCooldownMs, refreshApps],
  );

  const dismissNotice = useCallback(() => setNotice(undefined), []);

  const atPairLimit = pairs.length >= MAX_APP_PAIRS;

  return {
    pairs,
    atPairLimit,
    apps,
    pairsLoaded,
    appsLoaded,
    loading,
    saving,
    storageError,
    appsError,
    notice,
    launchingPairId,
    refresh,
    refreshApps,
    createPair,
    updatePair,
    deletePair,
    movePair,
    requestLaunchPair,
    dismissNotice,
  };
}
