// Hermes supplies performance.now(); React Native's TS globals omit its type.
declare const performance: { now(): number };
export const monotonicNow = () => performance.now();
