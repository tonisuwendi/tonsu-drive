import { monotonicNow } from '../src/features/speed/monotonicTime';
import { useReducer } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { useAutomaticScene } from '../src/features/dashboard/hooks/useAutomaticScene';
import {
  initialSceneState,
  sceneReducer,
  type SceneAction,
  type SceneState,
} from '../src/features/dashboard/state/sceneMachine';
import type { MotionSample } from '../src/features/speed/motionPolicy';

let scene: SceneState;
let dispatch: React.Dispatch<SceneAction>;
let tree: ReactTestRenderer;
let lifecycle: (state: AppStateStatus) => void;
function Harness({
  sample = null,
  enabled = true,
}: {
  sample?: MotionSample | null;
  enabled?: boolean;
}) {
  [scene, dispatch] = useReducer(sceneReducer, initialSceneState);
  useAutomaticScene(enabled, sample, scene, dispatch);
  return null;
}
async function fix(kmh: number, enabled = true) {
  await act(async () => {
    jest.advanceTimersByTime(1000);
    const receivedAt = monotonicNow();
    tree.update(
      <Harness
        enabled={enabled}
        sample={{ kmh, receivedAt, validUntil: receivedAt + 3000 }}
      />,
    );
  });
}
async function moving() {
  for (let i = 0; i < 3; i++) await fix(3);
}
async function stop(seconds: number) {
  for (let i = 0; i < seconds; i++) await fix(0);
}
async function complete() {
  await act(() => dispatch({ type: 'TRANSITION_COMPLETED' }));
}
beforeEach(async () => {
  jest.useFakeTimers();
  jest
    .spyOn(AppState, 'addEventListener')
    .mockImplementation((_name, callback) => {
      lifecycle = callback;
      return { remove: jest.fn() };
    });
  await act(async () => {
    tree = create(<Harness />);
  });
});
afterEach(async () => {
  await act(() => tree.unmount());
  jest.restoreAllMocks();
  jest.useRealTimers();
});
test('showroom → driving → stopped waiting → showroom → driving', async () => {
  expect(scene.phase).toBe('showroom');
  await fix(80);
  await fix(0);
  expect(scene.phase).toBe('showroom');
  await moving();
  expect(scene.phase).toBe('transitioning');
  await complete();
  await stop(60);
  expect(scene).toEqual({ phase: 'driving', motion: 'stopped' });
  await stop(1);
  expect(scene.phase).toBe('returning');
  await complete();
  expect(scene.phase).toBe('showroom');
  await moving();
  expect(scene.phase).toBe('transitioning');
});
test('movement cancels countdown and outages preserve driving', async () => {
  await moving();
  await complete();
  await stop(59);
  await fix(3);
  await stop(2);
  expect(scene.phase).toBe('driving');
  await act(async () => tree.update(<Harness />));
  await act(async () => jest.advanceTimersByTime(120000));
  expect(scene.phase).toBe('driving');
  await stop(2);
  expect(scene.phase).toBe('driving');
});
test('background resets evidence and no timer transitions on return', async () => {
  await moving();
  await complete();
  await stop(59);
  await act(() => lifecycle('background'));
  await act(async () => jest.advanceTimersByTime(120000));
  await act(() => lifecycle('active'));
  await stop(2);
  expect(scene.phase).toBe('driving');
});
test('preview isolation and repeated samples create no scene timers', async () => {
  const timers = jest.getTimerCount();
  for (let i = 0; i < 5; i++) await fix(30, false);
  expect(scene.phase).toBe('showroom');
  expect(jest.getTimerCount()).toBe(timers);
});
