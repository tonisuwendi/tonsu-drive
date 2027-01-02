import { ConnectedMediaPanel } from '../src/features/media/ConnectedMediaPanel';
import { MediaPanel } from '../src/features/dashboard/components/MediaPanel';
import { ThemeProvider } from '../src/design-system/ThemeProvider';
import * as mediaHook from '../src/features/media/useActiveMediaSession';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import {
  AppState,
  DeviceEventEmitter,
  NativeEventEmitter,
  type AppStateStatus,
} from 'react-native';
import {
  activeMedia,
  playbackPosition,
  type NativeMediaSession,
  type MediaSnapshot,
} from '../src/features/media/activeMedia';
import { useActiveMediaSession } from '../src/features/media/useActiveMediaSession';
jest.mock('../src/features/media/activeMedia', () => ({
  ...jest.requireActual('../src/features/media/activeMedia'),
  activeMedia: {
    transport: jest.fn().mockResolvedValue(true),
    refreshSessions: jest.fn(),
    start: jest.fn(),
    stop: jest.fn(),
    addListener: jest.fn(),
    removeListeners: jest.fn(),
  },
}));
const session: NativeMediaSession = {
  id: 'one',
  packageName: 'player',
  playback: 'playing',
  position: 10000,
  duration: 60000,
  speed: 2,
  updatedAt: 0,
  actions: ['pause', 'next'],
};
test('progress uses speed, freezes paused and stopped, clamps duration and hides unknown positions', () => {
  expect(playbackPosition(session, 2000)).toBe(14);
  expect(playbackPosition({ ...session, playback: 'paused' }, 2000)).toBe(10);
  expect(playbackPosition({ ...session, playback: 'stopped' }, 2000)).toBe(10);
  expect(playbackPosition(session, 100000)).toBe(60);
  expect(
    playbackPosition({ ...session, position: undefined }, 1000),
  ).toBeUndefined();
  expect(playbackPosition({ ...session, position: -1 }, 1000)).toBeUndefined();
  expect(playbackPosition({ ...session, duration: 0 }, 2000)).toBe(14);
});
test('hook receives permission, grant, playback, track disappearance and revocation; stops on background/unmount', async () => {
  jest.useFakeTimers();
  let emit: (snapshot: MediaSnapshot) => void = () => {};
  let foreground: (state: AppStateStatus) => void = () => {};
  const remove = jest.fn();
  const eventSpy = jest
    .spyOn(NativeEventEmitter.prototype, 'addListener')
    .mockImplementation((_name, callback) => {
      emit = callback;
      return { remove };
    });
  const stateSpy = jest
    .spyOn(AppState, 'addEventListener')
    .mockImplementation((_event, callback) => {
      foreground = callback;
      return { remove: jest.fn() };
    });
  let current: ReturnType<typeof useActiveMediaSession>;
  function Harness() {
    current = useActiveMediaSession(true);
    return null;
  }
  let tree: ReactTestRenderer | undefined;
  try {
    await act(async () => {
      tree = create(<Harness />);
    });
    await act(async () => emit({ status: 'permission-required' }));
    expect(current!.snapshot.status).toBe('permission-required');
    await act(async () => emit({ status: 'ready', session }));
    await act(async () => {
      jest.advanceTimersByTime(2000);
    });
    expect(current!.elapsedMs).toBe(2000);
    await act(async () =>
      emit({
        status: 'ready',
        session: { ...session, id: 'two', playback: 'paused' },
      }),
    );
    await act(async () => {
      jest.advanceTimersByTime(2000);
    });
    expect(current!.elapsedMs).toBe(0);
    await act(async () => emit({ status: 'empty' }));
    expect(current!.snapshot.session).toBeUndefined();
    await act(async () => emit({ status: 'permission-required' }));
    expect(current!.snapshot.status).toBe('permission-required');
    await act(async () => foreground('background'));
    expect(activeMedia!.stop).toHaveBeenCalled();
    await act(async () => foreground('active'));
    expect(activeMedia!.start).toHaveBeenCalledTimes(2);
  } finally {
    await act(async () => tree?.unmount());
    expect(remove).toHaveBeenCalled();
    eventSpy.mockRestore();
    stateSpy.mockRestore();
    jest.useRealTimers();
  }
});
test('unmounting one UI subscriber leaves external observation running for the other', async () => {
  jest.clearAllMocks();
  const addListener = jest.spyOn(NativeEventEmitter.prototype, 'addListener');
  function First() {
    useActiveMediaSession(true);
    return null;
  }
  let current!: ReturnType<typeof useActiveMediaSession>;
  function Second() {
    current = useActiveMediaSession(true);
    return null;
  }
  let first: ReactTestRenderer | undefined;
  let second: ReactTestRenderer | undefined;
  try {
    await act(async () => {
      first = create(<First />);
      second = create(<Second />);
    });
    expect(activeMedia!.start).toHaveBeenCalledTimes(1);
    expect(addListener).toHaveBeenCalledTimes(1);
    expect(activeMedia!.refreshSessions).toHaveBeenCalledTimes(1);
    await act(async () => first?.unmount());
    first = undefined;
    expect(activeMedia!.stop).not.toHaveBeenCalled();
    await act(async () =>
      DeviceEventEmitter.emit('ActiveMediaChanged', {
        status: 'ready',
        session,
      }),
    );
    expect(current.snapshot.session).toEqual(session);
  } finally {
    await act(async () => {
      first?.unmount();
      second?.unmount();
    });
    addListener.mockRestore();
  }
  expect(activeMedia!.stop).toHaveBeenCalledTimes(1);
});
test('connected card gates transport capabilities and sends commands to the selected identity', async () => {
  const hook = jest.spyOn(mediaHook, 'useActiveMediaSession');
  hook.mockReturnValue({
    snapshot: { status: 'ready', session },
    elapsedMs: 0,
  });
  let tree: ReactTestRenderer | undefined;
  try {
    await act(async () => {
      tree = create(
        <ThemeProvider>
          <ConnectedMediaPanel enabled compact={false} />
        </ThemeProvider>,
      );
    });
    let props = tree!.root.findByType(MediaPanel).props;
    expect(props.session.previous).toBeUndefined();
    expect(props.session.artworkUri).toBeUndefined();
    await act(async () => {
      await props.session.togglePlayback();
      await props.session.next();
    });
    expect(activeMedia!.transport).toHaveBeenCalledWith('one', 'pause');
    expect(activeMedia!.transport).toHaveBeenCalledWith('one', 'next');
    hook.mockReturnValue({
      snapshot: {
        status: 'ready',
        session: {
          ...session,
          playback: 'paused',
          actions: ['play', 'previous'],
        },
      },
      elapsedMs: 0,
    });
    await act(async () => {
      tree!.update(
        <ThemeProvider>
          <ConnectedMediaPanel enabled compact={false} />
        </ThemeProvider>,
      );
    });
    props = tree!.root.findByType(MediaPanel).props;
    expect(props.session.next).toBeUndefined();
    await act(async () => {
      await props.session.togglePlayback();
      await props.session.previous();
    });
    expect(activeMedia!.transport).toHaveBeenCalledWith('one', 'play');
    expect(activeMedia!.transport).toHaveBeenCalledWith('one', 'previous');
  } finally {
    await act(async () => tree?.unmount());
    hook.mockRestore();
  }
});
