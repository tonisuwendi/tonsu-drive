import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { AppState, type AppStateStatus } from 'react-native';
import {
  playback,
  type PlaybackState,
} from '../src/features/playback/playback';
import { ThemeProvider } from '../src/design-system/ThemeProvider';
import { PlaybackSkipNotice } from '../src/features/playback/PlaybackSkipNotice';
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

test('a skip notice is dismissible and is announced only once across screens', async () => {
  jest.useFakeTimers();
  let tree!: ReactTestRenderer;
  const notice = (id: string, visible = true, count = 1) => (
    <ThemeProvider>
      <PlaybackSkipNotice
        notice={{
          id,
          count,
          title: id === 'skip-1' ? 'Failed file.mp4' : null,
          code: 'malformedMedia',
        }}
        visible={visible}
        bottom={12}
      />
    </ThemeProvider>
  );
  const dismissButtons = () =>
    tree.root.findAll(
      button =>
        button.props.accessibilityLabel === 'Dismiss playback notice' &&
        typeof button.props.onPress === 'function',
    );
  try {
    await act(async () => {
      tree = create(notice('skip-1', false));
    });
    expect(dismissButtons()).toHaveLength(0);

    await act(async () => tree.update(notice('skip-1')));
    await act(async () => jest.advanceTimersByTime(250));
    expect(dismissButtons().length).toBeGreaterThan(0);
    expect(
      tree.root.findAllByProps({ children: 'Skipped “Failed file.mp4”' })
        .length,
    ).toBeGreaterThan(0);
    expect(
      tree.root.findAllByProps({ children: 'This file could not be read.' })
        .length,
    ).toBeGreaterThan(0);
    await act(async () => tree.update(notice('skip-1', true, 2)));
    expect(
      tree.root.findAllByProps({ children: '+1 more' }).length,
    ).toBeGreaterThan(0);
    await act(async () => dismissButtons()[0].props.onPress());
    expect(dismissButtons()).toHaveLength(0);

    await act(async () => tree.update(notice('skip-1', false)));
    await act(async () => tree.update(notice('skip-1')));
    await act(async () => jest.advanceTimersByTime(250));
    expect(dismissButtons()).toHaveLength(0);

    await act(async () => tree.update(notice('skip-2')));
    await act(async () => jest.advanceTimersByTime(250));
    expect(dismissButtons().length).toBeGreaterThan(0);
    expect(
      tree.root.findAllByProps({ children: 'Skipped a media item' }).length,
    ).toBeGreaterThan(0);
    await act(async () => jest.advanceTimersByTime(4500));
    expect(dismissButtons()).toHaveLength(0);
  } finally {
    if (tree) await act(async () => tree.unmount());
    jest.useRealTimers();
  }
});
