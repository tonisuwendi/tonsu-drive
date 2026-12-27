import { monotonicNow } from '../../speed/monotonicTime';
import { useEffect, useRef, useState, type Dispatch } from 'react';
import { AppState } from 'react-native';
import { MotionPolicy, type MotionSample } from '../../speed/motionPolicy';
import type { SceneAction, SceneState } from '../state/sceneMachine';

export function useAutomaticScene(
  enabled: boolean,
  sample: MotionSample | null,
  scene: SceneState,
  dispatch: Dispatch<SceneAction>,
  stationaryTimeoutMs?: number,
) {
  const policy = useRef(new MotionPolicy()).current;
  const evidence = useRef<ReturnType<MotionPolicy['update']> | null>(null);
  const [diagnosticEvidence, setDiagnosticEvidence] = useState<ReturnType<
    MotionPolicy['update']
  > | null>(null);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', () => {
      policy.reset();
      evidence.current = null;
      setDiagnosticEvidence(null);
    });
    return () => {
      subscription.remove();
      policy.reset();
    };
  }, [policy]);
  useEffect(() => {
    policy.reset();
    evidence.current = null;
    setDiagnosticEvidence(null);
  }, [enabled, policy, stationaryTimeoutMs]);
  useEffect(() => {
    evidence.current = policy.update(
      enabled ? sample : null,
      monotonicNow(),
      stationaryTimeoutMs,
    );
    setDiagnosticEvidence(evidence.current);
  }, [enabled, sample, policy, stationaryTimeoutMs]);
  useEffect(() => {
    const result = evidence.current;
    if (!enabled || !sample || sample.validUntil <= monotonicNow() || !result)
      return;
    if (scene.phase === 'showroom' && result.confirmed) {
      dispatch({ type: 'START_DRIVING' });
    } else if (scene.phase === 'driving') {
      if (result.motion === 'stationary') {
        dispatch({ type: 'STOP_MOTION' });
        // STOP_MOTION is applied first by the reducer, even within one batch.
        if (result.timedOut) dispatch({ type: 'RETURN_TO_SHOWROOM' });
      } else if (result.confirmed) {
        dispatch({ type: 'RESUME_MOTION' });
      }
    }
  }, [enabled, sample, scene, dispatch, stationaryTimeoutMs]);
  return diagnosticEvidence;
}
