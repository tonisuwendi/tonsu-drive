import {
  initialSceneState,
  sceneReducer,
  type SceneState,
} from '../src/features/dashboard/state/sceneMachine';

describe('Dashboard scene state machine', () => {
  test('starts in showroom', () => {
    expect(initialSceneState).toEqual({
      phase: 'showroom',
    });
  });

  test('starts driving transition', () => {
    const state = sceneReducer(initialSceneState, { type: 'START_DRIVING' });

    expect(state).toEqual({
      phase: 'transitioning',
    });
  });

  test('a double tap cannot restart a departure in progress', () => {
    const state: SceneState = { phase: 'transitioning' };
    expect(sceneReducer(state, { type: 'START_DRIVING' })).toBe(state);
  });

  test('enters moving state after transition', () => {
    const transitioning: SceneState = {
      phase: 'transitioning',
    };

    const state = sceneReducer(transitioning, { type: 'TRANSITION_COMPLETED' });

    expect(state).toEqual({
      phase: 'driving',
      motion: 'moving',
    });
  });

  test('stays in driving scene when stopped', () => {
    const moving: SceneState = {
      phase: 'driving',
      motion: 'moving',
    };

    const state = sceneReducer(moving, { type: 'STOP_MOTION' });

    expect(state).toEqual({
      phase: 'driving',
      motion: 'stopped',
    });
  });

  test('resumes movement without reopening showroom', () => {
    const stopped: SceneState = {
      phase: 'driving',
      motion: 'stopped',
    };

    const state = sceneReducer(stopped, { type: 'RESUME_MOTION' });

    expect(state).toEqual({
      phase: 'driving',
      motion: 'moving',
    });
  });

  test('rejects transition completion outside transition', () => {
    const state = sceneReducer(initialSceneState, {
      type: 'TRANSITION_COMPLETED',
    });

    expect(state).toBe(initialSceneState);
  });

  test('rejects stop while still in showroom', () => {
    const state = sceneReducer(initialSceneState, { type: 'STOP_MOTION' });

    expect(state).toBe(initialSceneState);
  });

  test('rejects repeated driving requests', () => {
    const driving: SceneState = {
      phase: 'driving',
      motion: 'moving',
    };

    const state = sceneReducer(driving, { type: 'START_DRIVING' });

    expect(state).toBe(driving);
  });

  test('does not restart showroom after stopping', () => {
    const events = [
      { type: 'START_DRIVING' },
      { type: 'TRANSITION_COMPLETED' },
      { type: 'STOP_MOTION' },
    ] as const;

    const finalState = events.reduce<SceneState>(
      (state, event) => sceneReducer(state, event),
      initialSceneState,
    );

    expect(finalState).toEqual({
      phase: 'driving',
      motion: 'stopped',
    });
  });
});
