import { Animated, StyleSheet, View } from 'react-native';
import { keyframes } from '../hooks/useStartupAnimation';
import type {
  StartupTransition,
  VehicleBranding,
} from '../scene/vehicleProfile';
import { RushStartupMotion } from './RushStartupMotion';
import { VehicleEmblem } from './VehicleEmblem';

type Timeline = { progress: Animated.Value };

function IgnitionMark({
  progress,
  branding,
  timingScale,
}: Timeline & { branding: VehicleBranding; timingScale: number }) {
  const letters = Array.from(branding.displayName);
  const animate = (times: number[], values: number[]) =>
    keyframes(
      progress,
      times.map(time => time * timingScale),
      values,
    );
  const opacity = animate([360, 500, 930, 1080], [0, 1, 1, 0]);
  const scale = animate([360, 650, 930, 1080], [0.94, 1, 1.01, 1.055]);
  return (
    <Animated.View
      style={[styles.signature, { opacity, transform: [{ scale }] }]}
    >
      <VehicleEmblem branding={branding} size={68} />
      <View accessibilityLabel={branding.displayName} style={styles.wordmark}>
        {letters.map((letter, i) => {
          const start = 400 + i * 23;
          return (
            <Animated.Text
              key={start}
              allowFontScaling={false}
              style={[
                styles.letter,
                {
                  opacity: animate([start, start + 110], [0, 1]),
                  transform: [
                    {
                      translateY: animate([start, start + 140], [5, 0]),
                    },
                  ],
                },
              ]}
            >
              {letter}
            </Animated.Text>
          );
        })}
      </View>
      <Animated.View
        style={[
          styles.glint,
          {
            opacity: animate([410, 490, 740, 880], [0, 0.95, 0.8, 0]),
            transform: [{ translateX: animate([400, 770], [-175, 175]) }],
          },
        ]}
      />
    </Animated.View>
  );
}

export function StartupOverlay({
  progress,
  isPlaying,
  branding,
  transition,
  onTurnReady,
  onAssetError,
}: Timeline & {
  isPlaying: boolean;
  branding: VehicleBranding;
  transition?: StartupTransition;
  onTurnReady?: () => void;
  onAssetError?: () => void;
}) {
  if (!isPlaying || !transition) return null;
  if (transition.kind === 'cinematic') {
    return (
      <View
        style={styles.root}
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
      >
        <IgnitionMark progress={progress} branding={branding} timingScale={1} />
      </View>
    );
  }
  const { revealAt } = transition;
  const rush = transition.kind === 'rush-turn' ? transition : undefined;
  const sceneVisibleAt =
    transition.kind === 'fade'
      ? transition.sceneVisibleAt ?? transition.hudAt
      : transition.hudAt;
  return (
    <View
      style={styles.root}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View
        style={[
          styles.black,
          {
            opacity: keyframes(
              progress,
              rush
                ? [revealAt, revealAt + 160, revealAt + 390]
                : [revealAt, sceneVisibleAt],
              rush ? [1, 0.62, 0] : [1, 0],
            ),
          },
        ]}
      />
      {rush && (
        <Animated.View
          style={[
            styles.ambient,
            {
              opacity: keyframes(
                progress,
                [0, 400, 890, 1010],
                [0, 0.6, 0.74, 0],
              ),
            },
          ]}
        />
      )}
      <IgnitionMark
        progress={progress}
        branding={branding}
        timingScale={rush ? 1 : revealAt / 1080}
      />
      {rush && (
        <RushStartupMotion
          progress={progress}
          source={rush.turn}
          onTurnReady={onTurnReady}
          onAssetError={onAssetError}
        />
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  black: { ...StyleSheet.absoluteFill, backgroundColor: '#000' },
  ambient: {
    ...StyleSheet.absoluteFill,
    experimental_backgroundImage:
      'radial-gradient(ellipse at center, #103366, #040F25 38%, #000000 73%)',
  },
  signature: { position: 'absolute', alignItems: 'center', gap: 12 },
  wordmark: { flexDirection: 'row', gap: 5 },
  letter: {
    color: '#F0F9FF',
    fontSize: 34,
    lineHeight: 42,
    fontWeight: '700',
    fontStyle: 'italic',
    textShadowColor: '#629ADD',
    textShadowRadius: 9,
  },
  glint: {
    position: 'absolute',
    bottom: 0,
    width: 120,
    height: 38,
    experimental_backgroundImage:
      'radial-gradient(ellipse at center, #FFFFFF, #8DCEFF 6%, rgba(63,139,255,0.42) 18%, transparent 66%)',
  },
});
