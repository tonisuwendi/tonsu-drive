import { NativeModules, Platform } from 'react-native';

export type LifecycleObservation = {
  session: string;
  bootCount: number | null;
  interactive: boolean | null;
  wallMs: number;
  elapsedMs: number;
  uptimeMs: number;
  intervalElapsedMs: number | null;
  intervalSuspendedMs: number | null;
};

export type LifecycleEvent = LifecycleObservation & {
  name: string;
  detail: string | null;
  wake?: { result: string; reason: string; suspendedMs: number | null };
};

export type LifecycleSnapshot = {
  current: LifecycleObservation;
  pid: number;
  processStartedAt: number;
  storageError: boolean;
  limit: number;
  events: LifecycleEvent[];
};

type AnimationPhase =
  | 'requested'
  | 'playing'
  | 'result'
  | 'rejected'
  | 'recovery saved'
  | 'recovery resumed'
  | 'recovery completed';
type AnimationTrigger = 'startup' | 'replay' | 'wake';

type LifecycleModule = {
  getSnapshot(): Promise<string>;
  clearHistory(): Promise<void>;
  copySummary(summary: string): Promise<void>;
  setWakeDashboard(
    windowId: number,
    uncovered: boolean,
    allowEarly: boolean,
    recoveryUncovered: boolean,
  ): void;
  armStartupRecovery(windowId: number, id: number, video: boolean): void;
  finishStartupRecovery(windowId: number, id: number): void;
  startupRecoveryPending(windowId: number, id: number): Promise<boolean>;
  claimStartupRecovery(windowId: number, id: number): Promise<boolean>;
  claimDashboardWake(windowId: number, id: number): Promise<boolean>;
  finishDashboardWake(windowId: number, id: number): void;
  recordAnimation(
    windowId: number,
    phase: AnimationPhase,
    trigger: AnimationTrigger,
    detail: string | null,
  ): void;
};

export const lifecycleDiagnostics =
  Platform.OS === 'android'
    ? (NativeModules.LifecycleDiagnostics as LifecycleModule | undefined)
    : undefined;

export function recordAnimation(
  windowId: number | undefined,
  phase: AnimationPhase,
  trigger: AnimationTrigger | undefined,
  detail: string | null = null,
) {
  if (!trigger) return;
  try {
    lifecycleDiagnostics?.recordAnimation(
      windowId ?? 0,
      phase,
      trigger,
      detail,
    );
  } catch {
    // Diagnostics are optional and must never interrupt animation.
  }
}
