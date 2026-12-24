export type SceneState =
  | {
      phase: 'showroom';
    }
  | {
      phase: 'transitioning';
    }
  | { phase: 'returning' }
  | {
      phase: 'driving';
      motion: 'moving' | 'stopped';
    };

export type SceneAction =
  | { type: 'RETURN_TO_SHOWROOM' }
  | { type: 'START_DRIVING' }
  | { type: 'DISABLE_AUTOMATIC_DRIVING' }
  | { type: 'RESET_SCENE' }
  | { type: 'TRANSITION_COMPLETED' }
  | { type: 'STOP_MOTION' }
  | { type: 'RESUME_MOTION' };

export const initialSceneState: SceneState = {
  phase: 'showroom',
};

export function sceneReducer(
  state: SceneState,
  action: SceneAction,
): SceneState {
  switch (action.type) {
    case 'RESET_SCENE':
      return initialSceneState;

    case 'DISABLE_AUTOMATIC_DRIVING':
      if (state.phase === 'transitioning') return initialSceneState;
      return state.phase === 'driving' ? { phase: 'returning' } : state;

    case 'START_DRIVING':
      if (state.phase !== 'showroom') {
        return state;
      }

      return {
        phase: 'transitioning',
      };

    case 'RETURN_TO_SHOWROOM':
      return state.phase === 'driving' && state.motion === 'stopped'
        ? { phase: 'returning' }
        : state;

    case 'TRANSITION_COMPLETED':
      if (state.phase === 'returning') return initialSceneState;
      if (state.phase !== 'transitioning') {
        return state;
      }

      return {
        phase: 'driving',
        motion: 'moving',
      };

    case 'STOP_MOTION':
      if (state.phase !== 'driving' || state.motion === 'stopped') {
        return state;
      }

      return {
        phase: 'driving',
        motion: 'stopped',
      };

    case 'RESUME_MOTION':
      if (state.phase !== 'driving' || state.motion === 'moving') {
        return state;
      }

      return {
        phase: 'driving',
        motion: 'moving',
      };

    default:
      return state;
  }
}
