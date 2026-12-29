import { launcher } from '../dock/applications';
import { identity, type AppIdentity } from '../dock/model';
import {
  MAX_APP_PAIRS,
  decodeAppPairs,
  encodeAppPairs,
  validateAppPair,
  type AppPair,
  type AppPairDraft,
  type AppPairLaunchResult,
} from './model';

/** Android decides whether the requests become a visible split. */
export async function launchAppPair(
  first: AppIdentity,
  second: AppIdentity,
): Promise<AppPairLaunchResult> {
  return (
    (await launcher?.launchAppPair?.(identity(first), identity(second))) ??
    'unavailable'
  );
}

type AppPairStorage = {
  readAppPairs(): Promise<string | null>;
  writeAppPairs(value: string): Promise<unknown>;
};

export function createAppPairStore(storage: AppPairStorage) {
  // Serialize the entire read-modify-write cycle across callers of the store.
  let pending = Promise.resolve();

  function enqueue<T>(run: () => Promise<T>): Promise<T> {
    const operation = pending.then(run);
    pending = operation.then(
      () => {},
      () => {},
    );
    return operation;
  }

  async function read() {
    return decodeAppPairs(await storage.readAppPairs());
  }

  async function save(pairs: AppPair[]) {
    await storage.writeAppPairs(encodeAppPairs(pairs));
  }

  return {
    list: () => enqueue(read),
    create: (draft: AppPairDraft) =>
      enqueue(async () => {
        const pairs = await read();
        if (pairs.length >= MAX_APP_PAIRS) {
          throw new Error(`You can save up to ${MAX_APP_PAIRS} App Pairs.`);
        }
        const prefix = `pair-${Date.now().toString(36)}-${Math.random()
          .toString(36)
          .slice(2)}`;
        let index = 0;
        let id = prefix;
        while (pairs.some(pair => pair.id === id)) id = `${prefix}-${++index}`;
        const pair = validateAppPair({ ...draft, id });
        await save([...pairs, pair]);
        return pair;
      }),
    update: (id: string, draft: AppPairDraft) =>
      enqueue(async () => {
        const pairs = await read();
        const index = pairs.findIndex(pair => pair.id === id);
        if (index === -1) return null;
        const pair = validateAppPair({ ...draft, id });
        pairs[index] = pair;
        await save(pairs);
        return pair;
      }),
    delete: (id: string) =>
      enqueue(async () => {
        const pairs = await read();
        const next = pairs.filter(pair => pair.id !== id);
        if (next.length === pairs.length) return false;
        await save(next);
        return true;
      }),
    move: (id: string, toIndex: number) =>
      enqueue(async () => {
        const pairs = await read();
        const from = pairs.findIndex(pair => pair.id === id);
        if (
          from === -1 ||
          from === toIndex ||
          !Number.isInteger(toIndex) ||
          toIndex < 0 ||
          toIndex >= pairs.length
        ) {
          return false;
        }
        pairs.splice(toIndex, 0, ...pairs.splice(from, 1));
        await save(pairs);
        return true;
      }),
  };
}

export const appPairs =
  typeof launcher?.readAppPairs === 'function' &&
  typeof launcher.writeAppPairs === 'function'
    ? createAppPairStore(launcher)
    : undefined;
