import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { AppState, type AppStateStatus } from 'react-native';
import {
  playback,
  type PlaybackState,
} from '../src/features/playback/playback';
import { usePlaybackState } from '../src/features/playback/usePlaybackState';

jest.mock('../src/features/playback/playback', () => ({
  playback: {
    getState: jest.fn(),
    subscribe: jest.fn(),
  },
}));

const paused: PlaybackState = {
  status: 'paused',
  mode: 'audioOnly',
  current: {
    entryId: 'occurrence',
    mediaId: 'catalog-id',
    sourceId: 'original-source',
    title: 'Silent video',
    artist: null,
    album: null,
    kind: 'video',
  },
  playing: false,
  playIntent: false,
  togglePauses: false,
  buffering: false,
  position: 12000,
  duration: 30000,
  index: 0,
  queueSize: 1,
  queueRevision: 1,
  shuffle: true,
  repeat: 2,
  canSeek: true,
  hasNext: false,
  hasPrevious: true,
  audioSelected: true,
  videoDisabled: true,
  videoSelected: false,
  restoredPlayIntent: true,
};

test('native events supersede older snapshots and reconnect reports the current paused state', async () => {
  let emit!: Parameters<typeof playback.subscribe>[0];
  let foreground!: (state: AppStateStatus) => void;
  let resolveInitial!: (state: PlaybackState) => void;
  const remove = jest.fn();
  const appRemove = jest.fn();
  jest
    .mocked(playback.getState)
    .mockReturnValueOnce(
      new Promise(resolve => {
        resolveInitial = resolve;
      }),
    )
    .mockResolvedValue(paused);
  jest.mocked(playback.subscribe).mockImplementation(listener => {
    emit = listener;
    return { remove };
  });
  const app = jest
    .spyOn(AppState, 'addEventListener')
    .mockImplementation((_name, listener) => {
      foreground = listener;
      return { remove: appRemove };
    });

  let observed!: ReturnType<typeof usePlaybackState>;
  function Harness() {
    observed = usePlaybackState();
    return null;
  }
  let tree!: ReactTestRenderer;
  try {
    await act(async () => {
      tree = create(<Harness />);
    });
    const playing: PlaybackState = {
      ...paused,
      status: 'playing',
      playing: true,
      playIntent: true,
      togglePauses: true,
      position: 18000,
    };
    await act(async () => {
      emit(playing);
      resolveInitial(paused);
    });
    expect(observed.state).toEqual(playing);
    await act(async () =>
      emit({ progressEntryId: 'old-item', progressPosition: 100 }),
    );
    expect(observed.state).toBe(playing);
    await act(async () =>
      emit({ progressEntryId: 'occurrence', progressPosition: 19500 }),
    );
    expect(observed.state).toEqual({ ...playing, position: 19500 });
    expect(observed.state?.current).toBe(playing.current);
    await act(async () => emit(paused));
    await act(async () =>
      emit({ progressEntryId: 'occurrence', progressPosition: 20000 }),
    );
    expect(observed.state).toBe(paused);
    await act(async () => {
      emit({ disconnected: true });
    });
    expect(observed.state).toBeUndefined();
    await act(async () => {
      foreground('active');
    });
    expect(observed.state).toEqual(paused);
    expect(observed.state?.current?.sourceId).toBe('original-source');
  } finally {
    await act(async () => {
      tree.unmount();
    });
    app.mockRestore();
  }
  expect(remove).toHaveBeenCalledTimes(1);
  expect(appRemove).toHaveBeenCalledTimes(1);
});
