import { NativeEventEmitter, NativeModules, Platform } from 'react-native';

export type MediaKind = 'audio' | 'video';
export type PermissionStatus = 'granted' | 'partial' | 'denied';
export type MediaSort = 'name' | 'date' | 'duration';

export interface MediaSource {
  id: string;
  name: string;
  storageType: 'primary' | 'shared' | 'removable' | 'folder';
  strategy: 'mediaStore' | 'saf' | 'unsupported';
  availability: 'available' | 'offline' | 'unavailable';
  access: PermissionStatus | 'revoked' | 'unsupported';
  rootUri: string | null;
  lastScan: number | null;
}

export interface MediaEntry {
  /** Catalog identity. Resolve an accessible source occurrence before using its URI. */
  id: string;
  sourceId: string;
  uri: string;
  filename: string;
  title: string | null;
  artist: string | null;
  album: string | null;
  kind: MediaKind;
  mime: string | null;
  duration: number | null;
  size: number | null;
  modified: number | null;
  folderId: string;
  artwork: boolean | null;
  hasAudio: boolean | null;
  width?: number | null;
  height?: number | null;
}

export interface MediaFolder {
  /** Relative to its source. The empty string identifies the root. */
  id: string;
  parent: string | null;
  name: string;
  videoCount?: number;
}

export interface MediaQuery {
  source?: string;
  folder?: string;
  includeSubfolders?: boolean;
  kind?: MediaKind;
  search?: string;
  sort?: MediaSort;
  offset: number;
  limit: number;
}

export interface ArtworkPalette {
  primary: string;
  secondary: string;
  accent: string;
  isNeutral: boolean;
}

export interface ResolvedArtwork {
  uri: string | null;
  palette: ArtworkPalette | null;
}

export interface ResolvedCollectionEntry {
  mediaId: string;
  sourceId: string;
  status: 'available' | 'offline' | 'missing';
  entry: MediaEntry | null;
}

export interface MediaCounts {
  audio: number;
  video: number;
}

export interface ScanStats extends MediaCounts {
  folders: number;
  skippedFolders: number;
}

export type ScanResult =
  | ({ status: 'complete'; elapsedMs: number } & ScanStats)
  | { status: 'cancelled' };

export interface SourceSnapshot {
  sources: MediaSource[];
  audioPermission: PermissionStatus;
  videoPermission: PermissionStatus;
}

type LibraryEvent =
  | { type: 'storage' | 'catalog' }
  | { type: 'progress'; token: string; stats: ScanStats };

interface NativeLibrary {
  getSnapshot?(): Promise<SourceSnapshot & { counts: MediaCounts }>;
  getSources(): Promise<SourceSnapshot>;
  getCounts(): Promise<MediaCounts>;
  getFolders(
    source: string,
    parent: string,
    offset: number,
    limit: number,
  ): Promise<MediaFolder[]>;
  getMedia(query: MediaQuery): Promise<MediaEntry[]>;
  getEntry(id: string, source: string | null): Promise<MediaEntry | null>;
  readCollections?(): Promise<string>;
  writeCollections?(payload: string): Promise<void>;
  resolveEntries?(
    refs: readonly { mediaId: string; sourceId: string }[],
  ): Promise<ResolvedCollectionEntry[]>;
  resolveArtwork?(
    id: string,
    source: string | null,
    maxSize: number,
    includePalette: boolean,
  ): Promise<ResolvedArtwork>;
  pickFolder(): Promise<MediaSource | null>;
  removeSource(source: string): Promise<void>;
  scanSource(source: string, token: string): Promise<ScanResult>;
  cancelScan(token: string): void;
  addListener(event: string): void;
  removeListeners(count: number): void;
}

const nativeLibrary: NativeLibrary | undefined =
  Platform.OS === 'android' ? NativeModules.TonsuMediaLibrary : undefined;

export const mediaLibrary = nativeLibrary
  ? {
      native: nativeLibrary,
      subscribe(listener: (event: LibraryEvent) => void) {
        return new NativeEventEmitter(nativeLibrary).addListener(
          'TonsuMediaLibraryChanged',
          event => listener(event as LibraryEvent),
        );
      },
    }
  : undefined;

export async function getLibrarySnapshot(native = mediaLibrary?.native) {
  if (!native) throw new Error('The Android media library is unavailable.');
  if (native.getSnapshot) return native.getSnapshot();
  const [sources, counts] = await Promise.all([
    native.getSources(),
    native.getCounts(),
  ]);
  return { ...sources, counts };
}

export function canScan(source: MediaSource) {
  return (
    source.availability === 'available' &&
    (source.access === 'granted' || source.access === 'partial')
  );
}

export function sourceStatus(source: MediaSource) {
  if (source.availability === 'offline') return 'Offline · reconnect storage';
  if (source.access === 'revoked')
    return 'Access expired · authorize the folder again';
  if (source.access === 'unsupported')
    return 'Unavailable through MediaStore · add a folder';
  if (source.access === 'denied') return 'Needs media permission';
  if (source.access === 'partial') return 'Available · limited media access';
  return 'Available';
}

export function mediaTitle(entry: MediaEntry) {
  return entry.title ?? entry.filename;
}
