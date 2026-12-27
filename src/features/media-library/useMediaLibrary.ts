import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, PermissionsAndroid, Platform } from 'react-native';
import {
  getLibrarySnapshot,
  mediaLibrary,
  type MediaCounts,
  type ScanResult,
  type ScanStats,
  type SourceSnapshot,
} from './mediaLibrary';

const emptySnapshot: SourceSnapshot = {
  sources: [],
  audioPermission: 'denied',
  videoPermission: 'denied',
};

let nextScan = 0;

function errorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : 'Unable to access the media library.';
}

export function useMediaLibrary() {
  const [snapshot, setSnapshot] = useState<SourceSnapshot>(emptySnapshot);
  const [counts, setCounts] = useState<MediaCounts>({ audio: 0, video: 0 });
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [progress, setProgress] = useState<ScanStats>();
  const [scanning, setScanning] = useState<string>();
  const [result, setResult] = useState<ScanResult>();
  const token = useRef<string>(undefined);
  const refreshVersion = useRef(0);
  const mounted = useRef(false);
  const actionPending = useRef(false);

  const refresh = useCallback(async () => {
    if (!mounted.current) return;
    const version = ++refreshVersion.current;
    setLoading(true);
    // Drop previous rows while access is being revalidated after an Android lifecycle change.
    setRevision(version);
    try {
      const { counts: totals, ...status } = await getLibrarySnapshot(
        mediaLibrary?.native,
      );
      if (!mounted.current || version !== refreshVersion.current) return;
      setSnapshot(status);
      setCounts(totals);
    } catch (failure) {
      if (!mounted.current || version !== refreshVersion.current) return;
      setSnapshot(emptySnapshot);
      setCounts({ audio: 0, video: 0 });
      setError(errorMessage(failure));
    } finally {
      if (mounted.current && version === refreshVersion.current)
        setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    refresh();
    const storage = mediaLibrary?.subscribe(event => {
      if (
        event.type === 'storage' ||
        (event.type === 'catalog' && !token.current && !actionPending.current)
      )
        refresh();
      else if (event.type === 'progress' && event.token === token.current)
        setProgress(event.stats);
    });
    const app = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => {
      mounted.current = false;
      storage?.remove();
      app.remove();
      if (token.current) mediaLibrary?.native.cancelScan(token.current);
      token.current = undefined;
    };
  }, [refresh]);

  async function act(action: () => Promise<void>) {
    if (!mediaLibrary || actionPending.current) return;
    actionPending.current = true;
    setBusy(true);
    setError(undefined);
    setNotice(undefined);
    try {
      await action();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      actionPending.current = false;
      if (mounted.current) {
        setBusy(false);
        refresh();
      }
    }
  }

  async function requestPermissions() {
    await act(async () => {
      const p = PermissionsAndroid.PERMISSIONS;
      const api = Number(Platform.Version);
      const requested =
        api < 33
          ? [p.READ_EXTERNAL_STORAGE]
          : [
              ...(snapshot.audioPermission === 'granted'
                ? []
                : [p.READ_MEDIA_AUDIO]),
              ...(snapshot.videoPermission === 'granted'
                ? []
                : api >= 34
                ? [p.READ_MEDIA_VIDEO, p.READ_MEDIA_VISUAL_USER_SELECTED]
                : [p.READ_MEDIA_VIDEO]),
            ];
      if (requested.length === 0) return;
      const results = await PermissionsAndroid.requestMultiple(requested);
      const neverAsk = Object.entries(results).some(
        ([permission, state]) =>
          permission !== p.READ_MEDIA_VISUAL_USER_SELECTED &&
          state === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN &&
          (permission !== p.READ_MEDIA_VIDEO ||
            results[p.READ_MEDIA_VISUAL_USER_SELECTED] !==
              PermissionsAndroid.RESULTS.GRANTED),
      );
      setBlocked(neverAsk);
      if (neverAsk)
        setNotice('Enable media access in Android Settings or add a folder.');
      else if (
        Object.values(results).every(
          state => state !== PermissionsAndroid.RESULTS.GRANTED,
        )
      ) {
        setNotice('Media access was declined. You can still add a folder.');
      }
    });
  }

  async function addFolder() {
    await act(async () => {
      const source = await mediaLibrary?.native.pickFolder();
      setNotice(
        source
          ? `Added ${source.name}. Select it to scan.`
          : 'Folder selection cancelled.',
      );
    });
  }

  async function scanSource(source: string) {
    if (!mediaLibrary || token.current || actionPending.current) return;
    const id = String(++nextScan);
    token.current = id;
    setScanning(source);
    setProgress({ audio: 0, video: 0, folders: 0, skippedFolders: 0 });
    setResult(undefined);
    setNotice(undefined);
    setError(undefined);
    try {
      const outcome = await mediaLibrary.native.scanSource(source, id);
      if (token.current === id) setResult(outcome);
    } catch (failure) {
      if (token.current === id) setError(errorMessage(failure));
    } finally {
      if (token.current === id) {
        token.current = undefined;
        setScanning(undefined);
        refresh();
      }
    }
  }

  return {
    snapshot,
    counts,
    revision,
    loading,
    busy,
    blocked,
    error,
    notice,
    progress,
    scanning,
    result,
    requestPermissions,
    addFolder,
    scanSource,
    refreshStorage: () => {
      setError(undefined);
      refresh();
    },
    openSettings: () => act(() => Linking.openSettings()),
    removeSource: (source: string) =>
      act(async () => {
        await mediaLibrary?.native.removeSource(source);
      }),
    cancelScan: () => {
      if (token.current) mediaLibrary?.native.cancelScan(token.current);
    },
  };
}
