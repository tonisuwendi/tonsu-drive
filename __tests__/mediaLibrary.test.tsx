import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import {
  mediaLibrary,
  mediaTitle,
  sourceStatus,
  type MediaEntry,
  type MediaSource,
} from '../src/features/media-library/mediaLibrary';
import { useMediaLibrary } from '../src/features/media-library/useMediaLibrary';
import { useCatalogPage } from '../src/features/media-library/useCatalogPage';
import { PermissionsAndroid } from 'react-native';

jest.mock('../src/features/media-library/mediaLibrary', () => ({
  ...jest.requireActual('../src/features/media-library/mediaLibrary'),
  mediaLibrary: {
    native: {
      getSources: jest.fn(),
      getCounts: jest.fn(),
      getFolders: jest.fn(),
      getMedia: jest.fn(),
      pickFolder: jest.fn(),
      scanSource: jest.fn(),
      cancelScan: jest.fn(),
    },
    subscribe: () => ({ remove: jest.fn() }),
  },
}));

const native = mediaLibrary!.native;
const folder: MediaSource = {
  id: 'tree',
  name: 'Fixture folder',
  storageType: 'folder',
  strategy: 'saf',
  availability: 'available',
  access: 'granted',
  rootUri: 'content://fixture/tree',
  lastScan: null,
};

function entry(kind: 'audio' | 'video'): MediaEntry {
  return {
    id: kind,
    sourceId: folder.id,
    uri: `content://fixture/${kind}`,
    filename: kind === 'audio' ? 'silence.wav' : 'black.mp4',
    title: null,
    artist: null,
    album: null,
    kind,
    mime: null,
    duration: null,
    size: null,
    modified: null,
    folderId: 'nested',
    artwork: null,
    hasAudio: null,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(native.getSources).mockResolvedValue({
    sources: [folder],
    audioPermission: 'denied',
    videoPermission: 'denied',
  });
  jest.mocked(native.getCounts).mockResolvedValue({ audio: 0, video: 0 });
});

test('hydration shows configured folders with no broad permissions and an empty catalog', async () => {
  let library!: ReturnType<typeof useMediaLibrary>;
  function Harness() {
    library = useMediaLibrary();
    return null;
  }
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<Harness />);
  });
  expect(library.snapshot.sources).toEqual([folder]);
  expect(library.snapshot.audioPermission).toBe('denied');
  expect(library.counts).toEqual({ audio: 0, video: 0 });
  expect(native.scanSource).not.toHaveBeenCalled();
  const request = jest.spyOn(PermissionsAndroid, 'requestMultiple');
  request.mockImplementation(
    async permissions =>
      Object.fromEntries(
        permissions.map(permission => [
          permission,
          PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN,
        ]),
      ) as Awaited<ReturnType<typeof PermissionsAndroid.requestMultiple>>,
  );
  try {
    await act(async () => {
      await library.requestPermissions();
    });
    expect(library.blocked).toBe(true);
    expect(library.snapshot.sources).toEqual([folder]);
    jest.mocked(native.pickFolder).mockResolvedValue(null);
    await act(async () => {
      await library.addFolder();
    });
    expect(library.notice).toBe('Folder selection cancelled.');
    expect(library.snapshot.sources).toEqual([folder]);
    expect(native.scanSource).not.toHaveBeenCalled();
  } finally {
    request.mockRestore();
    await act(async () => {
      tree.unmount();
    });
  }
});

test('an offline persisted source remains visible and a cancelled scan keeps the previous counts', async () => {
  let library!: ReturnType<typeof useMediaLibrary>;
  function Harness() {
    library = useMediaLibrary();
    return null;
  }
  let tree!: ReactTestRenderer;
  jest.mocked(native.getCounts).mockResolvedValue({ audio: 4, video: 2 });
  jest.mocked(native.scanSource).mockResolvedValue({ status: 'cancelled' });
  await act(async () => {
    tree = create(<Harness />);
  });
  await act(async () => {
    await library.scanSource(folder.id);
  });
  expect(library.result).toEqual({ status: 'cancelled' });
  expect(library.counts).toEqual({ audio: 4, video: 2 });
  const offline = { ...folder, availability: 'offline' as const };
  jest.mocked(native.getSources).mockResolvedValue({
    sources: [offline],
    audioPermission: 'denied',
    videoPermission: 'denied',
  });
  jest.mocked(native.getCounts).mockResolvedValue({ audio: 0, video: 0 });
  await act(async () => {
    await library.refreshStorage();
  });
  expect(library.snapshot.sources).toEqual([offline]);
  expect(sourceStatus(offline)).toContain('Offline');
  expect(library.counts).toEqual({ audio: 0, video: 0 });
  await act(async () => {
    tree.unmount();
  });
});

test('nested folders and mixed entries keep their scopes and preserve unknown metadata', async () => {
  let page!: ReturnType<typeof useCatalogPage>;
  function Harness({ parent }: { parent: string }) {
    page = useCatalogPage({ source: folder.id, folder: parent }, 1, true);
    return null;
  }
  const nested = { id: 'nested', parent: '', name: 'Nested' };
  const audio = entry('audio');
  const video = entry('video');
  jest
    .mocked(native.getFolders)
    .mockImplementation(async (_source, parent) =>
      parent === '' ? [nested] : [],
    );
  jest
    .mocked(native.getMedia)
    .mockImplementation(async query =>
      query.folder === 'nested' ? [audio, video] : [],
    );
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<Harness parent="" />);
  });
  expect(page.rows).toEqual([{ type: 'folder', folder: nested }]);
  await act(async () => {
    tree.update(<Harness parent="nested" />);
  });
  expect(page.rows).toEqual([
    { type: 'media', media: audio },
    { type: 'media', media: video },
  ]);
  expect(native.getMedia).toHaveBeenLastCalledWith(
    expect.objectContaining({
      source: folder.id,
      folder: 'nested',
      offset: 0,
    }),
  );
  expect(mediaTitle(video)).toBe('black.mp4');
  expect(video.hasAudio).toBeNull();
  await act(async () => {
    tree.unmount();
  });
});

test('large synthetic catalogs page incrementally and discard obsolete requests when search or sort changes', async () => {
  const audio = Array.from({ length: 5000 }, (_, i) => ({
    ...entry('audio'),
    id: `audio-${i}`,
    filename: `Audio fixture with a long name ${i}`,
  }));
  const video = Array.from({ length: 1000 }, (_, i) => ({
    ...entry('video'),
    id: `video-${i}`,
  }));
  let release!: () => void;
  jest.mocked(native.getMedia).mockImplementation(async query => {
    if (query.offset === 60 && !query.search) {
      await new Promise<void>(resolve => {
        release = resolve;
      });
    }
    const rows = query.kind === 'video' ? video : audio;
    const filtered = query.search
      ? rows.filter(row => row.id.includes(query.search!))
      : rows;
    const ordered = query.sort === 'date' ? [...filtered].reverse() : filtered;
    return ordered.slice(query.offset, query.offset + query.limit);
  });

  let page!: ReturnType<typeof useCatalogPage>;
  function Harness({
    kind,
    search,
  }: {
    kind: 'audio' | 'video';
    search?: string;
  }) {
    page = useCatalogPage(
      { kind, search, sort: search ? 'date' : 'name' },
      1,
      true,
    );
    return null;
  }
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<Harness kind="audio" />);
  });
  expect(page.rows).toHaveLength(60);
  await act(async () => {
    page.loadMore();
  });
  await act(async () => tree.update(<Harness kind="video" search="video-9" />));
  expect(page.rows[0]).toMatchObject({ media: { id: 'video-999' } });
  await act(async () => release());
  expect(page.rows).toHaveLength(60);
  expect(native.getMedia).toHaveBeenCalledTimes(3);
  expect(native.scanSource).not.toHaveBeenCalled();
  await act(async () => tree.unmount());
});
